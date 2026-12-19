import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_ASSIGN_FN } from 'src/constants/universal-identifiers';
import { assign, assignToSelf } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';
import { failure } from 'src/shared/operation-errors';

// Asignar a un agente.
//
// A un equipo ya no (2026-09-26): el dueño quiere fuera la asignación de
// equipos. Un `teamId` se rechaza en vez de ignorarse: sin `assigneeId`, la
// llamada le quitaría la conversación al agente que la tiene.
export default defineLogicFunction({
  universalIdentifier: CHAT_ASSIGN_FN,
  name: 'chat-assign',
  description:
    'Assigns a conversation to an agent (`assigneeId`). Sending an empty id unassigns. The ids come from `chat-list-agents`. Teams are not assigned from Twenty.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/assign',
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
      assigneeId: {
        type: 'number',
        description: 'The agent’s id in Chatwoot. Empty to unassign.',
      },
      toSelf: {
        type: 'boolean',
        description:
          'Assign it to the caller. It is resolved with their own Chatwoot token; their agent id is not needed.',
      },
    },
    required: ['conversationId'],
  },
  },
  workflowActionTriggerSettings: {
    label: 'Assign chat',
    icon: 'IconUserCheck',
  },
  handler: chatOperation<{
    conversationId?: number;
    assigneeId?: number | null;
    teamId?: unknown;
    toSelf?: boolean;
  }>((ctx, body) => {
    if (body.teamId !== undefined) {
      return Promise.resolve(failure('INVALID_REQUEST', 'teams are not assigned from Twenty'));
    }

    return body.toSelf === true ? assignToSelf(ctx, body) : assign(ctx, body);
  }),
});
