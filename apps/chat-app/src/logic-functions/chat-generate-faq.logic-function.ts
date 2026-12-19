import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import { runAgent } from 'twenty-sdk/logic-function';

import {
  CHAT_FAQ_AGENT,
  CHAT_GENERATE_FAQ_FN,
} from 'src/constants/universal-identifiers';
import { agentText, gateOnResolved } from 'src/logic-functions/handlers/ai/on-resolved';

// Convierte una conversación resuelta en un artículo de la base de conocimiento.
//
// LA IDEA, QUE ES DE CAPTAIN Y ES BUENA
// La documentación de soporte que sirve no la escribe quien diseñó el producto:
// ya está escrita, repartida en las respuestas que el equipo dio a la misma
// pregunta cuarenta veces. `ConversationFaqService` de Chatwoot la recoge; esto
// hace lo mismo.
//
// TRES DECISIONES QUE NO SON ADORNO
//
// 1 · **Nace en borrador.** Un agente contestando a un cliente concreto concede
//     excepciones y promete plazos. Publicar eso como doctrina convierte un
//     favor en una política. Alguien lo lee antes.
//
// 2 · **Se deduplica por la pregunta.** Captain deduplica por embedding; aquí no
//     hay vectores, así que se compara la pregunta normalizada. Es más tosco:
//     dos formas distintas de preguntar lo mismo crearán dos artículos. Se
//     prefiere eso a no deduplicar nada, y `sourceCount` deja ver cuáles se
//     repiten para que alguien las funda a mano.
//
// 3 · **El agente puede decir NADA.** Es la salida más importante que tiene: la
//     mayoría de las conversaciones no contienen una pregunta reutilizable, y un
//     generador que siempre genera llena la base de basura en una semana.
const handler = async (event: unknown) => {
  const gate = await gateOnResolved(event);

  if (!gate.ok) return { ok: true, skipped: gate.skipped };

  const { conversation, client } = gate;

  const { text: answer, error } = agentText(
    await runAgent({
      agentUniversalIdentifier: CHAT_FAQ_AGENT,
      prompt: `Conversación resuelta:\n\n${conversation.transcript}`,
    }),
  );

  if (error !== null) return { ok: false, error };

  if (answer.length === 0 || answer.toUpperCase().startsWith('NADA')) {
    return { ok: true, skipped: 'no hay pregunta reutilizable' };
  }

  const question = answer.match(/PREGUNTA:\s*([\s\S]*?)(?=\n(?:RESPUESTA|IDIOMA):|$)/i)?.[1]?.trim();
  const reply = answer.match(/RESPUESTA:\s*([\s\S]*?)(?=\nIDIOMA:|$)/i)?.[1]?.trim();
  // El idioma es opcional en la salida: un modelo que no lo ponga no invalida
  // el artículo, solo lo deja sin idioma, que es como estaban todos (#50).
  const language = answer.match(/IDIOMA:\s*([a-z]{2,3})\b/i)?.[1]?.toLowerCase() ?? null;

  if (!question || !reply) {
    return { ok: false, error: 'the agent did not keep to the format', devuelto: answer.slice(0, 200) };
  }

  const existing = await client.query({
    chatKnowledgeArticles: {
      __args: { filter: { question: { ilike: question } }, first: 1 },
      edges: { node: { id: true, sourceCount: true } },
    },
  });

  const hit = existing.chatKnowledgeArticles?.edges?.[0]?.node as unknown as
    | { id: string; sourceCount: number | null }
    | undefined;

  if (hit) {
    // No se reescribe la respuesta: la que está puede haberla corregido una
    // persona, y pisarla sería deshacer ese trabajo en silencio. Solo se cuenta
    // que la pregunta ha vuelto a salir.
    await client.mutation({
      updateChatKnowledgeArticle: {
        __args: { id: hit.id, data: { sourceCount: (hit.sourceCount ?? 1) + 1 } },
        id: true,
      },
    });

    return { ok: true, conversationId: conversation.id, repetida: hit.id };
  }

  const created = await client.mutation({
    createChatKnowledgeArticle: {
      __args: {
        data: {
          question,
          answer: reply,
          status: 'DRAFT',
          source: 'CONVERSATION',
          sourceCount: 1,
          ...(language ? { language } : {}),
          // De dónde salió, para que quien revise el borrador pueda leer la
          // conversación y no solo el resumen del modelo (#50).
          chatConversationId: conversation.id,
        },
      },
      id: true,
    },
  });

  return {
    ok: true,
    conversationId: conversation.id,
    articuloCreado: created.createChatKnowledgeArticle?.id,
  };
};

export default defineLogicFunction({
  universalIdentifier: CHAT_GENERATE_FAQ_FN,
  name: 'chat-generate-faq',
  description:
    'Extracts from a resolved conversation the question it answered and leaves it as a draft article for someone to approve.',
  timeoutSeconds: 120,
  databaseEventTriggerSettings: {
    eventName: 'chatConversation.updated',
    updatedFields: ['status'],
  },
  httpRouteTriggerSettings: {
    path: '/chat/generate-faq',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
