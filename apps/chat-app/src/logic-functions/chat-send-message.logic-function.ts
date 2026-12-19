import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_SEND_MESSAGE_FN } from 'src/constants/universal-identifiers';
import { sendMessage } from 'src/logic-functions/handlers/chatwoot/operations';
import { recordWindowClosed } from 'src/logic-functions/handlers/chatwoot/reply-window';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';
import { WINDOW_CLOSED_CODE } from 'src/shared/channel';

// Enviar un mensaje al cliente.
//
// **No declara `toolTriggerSettings` a propósito.** Es la única operación que
// habla con una persona de fuera, y esa es exactamente la que no queremos que un
// asistente ejecute por su cuenta. El diseño es que la IA redacte y deje el
// texto en el composer, y que quien lo envíe sea quien firma.
//
// Chatwoot llegó a la misma conclusión por el camino largo: su asistente tiene
// una herramienta de handoff y un servicio entero
// (`assistant_false_promise_service`) dedicado a detectar cuando el bot promete
// algo que no puede cumplir. Aquí ese problema no se puede dar.
//
// Si Chatwoot dice que la ventana está cerrada, no se envía nada (ver
// `sendMessage`) y se apunta en el espejo: la bandeja lo creía abierta porque
// ningún evento avisa cuando caduca, y así pasa a plantillas en el siguiente
// latido en vez de a los quince minutos.
// `inReplyTo`: el id de Chatwoot del mensaje que se cita (#293).
type Body = { conversationId?: number; content?: string; isPrivate?: boolean; inReplyTo?: number | null };

export default defineLogicFunction({
  universalIdentifier: CHAT_SEND_MESSAGE_FN,
  name: 'chat-send-message',
  description:
    'Sends a message to a Chatwoot conversation.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/send-message',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler: chatOperation<Body>(async (ctx, body) => {
    const result = await sendMessage(ctx, body);

    if ('code' in result && result.code === WINDOW_CLOSED_CODE && typeof body.conversationId === 'number') {
      await recordWindowClosed(new CoreApiClient(), body.conversationId);
    }

    return result;
  }),
});
