import { dayStamp } from './dates';
import { type PaymentMethod } from './methods';
import { type Money, splitEqually } from './money';
import { payoutName } from './names';
import { type Client, type CommissionRecord, listActiveEmployees, listPendingCommissions, loadTeam } from './records';

// "Pay the team": the owner's action, from its own form (pay-plan.ts, #227).
//
// Everything PENDING for the team is settled in one run: the pool is split to
// the cent among the team's active employees, one payout record per employee,
// and every commission is marked PAID with the batch reference so the money
// can be traced both ways. Running it again with nothing pending does nothing.
//
// ONE POOL PER CURRENCY
// Nothing is converted (#230). A team with commissions in USD and in EUR used
// to have them added up and paid in whichever currency came first: 10 EUR and
// 10 USD became «20 USD». Each currency is now its own pool, split and settled
// on its own; the batch reference carries the currency when there is more
// than one.

export type PayTeamCommissionsResult = {
  ok: boolean;
  error?: string;
  teamId: string;
  teamName: string;
  /** The batch references, one per currency paid, joined by ", ". */
  batch: string | null;
  /** The first of `totals`: what the workflow's output has always shown. */
  total: Money | null;
  /** What was paid, one amount per currency. */
  totals: Money[];
  commissionCount: number;
  employeeCount: number;
  payouts: { payoutId: string | null; employeeId: string; employeeName: string; amount: Money }[];
};

const NOTHING_PAID = { batch: null, total: null, totals: [], commissionCount: 0, employeeCount: 0, payouts: [] };

/**
 * The pending commissions by currency, in the order they came. One without an
 * amount adds nothing to any pool: it goes with the first, to be settled too.
 */
export const poolsByCurrency = (pending: CommissionRecord[]): Map<string, CommissionRecord[]> => {
  const first = pending.find((row) => row.amount)?.amount?.currencyCode ?? 'USD';
  const pools = new Map<string, CommissionRecord[]>();

  for (const row of pending) {
    const code = row.amount?.currencyCode ?? first;

    pools.set(code, [...(pools.get(code) ?? []), row]);
  }

  return pools;
};

export const payTeamCommissions = async (
  client: Client,
  {
    teamId,
    method,
    reference,
    notes,
    paidByMemberId,
    commissionIds,
    now = new Date().toISOString(),
  }: {
    teamId: string;
    method?: PaymentMethod | null;
    reference?: string | null;
    notes?: string | null;
    paidByMemberId: string | null;
    /** Only these: what the owner was shown (#227). Without it, everything pending. */
    commissionIds?: readonly string[];
    now?: string;
  },
): Promise<PayTeamCommissionsResult> => {
  const team = await loadTeam(client, teamId);

  if (!team) return { ok: false, error: `Team ${teamId} not found`, teamId, teamName: '', ...NOTHING_PAID };

  const shown = commissionIds ? new Set(commissionIds) : null;
  const pending = (await listPendingCommissions(client, teamId)).filter((row) => !shown || shown.has(row.id));
  const base = { ok: true, teamId, teamName: team.name ?? '' };

  if (pending.length === 0) return { ...base, ...NOTHING_PAID };

  const employees = await listActiveEmployees(client, teamId);

  if (employees.length === 0) {
    return {
      ...base,
      ...NOTHING_PAID,
      ok: false,
      error: `${team.name ?? 'The team'} has no active employees to split the pool among`,
      commissionCount: pending.length,
    };
  }

  const pools = poolsByCurrency(pending);
  const stamp = `PAY-${dayStamp(now)}-${teamId.slice(0, 8)}`;
  const batches: string[] = [];
  const totals: Money[] = [];
  const payouts: PayTeamCommissionsResult['payouts'] = [];

  for (const [currencyCode, rows] of pools) {
    const batch = pools.size > 1 ? `${stamp}-${currencyCode}` : stamp;
    const totalMicros = rows.reduce((sum, row) => sum + (row.amount?.amountMicros ?? 0), 0);
    const shares = splitEqually(totalMicros, employees.length);

    const created = await client.mutation({
      createPayouts: {
        __args: {
          data: employees.map((employee, index) => ({
            name: payoutName({ employee, amount: { amountMicros: shares[index], currencyCode }, batch }),
            teamId,
            employeeId: employee.id,
            amount: { amountMicros: shares[index], currencyCode },
            paidAt: now,
            payoutBatch: batch,
            commissionCount: rows.length,
            ...(paidByMemberId ? { paidById: paidByMemberId } : {}),
            ...(method ? { method } : {}),
            ...(reference ? { reference } : {}),
            ...(notes ? { notes } : {}),
          })),
        },
        id: true,
        employeeId: true,
      },
    });

    await client.mutation({
      updateCommissions: {
        __args: {
          filter: { id: { in: rows.map((row) => row.id) } },
          data: { status: 'PAID', paidAt: now, payoutBatch: batch },
        },
        id: true,
      },
    });

    const createdRows = (created as { createPayouts?: { id: string; employeeId: string | null }[] }).createPayouts ?? [];

    batches.push(batch);
    totals.push({ amountMicros: totalMicros, currencyCode });
    payouts.push(
      ...employees.map((employee, index) => ({
        payoutId: createdRows.find((row) => row.employeeId === employee.id)?.id ?? null,
        employeeId: employee.id,
        employeeName: employee.name ?? '',
        amount: { amountMicros: shares[index], currencyCode },
      })),
    );
  }

  return {
    ...base,
    batch: batches.join(', '),
    total: totals[0] ?? null,
    totals,
    commissionCount: pending.length,
    employeeCount: employees.length,
    payouts,
  };
};
