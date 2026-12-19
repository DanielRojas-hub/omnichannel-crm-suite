import type { ChannelType } from 'src/logic-functions/handlers/chatwoot-webhook/enums';

// Vive en `shared/` y no bajo los handlers del webhook porque lo usan los dos
// lados: el espejo y la reconciliación en el servidor, y la bandeja en el
// navegador (#31). Solo cadenas puras; el import del tipo se borra al compilar.
// Lo que se añada aquí acaba en el bundle del front, así que nada de `node:*`,
// del SDK de logic functions ni del cliente tipado.

// Chatwoot nombra los canales con el nombre de la clase de Ruby
// (`Channel::Whatsapp`, `Channel::FacebookPage`…). Eso viaja tal cual en el
// webhook y hasta ahora se guardaba así en el espejo, lo que obligaba a que
// cada sitio que quisiera pintar un icono volviera a interpretarlo.
const BY_CLASS_NAME: Record<string, ChannelType> = {
  whatsapp: 'WHATSAPP',
  instagram: 'INSTAGRAM',
  facebookpage: 'FACEBOOK',
  facebook: 'FACEBOOK',
  email: 'EMAIL',
  telegram: 'TELEGRAM',
  tiktok: 'TIKTOK',
  line: 'LINE',
  sms: 'SMS',
  // Twilio sirve SMS y WhatsApp con la misma clase, y lo que los distingue
  // (`medium`) no viaja en el webhook. Se asume SMS, que es el caso mayoritario;
  // si hiciera falta afinar, la reconciliación lo corrige leyendo el inbox.
  twiliosms: 'SMS',
  webwidget: 'WEB_WIDGET',
  api: 'API',
  voice: 'OTHER',
};

/**
 * `Channel::TwilioSms` → `SMS`. Devuelve `OTHER` ante lo desconocido, nunca
 * vacío: el canal es lo que decide el icono de cada fila de la bandeja, y una
 * fila sin icono se lee como un error de carga.
 */
export const normalizeChannelType = (
  raw: string | undefined | null,
): ChannelType => {
  if (!raw) return 'OTHER';

  const key = raw.replace(/^Channel::/, '').toLowerCase();

  return BY_CLASS_NAME[key] ?? 'OTHER';
};

/**
 * Lo que `GET /inboxes` trae para decir **quién** es un canal
 * (`app/views/api/v1/models/_inbox.json.jbuilder`).
 *
 * Solo lo que se lee, a propósito: para un administrador esa misma respuesta
 * trae el `auth_token` de Twilio, las contraseñas IMAP/SMTP y el `hmac_token`.
 * Lo que no está tipado aquí no se copia al espejo por descuido.
 */
export type InboxRow = {
  channel_type?: string;
  provider?: string;
  medium?: string;
  phone_number?: string;
  bot_name?: string;
  email?: string;
  website_url?: string;
  page_id?: string;
  instagram_id?: string;
  inbox_identifier?: string;
};

export type ChannelProvider =
  | 'TWILIO'
  | 'WHATSAPP_CLOUD'
  | 'DIALOG_360'
  | 'TELEGRAM'
  | 'FACEBOOK'
  | 'INSTAGRAM'
  | 'TIKTOK'
  | 'LINE'
  | 'EMAIL'
  | 'WEB_WIDGET'
  | 'API'
  | 'OTHER';

// Los canales sin intermediario: el proveedor es el propio canal.
const DIRECT: Partial<Record<ChannelType, ChannelProvider>> = {
  TELEGRAM: 'TELEGRAM',
  FACEBOOK: 'FACEBOOK',
  INSTAGRAM: 'INSTAGRAM',
  TIKTOK: 'TIKTOK',
  LINE: 'LINE',
  EMAIL: 'EMAIL',
  WEB_WIDGET: 'WEB_WIDGET',
  API: 'API',
};

/**
 * Quién entrega los mensajes. Es lo que `channelType` no distingue: un WhatsApp
 * de Twilio y uno de Meta son los dos `WHATSAPP`.
 *
 * `Channel::Whatsapp` tiene dos proveedores en Chatwoot (`PROVIDERS = %w[default
 * whatsapp_cloud]`), y `default` es **360dialog**, no Meta: es el que había antes
 * de que existiera la API Cloud. Un `Channel::Sms` es Bandwidth y no Twilio, por
 * eso Twilio se reconoce por su clase y no por el `SMS` normalizado.
 */
export const providerFor = (row: InboxRow): ChannelProvider => {
  const key = (row.channel_type ?? '').replace(/^Channel::/, '').toLowerCase();

  if (key === 'twiliosms') return 'TWILIO';
  if (key === 'whatsapp') return row.provider === 'whatsapp_cloud' ? 'WHATSAPP_CLOUD' : 'DIALOG_360';

  return DIRECT[normalizeChannelType(row.channel_type)] ?? 'OTHER';
};

const trimmed = (value: string | undefined): string | null => {
  const text = value?.trim();

  return text ? text : null;
};

/**
 * Cómo encuentra un cliente el canal: el número, el @ del bot, el correo o el
 * dominio del widget. `null` cuando Chatwoot no expone nada (LINE, por ejemplo).
 */
export const identifierFor = (row: InboxRow): string | null => {
  // Twilio guarda el de WhatsApp como `whatsapp:+1762…`; el prefijo sobra.
  const phone = trimmed(row.phone_number?.replace(/^whatsapp:/, ''));

  if (phone) return phone;

  const bot = trimmed(row.bot_name?.replace(/^@/, ''));

  if (bot) return `@${bot}`;

  const site = trimmed(row.website_url?.replace(/^[a-z]+:\/\//i, '').replace(/\/.*$/, ''));

  return trimmed(row.email) ?? site ?? trimmed(row.page_id) ?? trimmed(row.instagram_id) ?? trimmed(row.inbox_identifier);
};

/**
 * Lo que devuelve `chat-send-message` cuando Chatwoot dice que la ventana de
 * respuesta está cerrada. La bandeja lo reconoce para pasar a plantillas sin
 * esperar al latido, y el servidor para apuntarlo en el espejo.
 */
export const WINDOW_CLOSED_CODE = 'WINDOW_CLOSED';

/**
 * La ventana de WhatsApp, por Meta y por Twilio: 24 horas desde el último
 * mensaje del cliente (`conversations/message_window_service.rb`).
 */
export const WHATSAPP_WINDOW_MS = 24 * 60 * 60 * 1000;
