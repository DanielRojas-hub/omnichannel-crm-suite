import { CoreApiClient } from 'twenty-client-sdk/core';

// Arma el hilo de una conversación en texto plano, para dárselo a un agente.
//
// LO QUE HACE FALTA DECIDIR AQUÍ, Y NO ES OBVIO
// Un hilo de soporte no es una lista de mensajes: tiene tres voces que un modelo
// confunde con facilidad si se las das sin etiquetar. El cliente, el agente, y
// las notas internas que el cliente **nunca vio**. Un resumen que cite una nota
// interna como si el cliente la hubiera leído es peor que no resumir.
//
// Por eso cada línea va prefijada, y la nota privada va marcada explícitamente.
// Es lo mismo que hace Chatwoot en sus plantillas («User:», «Support Agent:»),
// y por la misma razón.

const MAX_MESSAGES = 120;

type MessageRow = {
  content: string | null;
  messageType: string | null;
  senderName: string | null;
  /** `external_echo`: el dueño lo escribió desde el teléfono (#175), y llega sin remitente. */
  contentAttributes?: { external_echo?: unknown } | null;
  isPrivate: boolean | null;
  isDeleted: boolean | null;
  createdAt: string | null;
};

export type ConversationForAi = {
  id: string;
  displayId: number | null;
  status: string | null;
  labels: string[] | null;
  aiSummary: string | null;
  chatContactId: string | null;
  transcript: string;
  messageCount: number;
};

// El asistente lee en español, como sus prompts (#194): el eco, «desde el móvil».
const senderOf = (row: MessageRow): string | null =>
  row.contentAttributes?.external_echo === true ? 'desde el móvil' : row.senderName;

const voiceOf = (row: MessageRow): string => {
  const sender = senderOf(row);

  if (row.isPrivate === true) return 'Nota interna (el cliente no la vio)';
  if (row.messageType === 'INCOMING') return `Cliente${sender ? ` (${sender})` : ''}`;
  if (row.messageType === 'OUTGOING') return `Agente${sender ? ` (${sender})` : ''}`;

  return 'Sistema';
};

export const loadConversationForAi = async (
  client: CoreApiClient,
  conversationId: string,
): Promise<ConversationForAi | null> => {
  const result = await client.query({
    chatConversation: {
      __args: { filter: { id: { eq: conversationId } } },
      id: true,
      displayId: true,
      status: true,
      labels: true,
      aiSummary: true,
      chatContactId: true,
    },
  });

  const conversation = result.chatConversation as unknown as {
    id: string;
    displayId: number | null;
    status: string | null;
    labels: string[] | null;
    aiSummary: string | null;
    chatContactId: string | null;
  } | null;

  if (!conversation?.id) return null;

  const messages = await client.query({
    chatMessages: {
      __args: {
        filter: { chatConversationId: { eq: conversationId } },
        orderBy: [{ createdAt: 'AscNullsLast' }],
        first: MAX_MESSAGES,
      },
      edges: {
        node: {
          content: true,
          messageType: true,
          senderName: true,
          contentAttributes: true,
          isPrivate: true,
          isDeleted: true,
          createdAt: true,
        },
      },
    },
  });

  // El tipo de `edges` se declara en vez de dejarlo inferir, y no es manía: el
  // cliente generado solo existe DESPUÉS de aplicar la app, así que la primera vez
  // que se despliega en un workspace virgen —CI, siempre— `tsc` corre contra el
  // paquete genérico de npm y estos parámetros quedan implícitamente `any`.
  // Declararlos rompe ese círculo. Ver ESQUEMA §9.
  const edges = (messages.chatMessages?.edges ?? []) as { node: MessageRow }[];

  const rows = edges.map((edge) => edge.node);

  const lines = rows
    // Un mensaje borrado se borró por algo. Los `ACTIVITY` son ruido del
    // sistema («Daniel resolvió la conversación») y solo gastan contexto.
    .filter(
      (row) =>
        row.isDeleted !== true &&
        row.messageType !== 'ACTIVITY' &&
        typeof row.content === 'string' &&
        row.content.trim().length > 0,
    )
    .map((row) => `${voiceOf(row)}: ${(row.content ?? '').trim()}`);

  return {
    ...conversation,
    transcript: lines.join('\n'),
    messageCount: lines.length,
  };
};
