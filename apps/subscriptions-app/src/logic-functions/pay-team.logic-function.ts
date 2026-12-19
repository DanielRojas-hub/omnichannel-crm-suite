import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { FN_PAY_TEAM } from 'src/constants/universal-identifiers';
import { resolveCaller } from 'src/logic-functions/handlers/caller';
import { asId, asString, memberOf, readInput } from 'src/logic-functions/handlers/input';
import { asMethod } from 'src/logic-functions/handlers/methods';
import { type Money } from 'src/logic-functions/handlers/money';
import { payTeamCommissions } from 'src/logic-functions/handlers/pay-team-commissions';
import { loadTeamPayPlan, samePlan } from 'src/logic-functions/handlers/pay-plan';

// «Pay the team» (pay-plan.ts, #227): without `apply`, the plan — the pool per
// currency, the split and what looks doubtful; with it, the payment of exactly
// the commissions that were shown, if nothing changed since.
//
// The owner's and the admin's, by role and on the server (caller.ts): the
// command only hides the button, and the route is reachable from any session.
// Each refusal carries a `code` the form words.

const ids = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

const totals = (value: unknown): Money[] =>
  Array.isArray(value)
    ? value.flatMap((item) => {
        const money = item as { amountMicros?: unknown; currencyCode?: unknown } | null;

        return money && typeof money.amountMicros === 'number' && typeof money.currencyCode === 'string'
          ? [{ amountMicros: money.amountMicros, currencyCode: money.currencyCode }]
          : [];
      })
    : [];

const handler = async (payload: unknown, context: LogicFunctionExecutionContext) => {
  const input = readInput<{
    team?: unknown;
    apply?: unknown;
    commissionIds?: unknown;
    totals?: unknown;
    method?: unknown;
    reference?: unknown;
    notes?: unknown;
  }>(payload);
  const caller = await resolveCaller(memberOf(context));

  if (!caller.canManageMoney) {
    return { ok: false, code: 'NOT_ALLOWED', error: 'Only the owner or an admin can pay the team.' };
  }

  const teamId = asId(input.team);

  if (!teamId) return { ok: false, code: 'NOT_FOUND', error: 'team is required' };

  const client = new CoreApiClient();
  const plan = await loadTeamPayPlan(client, teamId);

  if (!plan) return { ok: false, code: 'NOT_FOUND', error: `Team ${teamId} not found` };
  if (input.apply !== true) return { ok: true, plan };

  if (plan.commissionIds.length === 0) return { ok: false, code: 'NOTHING_PENDING', error: 'Nothing is pending for this team.', plan };
  if (plan.employees.length === 0) {
    return { ok: false, code: 'NO_ACTIVE_EMPLOYEES', error: 'The team has no active employees to split the pool among.', plan };
  }
  if (!samePlan(plan, { commissionIds: ids(input.commissionIds), totals: totals(input.totals) })) {
    return { ok: false, code: 'PLAN_CHANGED', error: 'What is pending changed since it was shown: look at it again.', plan };
  }

  return payTeamCommissions(client, {
    teamId,
    method: asMethod(input.method),
    reference: asString(input.reference),
    notes: asString(input.notes),
    paidByMemberId: caller.workspaceMemberId,
    commissionIds: plan.commissionIds,
  });
};

export default defineLogicFunction({
  universalIdentifier: FN_PAY_TEAM,
  name: 'pay-team',
  description:
    "Pays a team its pending commissions from the app's own form: first the plan (the pool per currency, how it splits among the active employees, and the commissions of a payment that is no longer confirmed), then the payment of exactly what was shown. Owner and admin only.",
  timeoutSeconds: 120,
  httpRouteTriggerSettings: {
    path: '/subscriptions/pay-team',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
