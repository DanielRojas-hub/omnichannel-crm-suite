import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_MARK_UNREAD_FN } from 'src/constants/universal-identifiers';
import { markUnread } from 'src/logic-functions/handlers/chatwoot/operations';
import {
  afterMarkUnread,
  readStateOf,
  writeReadState,
} from 'src/logic-functions/handlers/chatwoot/read-state';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Marca la conversación como no leída (#13), como «Marcar como no leída» en la
// tarjeta de Chatwoot. Escribe también el espejo con lo que Chatwoot contesta,
// porque no manda webhook de esto; ver `handlers/chatwoot/read-state.ts`.
const handler = chatOperation<{ conversationId?: number }>(async (ctx, body) => {
  const resultado = await markUnread(ctx, body);

  if (!resultado.ok || !body.conversationId) return resultado;

  const estado = readStateOf((resultado as { data?: unknown }).data);

  // Sin contador en la respuesta no se inventa uno: el barrido lo repondrá.
  if (estado === null) return { ...resultado, espejo: 'sin contador en la respuesta' };

  const espejo = await writeReadState(new CoreApiClient(), body.conversationId, (fila) =>
    afterMarkUnread(fila, estado),
  );

  return { ...resultado, espejo };
});

export default defineLogicFunction({
  universalIdentifier: CHAT_MARK_UNREAD_FN,
  name: 'chat-mark-unread',
  description:
    'Marks a conversation as unread: its last incoming message counts as unread again, in Chatwoot and in the mirror.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/mark-unread',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
