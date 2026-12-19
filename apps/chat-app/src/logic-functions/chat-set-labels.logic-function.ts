import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_SET_LABELS_FN } from 'src/constants/universal-identifiers';
import { setLabels } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Etiquetas de la conversación.
//
// La descripción avisa de la semántica de reemplazo porque es la trampa más
// fácil de pisar de toda la API de Chatwoot: quien lea «poner etiqueta» y mande
// solo la nueva, borra las que había. Y si el llamante es un modelo, esa
// advertencia tiene que estar donde la lee, no en un comentario del código.
export default defineLogicFunction({
  universalIdentifier: CHAT_SET_LABELS_FN,
  name: 'chat-set-labels',
  description:
    'Sets a conversation’s labels. IMPORTANT: it replaces the whole list, it does not add. To add a label you have to send the ones it already had plus the new one; to remove them all, an empty list. Check `chat-list-labels` to see which ones exist.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/set-labels',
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
      labels: {
        type: 'array',
        items: { type: 'string' },
        description: 'La lista completa de etiquetas que debe quedar.',
      },
    },
    required: ['conversationId', 'labels'],
  },
  },
  workflowActionTriggerSettings: {
    label: 'Label chat',
    icon: 'IconTags',
  },
  handler: chatOperation<{ conversationId?: number; labels?: string[] }>((ctx, body) => setLabels(ctx, body)),
});
