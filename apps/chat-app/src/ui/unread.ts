import { t } from 'twenty-sdk/front-component';

import type { Conversation, Message } from './chat-types';

// «N mensajes sin leer» en el hilo (#13), con la regla de Chatwoot: el
// separador va encima del primer mensaje posterior a la última lectura del
// agente (`getUnreadMessages` en `helper/conversationHelper.js`), y solo si el
// contador dice que hay algo sin leer (`MessagesView.vue`).

/** Lo que la bandeja fija al abrir una conversación, antes de marcarla leída. */
export type UnreadMark = {
  /** La última lectura. Sin ella, todo lo cargado cuenta como nuevo, como en Chatwoot. */
  since: string | null;
  count: number;
};

export const unreadMarkOf = (
  conversation: Pick<Conversation, 'unreadCount' | 'agentLastSeenAt'>,
): UnreadMark | null => {
  const count = conversation.unreadCount ?? 0;

  return count > 0 ? { since: conversation.agentLastSeenAt ?? null, count } : null;
};

/**
 * El primer mensaje sin leer del hilo, en orden cronológico.
 *
 * Las burbujas que el agente acaba de mandar no cuentan: son suyas y todavía no
 * tienen la hora de Chatwoot. Si lo sin leer empieza antes de la ventana cargada,
 * el separador cae sobre el primero cargado, que es lo que hace Chatwoot.
 */
export const firstUnreadId = (messages: Message[], mark: UnreadMark | null): string | null => {
  if (!mark) return null;

  const since = mark.since === null ? Number.NEGATIVE_INFINITY : Date.parse(mark.since);

  if (Number.isNaN(since)) return null;

  const first = messages.find((message) => {
    if (message.localState !== undefined || !message.sentAt) return false;

    return Date.parse(message.sentAt) > since;
  });

  return first?.id ?? null;
};

/** Chatwoot cuenta como mucho diez, y a partir de diez dice «9+». */
export const unreadLabel = (count: number): string => {
  if (count > 9) return t('9+ unread messages');

  return count === 1 ? t('1 unread message') : t('{count} unread messages', { count });
};
