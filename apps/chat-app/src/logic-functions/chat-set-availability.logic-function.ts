import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_SET_AVAILABILITY_FN } from 'src/constants/universal-identifiers';
import { setAvailability } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Disponibilidad del agente: online, ocupado, ausente.
//
// **Sin `toolTriggerSettings` a propósito.** Es la segunda operación que se
// queda fuera del catálogo de la IA, después de enviar mensajes, y por una razón
// parecida: decir que estás disponible es una declaración sobre una persona, y
// esa la hace la persona. Un asistente marcando «ausente» a alguien que está
// trabajando le quitaría el trabajo sin que se entere.
export default defineLogicFunction({
  universalIdentifier: CHAT_SET_AVAILABILITY_FN,
  name: 'chat-set-availability',
  description:
    'Changes the caller’s availability in Chatwoot: online, busy or offline. It is what decides whether auto-assignment sends them conversations.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/set-availability',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler: chatOperation<{ availability?: string }>((ctx, body) =>
    setAvailability(ctx, body),
  ),
});
