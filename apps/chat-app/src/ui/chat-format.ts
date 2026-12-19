import { t } from 'twenty-sdk/front-component';

import { normalizeChannelType } from 'src/shared/channel';
import { mirrorStatusOf } from 'src/shared/conversation-status';

import type { Conversation, Message } from './chat-types';
import type { Quote } from './composer-drafts';

// Traducciones de lo que Chatwoot guarda a lo que una persona lee.

const CHANNEL_LABELS: Record<string, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  facebookpage: 'Facebook',
  facebook: 'Facebook',
  email: 'Email',
  telegram: 'Telegram',
  tiktok: 'TikTok',
  line: 'LINE',
  sms: 'SMS',
  twiliosms: 'SMS',
  webwidget: 'Web',
  web_widget: 'Web',
  api: 'API',
  other: 'Other',
};

/**
 * El canal con el que hay que trabajar.
 *
 * El normalizado de la bandeja enlazada si la hay —es el único sitio donde
 * `medium` se ha leído, y por tanto el único que sabe si un `Channel::TwilioSms`
 * es WhatsApp—; si no, el crudo de la conversación pasado por el **mismo**
 * normalizador que usa el espejo, para que aquí y allí no puedan divergir. El
 * espejo guarda el crudo a propósito: es lo que Chatwoot dijo (#31).
 */
/**
 * El nombre con que se ve una conversación: el del contacto, o el título.
 * Chatwoot manda cadena vacía cuando el contacto no tiene nombre, y una cadena
 * vacía pasa un `??`. Null si no hay ninguno: quien llama pone su «Sin nombre».
 */
/**
 * Chatwoot names a contact that has none at random: «old-water-287», an
 * adjective, a noun and a number (Haikunator). That is no name, and it read as
 * somebody's (#243).
 */
export const isRandomContactName = (name: string): boolean => /^[a-z]+-[a-z]+-\d{1,4}$/.test(name.trim());

export const conversationName = (conversation: { contactName?: string | null; title?: string | null }): string | null => {
  const named = [conversation.contactName, conversation.title].filter(
    (parte): parte is string => typeof parte === 'string' && parte.trim() !== '',
  );

  return named.find((parte) => !isRandomContactName(parte)) ?? (named.length > 0 ? t('Unnamed contact') : null);
};

export const channelOf = (
  conversation: Pick<Conversation, 'channel' | 'chatInbox'>,
): string | null =>
  conversation.chatInbox?.channelType ??
  (conversation.channel ? normalizeChannelType(conversation.channel) : null);

/**
 * El id de Chatwoot del agente asignado, para que el selector muestre su valor.
 *
 * El espejo guarda el **nombre** del asignado, no su id —es lo que la fila de
 * la bandeja pinta—, así que se resuelve contra el catálogo de agentes por
 * nombre. Devuelve `null` si no hay asignado o si el nombre no está en el
 * catálogo (un agente dado de baja de la cuenta): en ese caso el selector
 * enseña el nombre en la opción vacía en vez de fingir que no hay nadie (#16).
 */
export const assigneeIdOf = (
  conversation: Pick<Conversation, 'assigneeName'>,
  agents: { id: number; name: string }[],
): number | null => {
  const name = conversation.assigneeName?.trim();

  if (!name) return null;

  return agents.find((agent) => agent.name.trim() === name)?.id ?? null;
};

/**
 * Chatwoot corta a distintas longitudes según el canal; pasarse es un 400.
 * Por canal **normalizado**, no por nombre de clase de Ruby: tecleado por clase,
 * `Channel::TwilioSms` era siempre 320 aunque la bandeja fuera de WhatsApp, y
 * el botón de enviar se apagaba a los 320 caracteres en un canal que admite
 * 4096 (#31).
 */
const MAX_LENGTH_BY_CHANNEL: Record<string, number> = {
  FACEBOOK: 2000,
  INSTAGRAM: 1000,
  TIKTOK: 6000,
  SMS: 320,
  WHATSAPP: 4096,
  TELEGRAM: 4096,
  LINE: 2000,
  EMAIL: 25000,
};

const DEFAULT_MAX_LENGTH = 10000;

export const maxMessageLength = (channel: string | null): number =>
  MAX_LENGTH_BY_CHANNEL[channel ?? ''] ?? DEFAULT_MAX_LENGTH;

