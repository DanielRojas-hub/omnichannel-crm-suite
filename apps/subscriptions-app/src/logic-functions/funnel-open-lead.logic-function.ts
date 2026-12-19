import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_CONVERSATION_OBJECT, FN_FUNNEL_OPEN_LEAD } from 'src/constants/universal-identifiers';
import { graphql } from 'src/logic-functions/handlers/automations/graphql';
import { openLead } from 'src/logic-functions/handlers/funnel';
import { FUNNEL_OUTPUT } from 'src/logic-functions/handlers/funnel-output';
import { asId, readInput } from 'src/logic-functions/handlers/input';

// A conversation opens a lead on its person (handlers/funnel.ts). Runs on the
// conversation's creation and on the update that links it to a person. Nobody
// becomes the customer's owner: the platform's team looks after them (#312).
const handler = async (payload: unknown) => {
  const input = readInput(payload);
  const conversationId = asId(input.conversation) ?? asId(input.conversationId);

  if (!conversationId) return { ok: false, error: 'conversation is required' };

  return openLead(new CoreApiClient(), graphql, { conversationId });
};

export default defineLogicFunction({
  universalIdentifier: FN_FUNNEL_OPEN_LEAD,
  name: 'funnel-open-lead',
  description:
    'A conversation opens a lead: the person behind it becomes a Lead if they had no stage (or were lost and wrote again), and gets the platform the chat names if they had none. Idempotent.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/funnel-open-lead',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Open lead from conversation',
    icon: 'IconUserPlus',
    inputSchema: [
      {
        type: 'object',
        properties: {
          conversation: { type: 'record', objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT, label: 'Conversation' },
        },
      },
    ],
    outputSchema: [FUNNEL_OUTPUT],
  },
  handler,
});
