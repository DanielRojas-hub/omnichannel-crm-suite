import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_MARK_READ_FN } from 'src/constants/universal-identifiers';
import { markRead } from 'src/logic-functions/handlers/chatwoot/operations';
import { afterMarkRead, writeReadState } from 'src/logic-functions/handlers/chatwoot/read-state';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Marca la conversación como vista, que es lo que hace bajar el contador de sin
// leer. Escribe también el espejo, porque Chatwoot no manda webhook de esto; ver
// `handlers/chatwoot/read-state.ts`.
const handler = chatOperation<{ conversationId?: number }>(async (ctx, body) => {
  const resultado = await markRead(ctx, body);

  if (!resultado.ok || !body.conversationId) return resultado;

  const espejo = await writeReadState(new CoreApiClient(), body.conversationId, (fila) =>
    afterMarkRead(fila, new Date()),
  );

  return { ...resultado, espejo };
});

export default defineLogicFunction({
  universalIdentifier: CHAT_MARK_READ_FN,
  name: 'chat-mark-read',
  description:
    'Marks a conversation as seen by the agent. It clears its unread counter, in Chatwoot and in the mirror.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/mark-read',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