/** `Channel::TwilioSms` → `SMS`; también `WHATSAPP` → `WhatsApp`. */
export const channelLabel = (channel: string | null): string => {
  if (!channel) return t('No channel');

  const key = channel.replace(/^Channel::/, '').toLowerCase();

  return CHANNEL_LABELS[key] ?? channel.replace(/^Channel::/, '');
};

/**
 * Por el valor del espejo, que es el del SELECT (#72). Funciones y no mapas: un
 * mapa se evalúa al importar el módulo, y entonces el idioma que tuviera el
 * agente en ese instante se queda congelado para toda la sesión.
 */
export const statusLabel = (status: string | null): string =>
  ({
    OPEN: t('Open'),
    PENDING: t('Pending'),
    SNOOZED: t('Snoozed'),
    RESOLVED: t('Resolved'),
  })[status ?? ''] ?? status ?? '';

export const priorityLabel = (priority: string | null): string =>
  ({
    URGENT: t('Urgent'),
    HIGH: t('High'),
    MEDIUM: t('Medium'),
    LOW: t('Low'),
  })[priority ?? ''] ?? priority ?? '';

/** Colores de `Status` y `Tag` de twenty-ui, que solo acepta su propio vocabulario. */
export const PRIORITY_COLORS: Record<string, string> = {
  URGENT: 'red',
  HIGH: 'orange',
  MEDIUM: 'yellow',
  LOW: 'gray',
};

export const STATUS_COLORS: Record<string, string> = {
  OPEN: 'green',
  PENDING: 'yellow',
  SNOOZED: 'purple',
  RESOLVED: 'gray',
};

const toDate = (iso: string | null): Date | null => {
  if (!iso) return null;
  const date = new Date(iso);

  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Hora si es de hoy, día y mes si no. Un agente mira esta columna cientos de
 * veces al día: la fecha completa en todas las filas es ruido.
 */
export const shortTime = (iso: string | null): string => {
  const date = toDate(iso);

  if (!date) return '';

  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  return sameDay
    ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
};

export const clockTime = (iso: string | null): string => {
  const date = toDate(iso);

  return date
    ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : '';
};

/** Cabecera de separador entre días dentro del hilo. */
export const dayHeading = (iso: string | null): string => {
  const date = toDate(iso);

  if (!date) return '';

  const today = new Date();
  const yesterday = new Date(today);

  yesterday.setDate(today.getDate() - 1);

  const sameDayAs = (other: Date) =>
    date.getDate() === other.getDate() &&
    date.getMonth() === other.getMonth() &&
    date.getFullYear() === other.getFullYear();

  if (sameDayAs(today)) return t('Today');
  if (sameDayAs(yesterday)) return t('Yesterday');

  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
};

export const dayKey = (iso: string | null): string =>
  toDate(iso)?.toDateString() ?? '';

/**
 * Cuánto lleva: «2 h», «15 min». Una **duración**, no un momento.
 *
 * Separada de `sinceLabel` porque se combinan distinto. «espera hace 2 h»
 * traducido palabra por palabra daba «waiting 2 h ago», que no es inglés: una
 * espera dura, no ocurrió.
 */
export const durationLabel = (iso: string | null): string => {
  const date = toDate(iso);

  if (!date) return '';

  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);

  if (minutes < 1) return t('less than a minute');
  if (minutes < 60) return t('{minutes} min', { minutes });

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return t('{hours} h', { hours });

  return t('{days} d', { days: Math.floor(hours / 24) });
};

/** «hace 2 h»: un momento del pasado, para decir cuándo pasó algo. */
export const sinceLabel = (iso: string | null): string => {
  const date = toDate(iso);

  if (!date) return '';

  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);

  if (minutes < 1) return t('just now');
  if (minutes < 60) return t('{minutes} min ago', { minutes });

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return t('{hours} h ago', { hours });

  return t('{days} d ago', { days: Math.floor(hours / 24) });
};

