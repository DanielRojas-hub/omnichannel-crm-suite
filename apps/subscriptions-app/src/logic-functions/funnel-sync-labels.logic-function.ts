import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_CONVERSATION_OBJECT, FN_FUNNEL_SYNC_LABELS } from 'src/constants/universal-identifiers';
import { graphql } from 'src/logic-functions/handlers/automations/graphql';
import { syncLabels } from 'src/logic-functions/handlers/funnel';
import { FUNNEL_OUTPUT } from 'src/logic-functions/handlers/funnel-output';
import { asId, readInput } from 'src/logic-functions/handlers/input';

// The agent tags the conversation from the inbox and never opens the CRM.
const handler = async (payload: unknown) => {
  const input = readInput(payload);
  const conversationId = asId(input.conversation) ?? asId(input.conversationId);

  if (!conversationId) return { ok: false, error: 'conversation is required' };

  return syncLabels(new CoreApiClient(), graphql, { conversationId });
};

export default defineLogicFunction({
  universalIdentifier: FN_FUNNEL_SYNC_LABELS,
  name: 'funnel-sync-labels',
  description:
    'Moves the person behind a conversation according to its Chatwoot labels: cotizado to Quoted, prueba to On trial, perdido to Lost. Never a live customer.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/funnel-sync-labels',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Move stage from chat labels',
    icon: 'IconTag',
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
