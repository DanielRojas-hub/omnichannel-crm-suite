import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_SEND_TEMPLATE_FN } from 'src/constants/universal-identifiers';
import {
  type SendConversationTemplateInput,
  sendConversationTemplate,
} from 'src/logic-functions/handlers/chatwoot/outbound';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Enviar una plantilla de WhatsApp en una conversación que ya existe.
//
// Es la plantilla del selector de la bandeja, y lo único que se le puede escribir a un cliente con
// la ventana de 24 horas cerrada. A diferencia de `chat-notify-template`, que
// parte de una Person y busca o abre la conversación, esta parte de la
// conversación y exige que la plantilla sea de su misma bandeja.
//
// **Sin `toolTriggerSettings`**, por lo mismo que `chat-send-message`: habla con
// una persona de fuera, y eso lo decide quien firma, no un asistente. Además,
// cada plantilla la cobra el proveedor.
export default defineLogicFunction({
  universalIdentifier: CHAT_SEND_TEMPLATE_FN,
  name: 'chat-send-template',
  description:
    'Sends an approved WhatsApp template, with its variables, in a Chatwoot conversation. It works with the 24-hour window closed.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/send-template',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler: chatOperation<SendConversationTemplateInput>((ctx, body) =>
    sendConversationTemplate(ctx, new CoreApiClient(), body),
  ),
});