export const humanFileSize = (bytes: number | null): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`;

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * Texto de vista previa de una conversación en la lista.
 *
 * Un mensaje que solo lleva adjunto no tiene contenido, y dejar la fila vacía
 * hace pensar que falló la carga. Chatwoot resuelve lo mismo con un texto
 * entre corchetes.
 */
export const previewText = (message: Message | undefined): string => {
  if (!message) return t('No messages');
  if (message.isDeleted) return t('Deleted message');

  const content = message.content?.trim();

  if (content) return content;

  return message.contentType === 'INCOMING_EMAIL' ? t('Email') : t('Attachment');
};

/**
 * El SLA, solo cuando dice algo.
 *
 * `ON_TIME` no se pinta: en una bandeja sana sería el estado de todas las filas,
 * y una marca que llevan todas no distingue ninguna. Se enseña cuando está en
 * riesgo, que es cuando cambia a qué conversación abrir primero.
 */
// Getter y no constante, por lo mismo que `macroHeader`: se resuelve al pintar.
export const slaLabel = (estado: string | null | undefined): string | null => {
  if (estado === 'DUE_SOON') return t('SLA about to breach');
  if (estado === 'BREACHED') return t('SLA breached');

  return null;
};

export const SLA_COLORS: Record<string, string> = {
  DUE_SOON: 'orange',
  BREACHED: 'red',
};

/**
 * Si la etiqueta de SLA merece pintarse. Nunca en una resuelta: ya no espera a
 * nadie, y su semáforo puede tardar en apagarse —el espejo lo hace al llegar el
 * webhook y el barrido cada cinco minutos— mientras la fila ya se ve resuelta
 * por la actualización optimista (#132).
 */
export const slaAtRisk = (state: string | null, status?: string | null): boolean =>
  mirrorStatusOf(status) !== 'RESOLVED' && (state === 'DUE_SOON' || state === 'BREACHED');

/**
 * A partir de cuánto la espera deja de ser normal y pasa a ser información.
 *
 * Debajo de esto casi toda conversación viva está «esperando» algo, así que
 * pintarlo en todas las filas es ruido de fondo — el mismo motivo por el que
 * `ON_TIME` no se pinta.
 *
 * La hora es un CRITERIO, no una medida: no hay datos de uso todavía. Lo que
 * está medido es que sin umbral la columna se llena y deja de distinguir; dónde
 * cae exactamente el corte habrá que ajustarlo cuando alguien atienda de verdad,
 * igual que ADR-0001 deja pendiente revisar el coste del clic al composer.
 */
const WAITING_NOTABLE_MS = 60 * 60 * 1000;

export const waitingIsNotable = (iso: string | null): boolean => {
  const date = toDate(iso);

  return date !== null && Date.now() - date.getTime() >= WAITING_NOTABLE_MS;
};

/**
 * «Telegram» y no «Telegram · Telegram».
 *
 * El canal y el nombre de la bandeja coinciden a menudo, porque a una bandeja se
 * le suele poner el nombre de su canal. Repetirlo gasta la línea sin decir nada
 * nuevo. Y la bandeja solo aparece cuando hay más de una: con una sola, su
 * nombre es una constante, y una columna con un único valor no ayuda a elegir.
 * Es la misma regla que aplica Chatwoot con `hasMultipleInboxes`.
 */
export const contextLabel = (
  channel: string | null,
  inboxName: string | null,
  showInbox: boolean,
): string => {
  const canal = channelLabel(channel);

  if (!showInbox || !inboxName) return canal;
  if (inboxName.toLowerCase() === canal.toLowerCase()) return canal;

  return `${canal} · ${inboxName}`;
};

/**
 * Los remitentes que no son una persona.
 *
 * Chatwoot manda el tipo **en minúsculas y con guion bajo**
 * (`AgentBot#push_event_data` → `agent_bot`), no el nombre de la clase de Ruby
 * que guarda su columna `sender_type`. Comparar contra `'AgentBot'` compila
 * igual de bien y no casa nunca.
 */
const BOT_SENDER_TYPES = ['agent_bot', 'captain_assistant'];

export const isBot = (message: Message): boolean =>
  message.senderType !== null && BOT_SENDER_TYPES.includes(message.senderType);

/** Lo que cabe de un mensaje citado antes de que la cita tape a la respuesta. */
const QUOTE_MAX = 120;

export const quoteText = (message: Message): string => {
  // Los saltos de línea se aplanan: una cita es una referencia de un vistazo, y
  // un original de diez líneas cortado a 120 caracteres seguiría ocupando diez.
  const text = previewText(message).replace(/\s+/g, ' ').trim();

  return text.length > QUOTE_MAX ? `${text.slice(0, QUOTE_MAX)}…` : text;
};

/**
 * Quién escribió el mensaje citado, o cadena vacía si no lo escribió nadie.
 *
 * Sin nombre se cae a «Cliente»/«Agente», que es lo que se puede afirmar: el
 * espejo se queda sin `senderName` en los entrantes que llegan por webhook,
 * porque `Contact#webhook_data` tampoco incluye la clave.
 *
 * Un mensaje de actividad —«Conversation was reopened by…»— no tiene autor, y
 * ahí la caída por defecto **miente**: `isOutgoing` no reconoce `ACTIVITY`, así
 * que lo firmaría como «Cliente». Se comprobó citando uno de verdad. Chatwoot no
 * deja responder a una actividad desde su interfaz, pero
 * `InReplyToMessageBuilder` busca por id sin mirar el tipo, así que por API
 * puede llegar.
 */
