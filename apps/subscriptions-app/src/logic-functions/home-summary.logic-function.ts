import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { FN_HOME_SUMMARY } from 'src/constants/universal-identifiers';
import { graphql } from 'src/logic-functions/handlers/automations/graphql';
import { resolveCaller } from 'src/logic-functions/handlers/caller';
import { homeSummary, homeWindow } from 'src/logic-functions/handlers/home';
import { asId, memberOf, readInput } from 'src/logic-functions/handlers/input';
import { settings } from 'src/logic-functions/handlers/settings';

// What the Home page shows (handlers/home.ts): the caller's day, read with the
// caller's own token, and the app's token only for their teams and, if they may
// handle money, the month. The page sends its own day and month.
const handler = async (payload: unknown, context: LogicFunctionExecutionContext) => {
  const input = readInput<{ platformId?: unknown; dayStart?: unknown; dayEnd?: unknown; monthStart?: unknown }>(payload);
  const caller = await resolveCaller(memberOf(context));

  try {
    return await homeSummary(
      { client: new CoreApiClient(), app: new CoreApiClient({ runAs: 'application' }), gql: graphql },
      {
        memberId: caller.workspaceMemberId,
        canSeeMoney: caller.canManageMoney,
        canInstall: caller.canInstall,
        platformId: asId(input.platformId),
        window: homeWindow(input, new Date().toISOString()),
        currencyCode: settings().currencyCode,
        commission: { rate: settings().defaultCommissionRate, methods: settings().commissionMethods },
      },
    );
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : String(caught) };
  }
};

export default defineLogicFunction({
  universalIdentifier: FN_HOME_SUMMARY,
  name: 'home-summary',
  description:
    "What the Home page shows to whoever opens it: their chats waiting for a reply and tasks due, the team's tasks and chats nobody has, the leads, trials ending and customers up for renewal of their platforms, and for the owner the month in money.",
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/subscriptions/home-summary',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
