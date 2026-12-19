import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_LIST_MESSAGES_FN } from 'src/constants/universal-identifiers';
import { listMessages } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Leer el hilo desde Chatwoot.
//
// El espejo tiene los mensajes recientes, pero no los anteriores a la
// instalación ni los que se hayan podado. Esta operación es la que llega a
// ellos, y es la que el asistente usa cuando necesita el hilo entero para
// resumir o para entender de qué va la conversación.
//
// Pagina por cursor, no por página: los dos parámetros son **ids de mensaje**.
//
// Cuánto devuelve no se elige: `MessageFinder` no acepta `limit` y sus topes son
// fijos —20 sin cursores, 20 con `before`, 100 con `after`, 1000 con los dos—.
// La descripción de abajo lo dice porque va al catálogo del asistente, y antes
// le prometía una página de 50 que Chatwoot nunca devolvió.
export default defineLogicFunction({
  universalIdentifier: CHAT_LIST_MESSAGES_FN,
  name: 'chat-list-messages',
  description:
    'Fetches a Chatwoot conversation’s messages, oldest to newest. With no cursors it returns the last 20; with `before`, the 20 before that message, to walk a long thread backwards; with `after`, the 100 after it; with both, up to 1000 within the range. Chatwoot does not allow asking for a different amount.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/list-messages',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: {
    type: 'object',
    properties: {
      conversationId: {
        type: 'number',
        description:
          'The conversation’s number in Chatwoot (the display_id, the one shown in the inbox).',
      },
      before: {
        type: 'number',
        description:
          'A message id: returns the ones before it. Omit it for the most recent ones.',
      },
      after: {
        type: 'number',
        description:
          'A message id: returns the ones after it. Together with `before` it bounds a range.',
      },
    },
    required: ['conversationId'],
  },
  },
  handler: chatOperation<{ conversationId?: number; before?: number; after?: number }>(
    (ctx, body) => listMessages(ctx, body),
  ),
});
