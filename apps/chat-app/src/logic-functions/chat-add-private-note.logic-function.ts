import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_ADD_PRIVATE_NOTE_FN } from 'src/constants/universal-identifiers';
import { addPrivateNote } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Nota interna: la ve el equipo, no el cliente.
//
// Sí es herramienta, al contrario que enviar un mensaje, y por la misma razón
// que aquella no lo es: una nota no sale del equipo. Es el sitio natural para
// que el asistente deje un resumen del hilo o un aviso, sin poder equivocarse
// de destinatario.
export default defineLogicFunction({
  universalIdentifier: CHAT_ADD_PRIVATE_NOTE_FN,
  name: 'chat-add-private-note',
  description:
    'Leaves an internal note on a conversation. The support team sees it, the customer never does. Useful to summarize a long thread, leave context for whoever picks it up next, or record a decision.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/add-private-note',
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
      note: { type: 'string', description: 'The note’s text.', multiline: true },
    },
    required: ['conversationId', 'note'],
  },
  },
  workflowActionTriggerSettings: {
    label: 'Leave an internal chat note',
    icon: 'IconLock',
  },
  // `inReplyTo` solo lo manda la bandeja al citar (#293); la herramienta no lo ofrece.
  handler: chatOperation<{ conversationId?: number; note?: string; inReplyTo?: number | null }>((ctx, body) => addPrivateNote(ctx, body)),
});
