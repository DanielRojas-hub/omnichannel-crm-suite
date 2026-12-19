import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_TOGGLE_STATUS_FN } from 'src/constants/universal-identifiers';
import { toggleStatus } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Resolver, reabrir, marcar pendiente o posponer.
//
// `snoozed` es el que necesita `snoozedUntil`. Chatwoot ofrece además un
// «hasta la próxima respuesta», que es posponer sin fecha: se consigue mandando
// `snoozed` sin `snoozedUntil`.
export default defineLogicFunction({
  universalIdentifier: CHAT_TOGGLE_STATUS_FN,
  name: 'chat-toggle-status',
  description:
    'Changes a conversation’s status: `open` to reopen it, `resolved` to close it, `pending` to leave it waiting, `snoozed` to snooze it.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/toggle-status',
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
      status: {
        type: 'string',
        enum: ['open', 'resolved', 'pending', 'snoozed'],
        description:
          'The status it moves to, as Chatwoot says it. The record shows it in UPPERCASE (OPEN, RESOLVED…); the operation accepts both forms.',
      },
      snoozedUntil: {
        type: 'string',
        description:
          'Until when it is snoozed: an ISO 8601 date, or Unix seconds. Only with `snoozed`; omitting it snoozes until the customer’s next reply. Chatwoot only understands Unix seconds; the operation does the conversion.',
      },
    },
    required: ['conversationId', 'status'],
  },
  },
  workflowActionTriggerSettings: {
    label: 'Change chat status',
    icon: 'IconProgress',
  },
  handler: chatOperation<{
    conversationId?: number;
    status?: string;
    snoozedUntil?: string | number;
  }>((ctx, body) => toggleStatus(ctx, body)),
});
