import { t } from 'twenty-sdk/front-component';

import { WHATSAPP_WINDOW_MS } from 'src/shared/channel';

import { channelOf, sinceLabel } from './chat-format';
import type { Conversation, Message } from './chat-types';

// La ventana de respuesta de la conversación abierta, tal como la ve el agente.
//
// `canReply` es lo que dijo Chatwoot en el último evento, y ningún evento avisa
// cuando la ventana caduca: una conversación de WhatsApp puede seguir «abierta»
// en el espejo horas después de cerrarse —hasta el barrido de quince minutos, o
// para siempre si queda fuera de sus ~100—. El hilo cargado sí sabe cuándo
// escribió el cliente por última vez, así que en WhatsApp se cierra también
// desde ahí, con la misma regla que Chatwoot: última entrante + 24 h
// (`conversations/message_window_service.rb`).
//
// SOLO PUEDE CERRAR, NUNCA REABRIR
// Si el hilo dice «escribió hace una hora» y Chatwoot dice que no, manda
// Chatwoot: puede saber algo que el hilo cargado no. Y en cualquier caso el
// servidor vuelve a preguntar antes de enviar (`sendMessage`).

export type ReplyWindow = {
  closed: boolean;
  /**
   * Por qué está cerrada: `gone`, la conversación ya no existe en Chatwoot;
   * `flag`, porque lo dijo Chatwoot; `expired`, pasaron 24 h desde la última
   * entrante; `never`, el cliente no escribió nunca en esta conversación. `null`
   * si está abierta.
   */
  reason: 'gone' | 'flag' | 'expired' | 'never' | null;
  /** Cuándo cierra o cerró —última entrante + 24 h—, si el hilo cargado lo sabe. */
  closesAt: number | null;
  /** WhatsApp: con la ventana cerrada, lo que queda son las plantillas. */
  templatesAvailable: boolean;
};

/** La entrante más reciente, por fecha y no por posición. Las borradas cuentan, como en Chatwoot. */
const latestIncoming = (messages: Message[]): number | null => {
  let latest: number | null = null;

  for (const message of messages) {
    if (message.messageType !== 'INCOMING' || !message.sentAt) continue;

    const at = Date.parse(message.sentAt);

    if (!Number.isNaN(at) && (latest === null || at > latest)) latest = at;
  }

  return latest;
};

export const replyWindowOf = (
  conversation: Pick<Conversation, 'canReply' | 'isLive' | 'channel' | 'chatInbox'>,
  /** El hilo de ESTA conversación, o `null` mientras no ha cargado. */
  messages: Message[] | null,
  /** Si quedan mensajes más antiguos sin cargar. */
  hasOlder: boolean,
  now: number,
): ReplyWindow => {
  const whatsapp = channelOf(conversation) === 'WHATSAPP';
  const lastIncoming = whatsapp && messages ? latestIncoming(messages) : null;
  const closesAt = lastIncoming === null ? null : lastIncoming + WHATSAPP_WINDOW_MS;
  const known = { closesAt, templatesAvailable: whatsapp };

  // Antes que nada: una conversación que Chatwoot ya no tiene no se abre con
  // ninguna ventana ni con ninguna plantilla —las dos darían 404—. Sin
  // plantillas que ofrecer, el composer queda en solo lectura (#33).
  if (conversation.isLive === false) {
    return { ...known, closed: true, reason: 'gone', templatesAvailable: false };
  }

  if (conversation.canReply === false) return { ...known, closed: true, reason: 'flag' };

  if (whatsapp && messages) {
    if (closesAt !== null && closesAt <= now) return { ...known, closed: true, reason: 'expired' };

    // Con el hilo entero a la vista y ni una entrante, la ventana no se abrió
    // nunca: es lo que Chatwoot contesta a una conversación que empezó un aviso.
    if (lastIncoming === null && !hasOlder) return { ...known, closed: true, reason: 'never' };
  }

  return { ...known, closed: false, reason: null };
};

/**
 * El aviso del composer con la ventana cerrada.
 *
 * Dice qué hacer y no solo qué pasa: en WhatsApp, el botón de las plantillas,
 * junto a «Enviar»; si la bandeja no tiene ninguna, quién puede traerlas —las
 * de Twilio, Chatwoot no las vuelve a bajar solo—; en el resto de canales, que
 * toca esperar.
 */
export const windowNotice = (window: ReplyWindow, templateCount: number, now: number): string => {
  if (window.reason === 'gone') {
    return t('This conversation is no longer in Chatwoot: it can be read, but nothing can be written in it, not even an internal note.');
  }

  if (!window.templatesAvailable) {
    return t('This channel’s reply window is closed: you have to wait for the customer to write. Meanwhile you can leave internal notes.');
  }

  const when =
    window.reason === 'never'
      ? t('The customer has not written in this conversation yet, so the 24 h window is not open')
      : window.closesAt !== null && window.closesAt <= now
        ? t('The 24 h window closed {since}', {
            since: sinceLabel(new Date(window.closesAt).toISOString()),
          })
        : t('The 24 h window is closed');

  return templateCount > 0
    ? t('{when}: you can only write with an approved template. Pick one with the button next to Send; when the customer replies, it opens again.', { when })
    : t('{when}, and this inbox has no approved templates in the CRM. If one was approved recently, an administrator can fetch it with «Sync templates», in the chat settings.', { when });
};
