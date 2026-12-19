import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_SET_PRIORITY_FN } from 'src/constants/universal-identifiers';
import { setPriority } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Prioridad de la conversación. Vacío la quita, que es el estado normal en
// Chatwoot: una conversación no tiene prioridad hasta que alguien se la pone.
export default defineLogicFunction({
  universalIdentifier: CHAT_SET_PRIORITY_FN,
  name: 'chat-set-priority',
  description:
    'Sets or clears a conversation’s priority. Leaving `priority` empty clears it.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/set-priority',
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
      priority: {
        type: 'string',
        enum: ['low', 'medium', 'high', 'urgent'],
        description: 'Priority. Omit it or send it empty to clear it.',
      },
    },
    required: ['conversationId'],
  },
  },
  workflowActionTriggerSettings: {
    label: 'Change chat priority',
    icon: 'IconFlag',
  },
  handler: chatOperation<{ conversationId?: number; priority?: string | null }>((ctx, body) => setPriority(ctx, body)),
});
