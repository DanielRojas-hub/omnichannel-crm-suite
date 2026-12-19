import { accrueCommission } from './accrue-commission';
import { DEFAULT_COMMISSION_METHODS, type PaymentMethod, asMethod } from './methods';
import { type Client, findCommissionByPayment, loadPayment, loadPlatformCommissionRule } from './records';

// "commission-follow-method": the method of a payment decides whether it earns
// a commission, and it can arrive or change after "Payment received" ran:
//   · a row filled cell by cell in the Payments table gets its method after
//     the workflow already applied it (the workflow does not watch `method`);
//   · the owner corrects the method of a payment.
// And "Registered by" decides who earns it: set on a sale that got no
// commission — nobody to give it to, several teams (commission-issue.ts) — it
// is how the owner registers it again, in that employee's name (#226). Before,
// the only way was running the accrual again, which gave the sale to whoever
// ran it.
// So a change of method or of seller decides again, on applied CONFIRMED
// payments with an amount above 0:
//   · no commission, and the method earns one → accrue it now, with the same
//     code the workflow uses;
//   · PENDING, and the method no longer earns one → VOID;
//   · PENDING, and it still earns one → only the copied method follows;
//   · PAID or VOID → untouched. Money already paid out is the owner's call,
//     and a voided commission is restored by hand.
//   · a new seller on a registered commission moves nothing: which pool it
//     sits in stays the owner's call too.
// A method that is cleared leaves everything as it was: voiding on an empty
// cell would turn a slip of the hand into a commission nobody restores.
//
// Only from now on: an old commission is not touched unless its payment
// changes method.

export type ReevaluateResult = {
  ok: boolean;
  action: 'accrued' | 'voided' | 'followed' | 'none';
  reason: string;
  commissionId: string | null;
  error?: string;
};

const none = (reason: string, commissionId: string | null = null): ReevaluateResult => ({
  ok: true,
  action: 'none',
  reason,
  commissionId,
});

export const reevaluateCommission = async (
  client: Client,
  {
    paymentId,
    defaultRate,
    defaultMethods = DEFAULT_COMMISSION_METHODS,
    currencyCode,
    ownerEmail = '',
    now = new Date().toISOString(),
  }: {
    paymentId: string;
    defaultRate: number;
    defaultMethods?: readonly PaymentMethod[];
    currencyCode: string;
    ownerEmail?: string;
    now?: string;
  },
): Promise<ReevaluateResult> => {
  const payment = await loadPayment(client, paymentId);

  if (!payment) return { ok: false, action: 'none', reason: 'payment not found', commissionId: null, error: `Payment ${paymentId} not found` };
  if (!payment.appliedAt) return none('not applied yet: "Payment received" decides when it runs');
  if (payment.status !== 'CONFIRMED') return none(`the payment is ${payment.status ?? 'without status'}`);
  if (!payment.amount || payment.amount.amountMicros <= 0) return none('a free trial earns no commission');

  const method = asMethod(payment.method);

  if (!method) return none('the method was cleared: the commission stays as it was');

  const existing = await findCommissionByPayment(client, paymentId);

  if (!existing) {
    // Nobody triggered a sale here: the seller is the payment's own, or its creator's.
    const accrued = await accrueCommission(client, {
      paymentId,
      workspaceMemberId: null,
      defaultRate,
      defaultMethods,
      currencyCode,
      ownerEmail,
      now,
    });

    if (!accrued.ok) {
      return { ok: false, action: 'none', reason: accrued.error ?? 'the commission could not be registered', commissionId: null, error: accrued.error };
    }

    return accrued.commissionId && !accrued.alreadyRegistered
      ? { ok: true, action: 'accrued', reason: `${method} earns a commission`, commissionId: accrued.commissionId }
      : none(accrued.skipped ?? 'nothing to register', accrued.commissionId);
  }

  if (existing.status !== 'PENDING') return none(`the commission is ${existing.status ?? 'without status'}: a settled one is the owner's call`, existing.id);

  const platformId = payment.subscription?.platform?.id ?? null;
  const rule = platformId ? await loadPlatformCommissionRule(client, platformId) : { rate: null, methods: null };
  const methods = rule.methods ?? defaultMethods;

  if (!methods.includes(method)) {
    await client.mutation({
      updateCommission: { __args: { id: existing.id, data: { status: 'VOID', paymentMethod: method } }, id: true },
    });

    return { ok: true, action: 'voided', reason: `${method} earns no commission (only ${methods.join(', ')})`, commissionId: existing.id };
  }

  if (existing.paymentMethod === method) return none('the method did not change what it earns, and a registered commission keeps its seller', existing.id);

  await client.mutation({
    updateCommission: { __args: { id: existing.id, data: { paymentMethod: method } }, id: true },
  });

  return { ok: true, action: 'followed', reason: `${method} still earns the commission`, commissionId: existing.id };
};