export const quoteAuthor = (message: Message): string => {
  if (isActivity(message)) return '';

  return senderLabel(message) || (isOutgoing(message) ? t('Agent') : t('Customer'));
};

/**
 * Si se puede citar al responder (#293): un mensaje de verdad, ya en Chatwoot
 * —con su id, que es lo que viaja en `in_reply_to`—, que no sea una línea de
 * actividad ni uno borrado.
 */
export const canQuote = (message: Message): boolean =>
  !isActivity(message) &&
  typeof message.chatwootMessageId === 'number' &&
  message.isDeleted !== true &&
  message.localState === undefined;

/** Lo que el composer guarda de un mensaje citado. */
export const quoteOf = (message: Message): Quote => ({
  chatwootMessageId: message.chatwootMessageId as number,
  author: quoteAuthor(message),
  text: quoteText(message),
  isPrivate: message.isPrivate === true,
});

/**
 * Si la cita se queda en la bandeja. Twilio no lee `in_reply_to` al enviar
 * (`send_on_twilio_service.rb`), así que en SMS y en WhatsApp por Twilio al
 * cliente le llega solo el texto. Telegram y WhatsApp Cloud sí se la enseñan.
 */
export const quoteIsInboxOnly = (conversation: Pick<Conversation, 'channel'>): boolean =>
  conversation.channel === 'Channel::TwilioSms';

/** Escrito por el dueño desde el teléfono, fuera de Chatwoot: el eco de coexistence (#175). */
export const isExternalEcho = (message: Pick<Message, 'contentAttributes'>): boolean =>
  (message.contentAttributes as { external_echo?: unknown } | null | undefined)?.external_echo === true;

/**
 * Quién lo escribió, como se enseña: su nombre, o «desde el móvil» para un eco,
 * que llega sin remitente. Se decía en el dato —el espejo lo escribía como
 * nombre, en español— y ahora se dice aquí, en el idioma de quien mira (#194).
 */
export const senderLabel = (message: Pick<Message, 'senderName' | 'contentAttributes'>): string =>
  isExternalEcho(message) ? t('from the phone') : (message.senderName?.trim() ?? '');

export const isOutgoing = (message: Message): boolean =>
  message.messageType
    ? message.messageType === 'OUTGOING' || message.messageType === 'TEMPLATE'
    : message.author === 'agent';

export const isActivity = (message: Message): boolean =>
  message.messageType === 'ACTIVITY';

// LOS MARCADORES DE LA VISTA PREVIA, EN EL IDIOMA DE QUIEN MIRA (#194)
//
// Un mensaje sin texto se guarda en la vista previa con una palabra —«No
// content», «Voice note»—, y es un dato: en español hasta el 2026-09-12 («Sin
// contenido», «Nota de voz»), en inglés desde entonces, y cada fila conserva la
// que le tocó. Aquí se dice: una vista previa que es exactamente uno de esos
// marcadores, en cualquiera de los dos idiomas, sale en el de quien mira. Un
// cliente que escriba solo «Video» se lee igual, que es lo que quiso decir.
const PLACEHOLDERS: [words: string[], say: () => string][] = [
  [['No content', 'Sin contenido'], () => t('No content')],
  [['Deleted message', 'Mensaje borrado'], () => t('Deleted message')],
  [['Attachment', 'Adjunto'], () => t('Attachment')],
  [['Email', 'Correo'], () => t('Email')],
  [['Image', 'Imagen'], () => t('Image')],
  [['Voice note', 'Nota de voz'], () => t('Voice note')],
  [['Video', 'Vídeo'], () => t('Video')],
  [['File', 'Archivo'], () => t('File')],
  [['Location', 'Ubicación'], () => t('Location')],
  [['Shared contact', 'Contacto compartido'], () => t('Shared contact')],
  [['Story mention', 'Mención en una historia'], () => t('Story mention')],
  [['Instagram reel', 'Reel de Instagram'], () => t('Instagram reel')],
  [['Shared content', 'Contenido compartido'], () => t('Shared content')],
];

export const sayPreview = (text: string): string => {
  const trimmed = text.trim();

  return PLACEHOLDERS.find(([words]) => words.includes(trimmed))?.[1]() ?? text;
};
