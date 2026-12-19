import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { FN_OFFBOARD_MEMBER } from 'src/constants/universal-identifiers';
import { graphql } from 'src/logic-functions/handlers/automations/graphql';
import { resolveCaller } from 'src/logic-functions/handlers/caller';
import { asId, memberOf, readInput } from 'src/logic-functions/handlers/input';
import { inventoryOf, listMembers, memberOfRecord, offboardMember } from 'src/logic-functions/handlers/offboard';
import { settings } from 'src/logic-functions/handlers/settings';

// "Offboard a member" (handlers/offboard.ts): without `apply`, what the member
// leaves behind; with it, their work passed on and their employee rows
// deactivated. Everything with the caller's token, so Chat takes the
// conversations to Chatwoot signed by them.
//
// The owner's and the admin's, by role and on the server (caller.ts): the
// command only hides the button, and the route is reachable from any session.
// Each refusal carries a `code` the form translates.
const handler = async (payload: unknown, context: LogicFunctionExecutionContext) => {
  const input = readInput<{ member?: unknown; record?: unknown; passTo?: unknown; apply?: unknown }>(payload);
  const caller = await resolveCaller(memberOf(context));

  if (!caller.canManageMoney) {
    return { ok: false, code: 'NOT_ALLOWED', error: 'Only the owner or an admin can offboard a member.' };
  }

  const client = new CoreApiClient();

  try {
    const members = await listMembers(client);
    const recordId = asId(input.record);
    const memberId = asId(input.member) ?? (recordId ? await memberOfRecord(client, recordId) : null);
    const member = members.find((row) => row.id === memberId) ?? null;

    if (!member) return { ok: true, members, inventory: null };

    if (member.id === caller.workspaceMemberId) {
      return { ok: false, code: 'SELF', error: 'You cannot offboard yourself.', members };
    }

    if (input.apply !== true) {
      return { ok: true, members, inventory: await inventoryOf(client, graphql, member, settings().currencyCode) };
    }

    const passToId = asId(input.passTo);
    const passTo = passToId ? (members.find((row) => row.id === passToId) ?? null) : null;

    if (passToId && (!passTo || passTo.id === member.id)) {
      return { ok: false, code: 'BAD_TARGET', error: 'Pass it to another member, or to nobody.' };
    }

    return await offboardMember(client, graphql, { member, passTo });
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : String(caught) };
  }
};

export default defineLogicFunction({
  universalIdentifier: FN_OFFBOARD_MEMBER,
  name: 'offboard-member',
  description:
    "Before a member is removed: shows what they leave behind (open tasks, open conversations, employee rows and their teams' pending commissions) and passes it to another member or to nobody, deactivating their employee rows. Customers are the platform's, not theirs. Owner and admin only.",
  timeoutSeconds: 120,
  httpRouteTriggerSettings: {
    path: '/subscriptions/offboard-member',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
