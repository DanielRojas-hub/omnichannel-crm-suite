import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { FN_SETUP } from 'src/constants/universal-identifiers';
import { arrangeLabelNotes, arrangePlatformViews } from 'src/logic-functions/handlers/automations/install';
import { resolveCaller } from 'src/logic-functions/handlers/caller';
import { asId, asString, memberOf, readInput } from 'src/logic-functions/handlers/input';
import { createEmployeeForMember, syncEmployeeNames } from 'src/logic-functions/handlers/setup';

// The buttons of the «Team and platforms» card on the owner's Home (#240):
// steps that used to be the admin's, or nobody's.
//   · `create-employee`: the Employee of a member who sells and earns nothing;
//   · `sync-employee-names`: each employee takes their member's name;
//   · `platform-views`: the list and the funnel of each platform that has none;
//   · `label-notes`: what each chat label does, on the label, once the admin
//     created the missing ones from the Home (#282).
//
// The owner's and the admin's, by role and on the server (caller.ts), like
// paying the team. The records are written with the caller's token, so their
// history names whoever pressed; the views too — a shared view takes VIEWS,
// which the Owner role has.

const handler = async (payload: unknown, context: LogicFunctionExecutionContext) => {
  const input = readInput<{ action?: unknown; member?: unknown }>(payload);
  const caller = await resolveCaller(memberOf(context));

  if (!caller.canManageMoney) {
    return { ok: false, code: 'NOT_ALLOWED', error: 'Only the owner or an admin can set up the team and the platforms.' };
  }

  const action = asString(input.action);

  try {
    if (action === 'create-employee') {
      const memberId = asId(input.member);

      return memberId ? await createEmployeeForMember(new CoreApiClient(), { memberId }) : { ok: false, code: 'NOT_FOUND', error: 'member is required' };
    }

    if (action === 'sync-employee-names') return { ok: true, renamed: await syncEmployeeNames(new CoreApiClient()) };
    if (action === 'platform-views') return { ok: true, ...(await arrangePlatformViews()) };
    if (action === 'label-notes') return { ok: true, ...(await arrangeLabelNotes()) };

    return { ok: false, code: 'UNKNOWN_ACTION', error: `Unknown action: ${action ?? '(none)'}` };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : String(caught) };
  }
};

export default defineLogicFunction({
  universalIdentifier: FN_SETUP,
  name: 'setup',
  description:
    "The owner's setup steps from their Home: create the Employee of a member who has none, give each employee their member's name, and create the customer views of each platform. Owner and admin only.",
  timeoutSeconds: 120,
  httpRouteTriggerSettings: {
    path: '/subscriptions/setup',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
