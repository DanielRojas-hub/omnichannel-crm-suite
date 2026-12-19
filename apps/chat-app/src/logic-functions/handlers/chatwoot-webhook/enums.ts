// Chatwoot manda estos valores en minúsculas (`incoming`, `whatsapp`, `image`) y
// Twenty exige que el `value` de una opción SELECT sea UPPER_CASE snake_case.
// La conversión es trivial; lo que no es trivial es que **el valor venga de
// fuera**: lo escribe Chatwoot, y una versión nueva puede añadir un `file_type`
// que aquí no exista. Un valor no reconocido tiene que quedar en null, no
// reventar el espejo ni colarse hasta el `apply`.
//
// POR QUÉ LOS TIPOS YA NO SALEN DEL CLIENTE GENERADO
// Salían de `CoreSchema`, y la idea era buena: si alguien cambiaba una opción en
// el objeto y olvidaba cambiarla aquí, no compilaba. El problema es que ataba la
// **compilación** al esquema desplegado, y eso cierra un círculo: `twenty apply`
// hace typecheck antes de sincronizar, así que para construir la app hacía falta
// un esquema que solo existe después de aplicarla. Un checkout limpio contra un
// workspace virgen —que es exactamente lo que es CI— no se podía desplegar
// nunca.
//
// La garantía no se pierde, cambia de sitio y se hace más fuerte:
// `scripts/validate-definitions.mjs` compara estas listas contra las opciones
// SELECT de los objetos **en las dos direcciones**, sin servidor y antes de
// construir nada.

/** El origen de la verdad de cada lista, y de su tipo. */
const FILE_TYPE_VALUES = [
  'IMAGE',
  'AUDIO',
  'VIDEO',
  'FILE',
  'LOCATION',
  'CONTACT',
  'STORY_MENTION',
  'FALLBACK',
] as const;

const PRIORITY_VALUES = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'] as const;

const MESSAGE_TYPE_VALUES = [
  'INCOMING',
  'OUTGOING',
  'ACTIVITY',
  'TEMPLATE',
] as const;

const CONTENT_TYPE_VALUES = [
  'TEXT',
  'INCOMING_EMAIL',
  'INPUT_CSAT',
  'CARDS',
  'FORM',
  'INPUT_SELECT',
  'ARTICLE',
  'STICKER',
  'INTEGRATIONS',
  'VOICE_CALL',
  'INPUT_TEXT',
  'INPUT_TEXTAREA',
  'INPUT_EMAIL',
] as const;

// Ojo con lo que significa cada uno, porque el nombre engaña: `SENT` es el
// **default** de todo mensaje al crearse en Chatwoot, no una confirmación de
// entrega. Solo `DELIVERED` y `READ` los pone un proveedor que confirmó algo.
const DELIVERY_STATUS_VALUES = ['SENT', 'DELIVERED', 'READ', 'FAILED'] as const;

const CHANNEL_TYPE_VALUES = [
  'WHATSAPP',
  'INSTAGRAM',
  'FACEBOOK',
  'EMAIL',
  'TELEGRAM',
  'TIKTOK',
  'LINE',
  'SMS',
  'WEB_WIDGET',
  'API',
  'OTHER',
] as const;

/**
 * Lo que lee el validador. La clave es `<objeto>.<campo>`, que es donde vive la
 * opción SELECT con la que hay que cuadrar.
 */
export const ENUM_VALUES = {
  'chatAttachment.fileType': FILE_TYPE_VALUES,
  'chatConversation.priority': PRIORITY_VALUES,
  'chatMessage.messageType': MESSAGE_TYPE_VALUES,
  'chatMessage.contentType': CONTENT_TYPE_VALUES,
  'chatMessage.deliveryStatus': DELIVERY_STATUS_VALUES,
  'chatInbox.channelType': CHANNEL_TYPE_VALUES,
} as const;

type FileType = (typeof FILE_TYPE_VALUES)[number];
type ChannelType = (typeof CHANNEL_TYPE_VALUES)[number];
type Priority = (typeof PRIORITY_VALUES)[number];
type MessageType = (typeof MESSAGE_TYPE_VALUES)[number];
type ContentType = (typeof CONTENT_TYPE_VALUES)[number];
type DeliveryStatus = (typeof DELIVERY_STATUS_VALUES)[number];

const asSet = <T extends string>(values: readonly T[]): ReadonlySet<string> =>
  new Set(values);

const FILE_TYPES = asSet(FILE_TYPE_VALUES);
const PRIORITIES = asSet(PRIORITY_VALUES);
const MESSAGE_TYPES = asSet(MESSAGE_TYPE_VALUES);
const CONTENT_TYPES = asSet(CONTENT_TYPE_VALUES);
const DELIVERY_STATUSES = asSet(DELIVERY_STATUS_VALUES);
const CHANNEL_TYPES = asSet(CHANNEL_TYPE_VALUES);

const narrow = <T extends string>(
  raw: string | null | undefined,
  allowed: ReadonlySet<string>,
): T | null => {
  const value = raw?.trim().toUpperCase();

  return value && allowed.has(value) ? (value as T) : null;
};

export const toFileType = (raw: string | undefined): FileType | null =>
  narrow<FileType>(raw, FILE_TYPES);

export const toPriority = (raw: string | null | undefined): Priority | null =>
  narrow<Priority>(raw, PRIORITIES);

export const toMessageType = (raw: string | undefined): MessageType | null =>
  narrow<MessageType>(raw, MESSAGE_TYPES);

export const toContentType = (raw: string | undefined): ContentType | null =>
  narrow<ContentType>(raw, CONTENT_TYPES);

export const toDeliveryStatus = (
  raw: string | null | undefined,
): DeliveryStatus | null => narrow<DeliveryStatus>(raw, DELIVERY_STATUSES);

export const isChannelType = (raw: string): raw is ChannelType =>
  CHANNEL_TYPES.has(raw);

export type {
  ChannelType,
  ContentType,
  DeliveryStatus,
  FileType,
  MessageType,
  Priority,
};
