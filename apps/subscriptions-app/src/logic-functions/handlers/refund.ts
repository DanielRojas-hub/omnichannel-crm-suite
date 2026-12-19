import { type Caller } from './caller';
import { dayOf } from './dates';
import { formatMoney } from './money';
import { type Client, type CommissionRecord, findCommissionByPayment, loadPayment, loadTeam } from './records';
import { createTaskOnce } from './tasks';

// A REFUNDED PAYMENT (#195)
//
// Refunding a payment used to change its status and nothing else: its PENDING
// commission went into the next "Pay the team" as if the sale still
// stood, and the time it had added to the subscription stayed. What the owner
// decided (2026-09-24):
//   · a PENDING commission is voided: the sale it rewarded is gone;
//   · a PAID one is not touched — the money left already — and the owner gets
//     a task to decide whether to take it back;
//   · the service time is not taken back by itself: the task says until when
//     that payment had extended the subscription, and the owner decides.
// No task when there is nothing to decide: a payment that added no time and
// whose commission nobody was paid.
//
// Who gets the task (`refundAssignee`): whoever refunded, when they handle
// money, since the members with the Owner role cannot be looked up (#229).

/** Only a change to REFUNDED: the trigger's `updatedFields` already narrowed it to the status. */
export const isRefund = (payload: { properties?: unknown }): boolean =>
  (payload.properties as { after?: { status?: unknown } } | undefined)?.after?.status === 'REFUNDED';

/** Whoever refunded, when they handle money (Owner or Admin); else the member of OWNER_EMAIL; else nobody. */
export const refundAssignee = (caller: Caller, ownerMemberId: string | null): string | null =>
  caller.canManageMoney && caller.workspaceMemberId ? caller.workspaceMemberId : ownerMemberId;

export type RefundOutcome = 'voided' | 'paid' | 'void' | 'none';

export type RefundResult = {
  ok: true;
  skipped?: string;
  /** What happened to the commission: voided now, already paid, already void, or none. */
  commission: RefundOutcome;
  taskId: string | null;
};

const outcomeOf = (commission: CommissionRecord | null): RefundOutcome =>
  commission?.status === 'PENDING' ? 'voided' : commission?.status === 'PAID' ? 'paid' : commission?.status === 'VOID' ? 'void' : 'none';

const commissionLine = (outcome: RefundOutcome, commission: CommissionRecord | null, teamName: string): string => {
  const amount = formatMoney(commission?.amount);
  const label = `Comisión${amount ? ` (${amount})` : ''}`;

  if (outcome === 'voided') return `${label}: estaba pendiente y queda anulada, así que ningún equipo cobrará por esta venta.`;
  if (outcome === 'paid') return `${label}: ya estaba pagada${teamName ? ` a ${teamName}` : ''}. Decide si la recuperas.`;
  if (outcome === 'void') return `${label}: ya estaba anulada.`;

  return 'Comisión: no tenía.';
};

/** What the owner reads: what the refund did, and what is still theirs to decide. */
export const refundTaskBody = ({
  paymentName,
  amount,
  outcome,
  commission,
  teamName,
  subscriptionName,
  extendedUntil,
  expiresAt,
}: {
  paymentName: string;
  amount: string;
  outcome: RefundOutcome;
  commission: CommissionRecord | null;
  teamName: string;
  subscriptionName: string;
  extendedUntil: string | null;
  expiresAt: string | null;
}): string =>
  [
    `Se reembolsó ${paymentName}${amount ? ` (${amount})` : ''}.`,
    '',
    `- ${commissionLine(outcome, commission, teamName)}`,
    extendedUntil
      ? `- Tiempo de servicio: este pago había alargado ${subscriptionName || 'la suscripción'} hasta el ${dayOf(extendedUntil)}, y ahora termina el ${dayOf(expiresAt) || 'sin fecha'}. No se quitó nada: acórtala a mano si el cliente debe perder ese tiempo.`
      : '- Tiempo de servicio: este pago no añadió ninguno.',
  ].join('\n');

export const settleRefund = async (
  client: Client,
  { paymentId, assigneeId, now = new Date().toISOString() }: { paymentId: string; assigneeId: string | null; now?: string },
): Promise<RefundResult> => {
  const payment = await loadPayment(client, paymentId);

  if (!payment) return { ok: true, skipped: 'payment not found', commission: 'none', taskId: null };
  // The event said REFUNDED; the record has the last word.
  if (payment.status !== 'REFUNDED') {
    return { ok: true, skipped: `the payment is ${payment.status ?? 'without status'}`, commission: 'none', taskId: null };
  }

  const commission = await findCommissionByPayment(client, paymentId);
  const outcome = outcomeOf(commission);

  if (outcome === 'voided' && commission) {
    await client.mutation({ updateCommission: { __args: { id: commission.id, data: { status: 'VOID' } }, id: true } });
  }

  const extendedUntil = payment.appliedAt ? payment.extendedUntil : null;

  if (!extendedUntil && outcome !== 'paid') return { ok: true, commission: outcome, taskId: null };

  const team = outcome === 'paid' && commission?.teamId ? await loadTeam(client, commission.teamId) : null;
  const paymentName = payment.name ?? 'un pago';
  const task = await createTaskOnce(client, {
    // Tasks are told apart by title on the same subscription, and two payments
    // of one package on one day share a name — a double charge, the refund's
    // likeliest cause. Without the id, the second refund's task was dropped.
    title: `Reembolso: ${paymentName} (${payment.id.slice(0, 8)})`,
    body: refundTaskBody({
      paymentName,
      amount: formatMoney(payment.amount),
      outcome,
      commission,
      teamName: team?.name ?? '',
      subscriptionName: payment.subscription?.name ?? '',
      extendedUntil,
      expiresAt: payment.subscription?.expiresAt ?? null,
    }),
    // Due today: an owner's task without a date never showed on Home (#229).
    dueAt: now,
    assigneeId,
    targets: { subscriptionId: payment.subscriptionId, personId: payment.subscription?.personId ?? null },
  });

  return { ok: true, commission: outcome, taskId: task.taskId };
};
