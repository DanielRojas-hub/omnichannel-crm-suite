import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import { runAgent } from 'twenty-sdk/logic-function';

import {
  CHAT_SUMMARIZER_AGENT,
  CHAT_SUMMARIZE_CONVERSATION_FN,
} from 'src/constants/universal-identifiers';
import { agentText, gateOnResolved } from 'src/logic-functions/handlers/ai/on-resolved';

// Resume la conversación cuando se resuelve, y lo deja en el espejo.
//
// PARA QUIÉN ES EL RESUMEN
// No para quien la cerró: esa persona acaba de vivirla. Es para el comercial que
// tres meses después abre la ficha del cliente antes de una llamada, ve seis
// conversaciones y no va a leer ninguna. Ese resumen es lo único que va a leer,
// y es lo que convierte el historial de soporte en información de CRM.
//
// UNA SOLA IA
// No hay modelo propio ni panel aparte: esto llama a `runAgent`, que es el mismo
// motor y la misma clave de proveedor que usa el asistente del CRM. Lo único
// nuestro es el prompt del agente.
const handler = async (event: unknown) => {
  const gate = await gateOnResolved(event);

  if (!gate.ok) return { ok: true, skipped: gate.skipped };

  const { conversation, client } = gate;

  // Ya resumida: resolver y reabrir una conversación es normal, y no hay razón
  // para pagar el resumen otra vez si nada cambió.
  if (conversation.aiSummary) {
    return { ok: true, skipped: 'ya tenía resumen' };
  }

  const { text: summary, error } = agentText(
    await runAgent({
      agentUniversalIdentifier: CHAT_SUMMARIZER_AGENT,
      prompt: `Resume esta conversación de soporte.\n\n${conversation.transcript}`,
    }),
  );

  if (summary.length === 0) {
    return { ok: false, error: error ?? 'el agente devolvió un resumen vacío' };
  }

  await client.mutation({
    updateChatConversation: {
      __args: { id: conversation.id, data: { aiSummary: summary } },
      id: true,
    },
  });

  return { ok: true, conversationId: conversation.id, longitud: summary.length };
};

export default defineLogicFunction({
  universalIdentifier: CHAT_SUMMARIZE_CONVERSATION_FN,
  name: 'chat-summarize-conversation',
  description:
    'Summarizes a resolved chat conversation and stores the summary on the record, for whoever reads it months later.',
  timeoutSeconds: 120,
  databaseEventTriggerSettings: {
    eventName: 'chatConversation.updated',
    updatedFields: ['status'],
  },
  // Para rehacerlo a mano cuando el resumen salió pobre, o después de cambiar el
  // prompt del agente.
  httpRouteTriggerSettings: {
    path: '/chat/summarize',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
