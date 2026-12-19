import { type CoreApiClient } from 'twenty-client-sdk/core';

/**
 * Apunta en el espejo que la ventana de respuesta está cerrada, cuando lo
 * descubre un envío y no un webhook.
 *
 * Chatwoot calcula `can_reply` al leer —última entrante + 24 h— y no avisa
 * cuando caduca, así que el espejo puede seguir en `true` horas después: hasta
 * el barrido de quince minutos, o para siempre si la conversación queda fuera
 * de sus ~100. `sendMessage` pregunta a Chatwoot antes de enviar, y si dice que
 * no, esto lo deja escrito para que la bandeja pase a plantillas en el
 * siguiente latido.
 *
 * Escritura puntual, como la de `chat-mark-read`, porque no hay webhook que la
 * traiga; el otro sitio que escribe `canReply` es el espejo de conversaciones.
 * Solo si hacía falta: una escritura sin cambio deja una entrada vacía en el
 * timeline del registro. Devuelve si escribió.
 */
export const recordWindowClosed = async (
  client: CoreApiClient,
  displayId: number,
): Promise<boolean> => {
  const existing = await client.query({
    chatConversations: {
      __args: { filter: { chatwootConversationId: { eq: displayId } }, first: 1 },
      // El tipo se declara abajo en vez de dejarlo inferir: el cliente generado
      // solo existe después de aplicar la app. Ver `chat-mark-read`.
      edges: { node: { id: true, canReply: true } },
    },
  });

  const row = ((existing.chatConversations?.edges ?? []) as {
    node?: { id?: string; canReply?: boolean | null };
  }[])[0]?.node;

  if (!row?.id || row.canReply === false) return false;

  await client.mutation({
    updateChatConversation: {
      __args: { id: row.id, data: { canReply: false } },
      id: true,
    },
  });

  return true;
};
