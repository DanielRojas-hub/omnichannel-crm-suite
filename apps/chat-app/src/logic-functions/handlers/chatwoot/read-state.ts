import type { CoreApiClient } from 'twenty-client-sdk/core';

import { toIsoDateOrNull } from 'src/logic-functions/handlers/chatwoot-webhook/dates';

// Marcar leída o no leída, y cómo llega al espejo.
//
// POR QUÉ ESTAS OPERACIONES ESCRIBEN EL ESPEJO Y LAS DEMÁS NO
// El resto de operaciones no tocan el espejo a propósito: cambian algo en
// Chatwoot, Chatwoot manda su webhook, y el espejo se entera por el camino de
// siempre. Una sola fuente.
//
// Aquí ese camino no existe. `update_last_seen` y `unread` escriben con
// `update_columns` (`conversations_controller.rb:150-160`), que salta los
// callbacks, así que **no se dispara ningún webhook**. Sin esta escritura, el
// contador seguiría igual en la bandeja hasta que pasara `chat-reconcile` —
// quince minutos mirando un «3 sin leer» de una conversación que acabás de leer
// entera, o una que marcaste para volver sin la marca.
//
// Se escribe después de que Chatwoot conteste que sí, nunca antes: si el POST
// falla, el espejo tiene que seguir diciendo la verdad.

export type ReadState = { unreadCount: number; agentLastSeenAt: string | null };

type MirrorRow = { unreadCount?: number | null; agentLastSeenAt?: string | null };

/**
 * Tras marcar leída: contador a cero y visto ahora.
 *
 * Si ya estaba a cero, nada. Una escritura sin cambio deja una entrada en el
 * timeline del registro por cada conversación que alguien abre, que es justo lo
 * que `onlyChanged` existe para evitar en el resto del espejo.
 */
export const afterMarkRead = (row: MirrorRow, now: Date): ReadState | null =>
  row.unreadCount === 0 ? null : { unreadCount: 0, agentLastSeenAt: now.toISOString() };

/**
 * Lo que dejó Chatwoot al marcar no leída, sacado de su respuesta: la
 * conversación entera, con las fechas en segundos (`_conversation.json.jbuilder`).
 * `null` si no trae el contador, para no escribir un cero inventado.
 */
export const readStateOf = (data: unknown): ReadState | null => {
  const conversation = (data ?? {}) as { unread_count?: unknown; agent_last_seen_at?: unknown };

  if (typeof conversation.unread_count !== 'number') return null;

  const lastSeen = conversation.agent_last_seen_at;

  return {
    unreadCount: conversation.unread_count,
    // `nil.to_i` llega como 0, y `toIsoDateOrNull` lo lee como «sin fecha».
    agentLastSeenAt: toIsoDateOrNull(typeof lastSeen === 'number' ? lastSeen : null),
  };
};

const sameInstant = (a: string | null | undefined, b: string | null): boolean =>
  (a ?? null) === null || b === null ? (a ?? null) === b : Date.parse(a as string) === Date.parse(b);

/** Tras marcar no leída: lo que diga Chatwoot, si cambia algo. */
export const afterMarkUnread = (row: MirrorRow, next: ReadState): ReadState | null =>
  row.unreadCount === next.unreadCount && sameInstant(row.agentLastSeenAt, next.agentLastSeenAt)
    ? null
    : next;

export type ReadStateWrite = 'sin fila que actualizar' | 'ya estaba así' | 'actualizado';

/** Busca la fila de la conversación y le escribe lo que `decide` diga, si dice algo. */
export const writeReadState = async (
  client: CoreApiClient,
  chatwootConversationId: number,
  decide: (row: MirrorRow) => ReadState | null,
): Promise<ReadStateWrite> => {
  const existente = await client.query({
    chatConversations: {
      __args: {
        filter: { chatwootConversationId: { eq: chatwootConversationId } },
        first: 1,
      },
      // El tipo se declara en vez de dejarlo inferir: el cliente generado solo
      // existe DESPUÉS de aplicar la app, así que en un workspace virgen —CI—
      // `tsc` corre contra el paquete genérico de npm. Ver ESQUEMA §9.
      edges: { node: { id: true, unreadCount: true, agentLastSeenAt: true } },
    },
  });

  const fila = ((existente.chatConversations?.edges ?? []) as {
    node?: { id?: string } & MirrorRow;
  }[])[0]?.node;

  if (!fila?.id) return 'sin fila que actualizar';

  const data = decide(fila);

  if (data === null) return 'ya estaba así';

  await client.mutation({
    updateChatConversation: {
      __args: { id: fila.id, data },
      id: true,
    },
  });

  return 'actualizado';
};
