import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_LIST_CANNED_RESPONSES_FN } from 'src/constants/universal-identifiers';
import { listCannedResponses } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Catálogo de solo lectura, como el de etiquetas y equipos.
export default defineLogicFunction({
  universalIdentifier: CHAT_LIST_CANNED_RESPONSES_FN,
  name: 'chat-list-canned-responses',
  description:
    'Fetches the account’s canned responses, with their shortcut and their content. They are the texts the team has written for the usual questions.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/list-canned-responses',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: { type: 'object', properties: {} },
  },
  handler: chatOperation<Record<string, never>>((ctx) => listCannedResponses(ctx)),
});
