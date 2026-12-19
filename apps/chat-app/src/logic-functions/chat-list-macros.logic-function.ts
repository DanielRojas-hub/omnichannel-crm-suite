import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_LIST_MACROS_FN } from 'src/constants/universal-identifiers';
import { listMacros } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Catálogo de solo lectura, como el de etiquetas y equipos.
export default defineLogicFunction({
  universalIdentifier: CHAT_LIST_MACROS_FN,
  name: 'chat-list-macros',
  description:
    'Fetches the account’s macros with their id and name. A macro is a named sequence of actions —assign, label, resolve, reply— the team keeps ready for the usual cases.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/list-macros',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: { type: 'object', properties: {} },
  },
  handler: chatOperation<Record<string, never>>((ctx) => listMacros(ctx)),
});
