import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_EXECUTE_MACRO_FN } from 'src/constants/universal-identifiers';
import { executeMacro } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Ejecutar una macro sobre una conversación.
//
// Es herramienta y acción de workflow: una macro es exactamente el tipo de cosa
// que tiene sentido disparar desde una automatización del CRM —«cuando se cierra
// la oportunidad, ejecutá la macro de despedida»— además de desde la bandeja.
//
// Ojo con lo que puede hacer: una macro puede **enviar un mensaje al cliente**
// (`send_message` en su servicio de ejecución). Se expone igualmente porque el
// contenido lo escribió una persona al definirla, que es distinto de dejar que
// un modelo redacte texto libre hacia fuera.
export default defineLogicFunction({
  universalIdentifier: CHAT_EXECUTE_MACRO_FN,
  name: 'chat-execute-macro',
  description:
    'Runs a macro on a conversation. The ids come from `chat-list-macros`. A macro can assign, label, change the status and send an already written message, all at once.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/execute-macro',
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
        macroId: { type: 'number', description: 'The macro’s id in Chatwoot.' },
      },
      required: ['conversationId', 'macroId'],
    },
  },
  workflowActionTriggerSettings: {
    label: 'Run a chat macro',
    icon: 'IconToolsKitchen2',
  },
  handler: chatOperation<{ conversationId?: number; macroId?: number }>(
    (ctx, body) => executeMacro(ctx, body),
  ),
});
