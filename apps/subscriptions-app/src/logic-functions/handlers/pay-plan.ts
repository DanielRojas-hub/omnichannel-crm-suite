import { type Money, splitEqually } from './money';
import { poolsByCurrency } from './pay-team-commissions';
import { type Client, type CommissionRecord, type EmployeeRecord, listActiveEmployees, listPendingCommissions, loadTeam } from './records';

// «PAY THE TEAM», SAID BEFORE IT IS DONE (#227)
//
// Paying the team was a manual workflow: Twenty's generic form, with no total,
// no split and no word of who gets what, and afterwards the diagram of the run.
// It is the owner's most delicate money job, so it is now a form of the app:
// first this plan — the pool per currency, how many commissions, how it splits
// among the active employees, and which of them come from a payment that is no
// longer confirmed — and then the payment of exactly what was shown
// (`samePlan`): if something changed in between, it is said and nothing is paid.

export type PayPlanPool = {
  currencyCode: string;
  commissionCount: number;
  total: Money;
  shares: { employeeId: string; employeeName: string; amount: Money }[];
};

export type PayPlan = {
  teamId: string;
  teamName: string;
  /** What will be paid, and nothing else. */
  commissionIds: string[];
  pools: PayPlanPool[];
  employees: { id: string; name: string }[];
  /**
   * Pending commissions of a payment that is no longer confirmed: refunded or
   * cancelled. They are paid like the rest unless someone voids them first:
   * the form says so (#195).
   */
  doubtful: { commissionId: string; commissionName: string; paymentStatus: string | null }[];
};

export const planTeamPayment = (
  team: { id: string; name: string | null },
  pending: CommissionRecord[],
  employees: EmployeeRecord[],
  paymentStatus: Map<string, string | null>,
): PayPlan => {
  const pools = [...poolsByCurrency(pending)].map(([currencyCode, rows]) => {
    const totalMicros = rows.reduce((sum, row) => sum + (row.amount?.amountMicros ?? 0), 0);
    const shares = splitEqually(totalMicros, employees.length);

    return {
      currencyCode,
      commissionCount: rows.length,
      total: { amountMicros: totalMicros, currencyCode },
      shares: employees.map((employee, index) => ({
        employeeId: employee.id,
        employeeName: employee.name ?? '',
        amount: { amountMicros: shares[index] ?? 0, currencyCode },
      })),
    };
  });

  return {
    teamId: team.id,
    teamName: team.name ?? '',
    commissionIds: pending.map((row) => row.id),
    pools,
    employees: employees.map((employee) => ({ id: employee.id, name: employee.name ?? '' })),
    doubtful: pending
      .filter((row) => row.paymentId && paymentStatus.has(row.paymentId) && paymentStatus.get(row.paymentId) !== 'CONFIRMED')
      .map((row) => ({ commissionId: row.id, commissionName: row.name ?? '', paymentStatus: paymentStatus.get(row.paymentId as string) ?? null })),
  };
};

/**
 * Whether what is pending now is what the owner was shown: the same
 * commissions, and the same total in each currency. Otherwise the payment
 * waits for them to look again.
 */
export const samePlan = (plan: PayPlan, shown: { commissionIds: readonly string[]; totals: readonly Money[] }): boolean => {
  const sorted = (ids: readonly string[]) => [...ids].sort().join(',');
  const totals = (list: readonly Money[]) =>
    [...list]
      .map((money) => `${money.currencyCode}:${money.amountMicros}`)
      .sort()
      .join(',');

  return sorted(plan.commissionIds) === sorted(shown.commissionIds) && totals(plan.pools.map((pool) => pool.total)) === totals(shown.totals);
};

const paymentStatuses = async (client: Client, ids: string[]): Promise<Map<string, string | null>> => {
  if (ids.length === 0) return new Map();

  const result = await client.query({
    payments: {
      __args: { filter: { id: { in: ids } }, first: ids.length },
      edges: { node: { id: true, status: true } },
    },
  });
  const rows = ((result as { payments?: { edges?: { node: { id: string; status: string | null } }[] } }).payments?.edges ?? []).map(
    (edge) => edge.node,
  );

  return new Map(rows.map((row) => [row.id, row.status]));
};

/** The plan of a team, as it stands; `null` when there is no such team. */
export const loadTeamPayPlan = async (client: Client, teamId: string): Promise<PayPlan | null> => {
  const team = await loadTeam(client, teamId);

  if (!team) return null;

  const [pending, employees] = await Promise.all([listPendingCommissions(client, teamId), listActiveEmployees(client, teamId)]);
  const paymentIds = [...new Set(pending.map((row) => row.paymentId).filter((id): id is string => !!id))];

  return planTeamPayment(team, pending, employees, await paymentStatuses(client, paymentIds));
};
