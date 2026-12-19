import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_LIST_LABELS_FN } from 'src/constants/universal-identifiers';
import { listLabels } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Catálogo de solo lectura. Es herramienta porque el asistente necesita saber
// qué existe antes de poder actuar: sin esto inventaría ids y etiquetas.
export default defineLogicFunction({
  universalIdentifier: CHAT_LIST_LABELS_FN,
  name: 'chat-list-labels',
  description:
    'Fetches the account’s label catalog, with colors and descriptions. Checking it before labelling avoids inventing labels that do not exist.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/list-labels',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: { type: 'object', properties: {} },
  },
  handler: chatOperation<Record<string, never>>((ctx) => listLabels(ctx)),
});
