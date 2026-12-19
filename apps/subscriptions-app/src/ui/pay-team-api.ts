import type { PayPlan } from 'src/logic-functions/handlers/pay-plan';
import type { PayTeamCommissionsResult } from 'src/logic-functions/handlers/pay-team-commissions';
import { postRoute } from 'src/ui/forms-api';

// What «Pay the team» reads and sends: one route, pay-team (pay-plan.ts, #227).
// A refusal carries a `code` the form words.

export type { PayPlan, PayTeamCommissionsResult };

export type PayRefusal = {
  ok: false;
  code?: 'NOT_ALLOWED' | 'NOT_FOUND' | 'NOTHING_PENDING' | 'NO_ACTIVE_EMPLOYEES' | 'PLAN_CHANGED';
  error?: string;
  plan?: PayPlan;
};

/** The plan of the team: the pool, the split and what looks doubtful. */
export const previewPay = async (team: string): Promise<{ ok: true; plan: PayPlan } | PayRefusal> =>
  (await postRoute('pay-team', { team })) as { ok: true; plan: PayPlan } | PayRefusal;

/** Pay exactly what the plan showed. */
export const pay = async (
  plan: PayPlan,
  details: { method: string; reference: string; notes: string },
): Promise<PayTeamCommissionsResult | PayRefusal> =>
  (await postRoute('pay-team', {
    team: plan.teamId,
    apply: true,
    commissionIds: plan.commissionIds,
    totals: plan.pools.map((pool) => pool.total),
    ...(details.method ? { method: details.method } : {}),
    ...(details.reference.trim() ? { reference: details.reference.trim() } : {}),
    ...(details.notes.trim() ? { notes: details.notes.trim() } : {}),
  })) as PayTeamCommissionsResult | PayRefusal;
