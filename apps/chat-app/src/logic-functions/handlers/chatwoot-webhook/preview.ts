import type { ChatwootWebhookEvent } from './types';

// La vista previa de la conversación: lo que la fila de la bandeja enseña
// debajo del nombre.
//
// POR QUÉ SE CALCULA AQUÍ Y SE GUARDA EN LA CONVERSACIÓN
// La bandeja pide treinta conversaciones por página y necesita el último mensaje
// de cada una. GraphQL no sabe traer «el primero de cada grupo», así que la
// alternativa sería una consulta más de mensajes por página y agruparlos en el
// cliente —con el riesgo de que una conversación muy hablada se coma la ventana
// y las demás se queden sin texto—. Denormalizar cuesta tres campos y deja la
// lista exactamente donde estaba: una consulta.
//
// El texto se recorta al escribirlo, no al pintarlo. Una fila enseña una línea;
// guardar cuatro kilobytes de correo para que CSS los corte sería pagar el peso
// en cada refresco de la lista, que es lo que el latido existe para evitar.
const MAX_LENGTH = 140;

/**
 * Qué decir cuando el mensaje no tiene texto.
 *
 * Chatwoot resuelve lo mismo con un texto entre corchetes en su
 * `MessagePreview.vue`. Aquí va sin corchetes porque la fila ya lo pinta en
 * gris, y porque un adjunto es contenido de verdad, no un marcador.
 */
const ATTACHMENT_LABELS: Record<string, string> = {
  image: 'Image',
  audio: 'Voice note',
  video: 'Video',
  file: 'File',
  location: 'Location',
  contact: 'Shared contact',
  story_mention: 'Story mention',
  ig_reel: 'Instagram reel',
  share: 'Shared content',
};

export type ConversationPreview = {
  text: string;
  isOutgoing: boolean;
  chatwootMessageId: number;
  /**
   * El texto no sale del mensaje: es la caída de cuando el payload no trae ni
   * texto, ni adjuntos, ni es un correo. Puede estrenar la vista previa de un
   * mensaje nuevo, pero no pisar la que ya describe **este mismo** mensaje —ver
   * `mirror-conversation.ts`—.
   */
  isPlaceholder?: true;
};

const collapse = (value: string): string =>
  value.replace(/\s+/g, ' ').trim();

const truncate = (value: string): string =>
  value.length > MAX_LENGTH ? `${value.slice(0, MAX_LENGTH - 1)}…` : value;

const attachmentLabel = (payload: ChatwootWebhookEvent): string | null => {
  const first = payload.attachments?.[0];

  if (!first) return null;

  const label = first.file_type ? ATTACHMENT_LABELS[first.file_type] : undefined;

  return label ?? first.fallback_title?.trim() ?? 'Attachment';
};

/**
 * El texto de vista previa de un mensaje, o `null` si ese mensaje no debe
 * cambiarla.
 *
 * Devuelve `null` para los mensajes de actividad —«Fulano resolvió la
 * conversación»—: son sucesos del sistema, no algo que nadie haya dicho, y
 * dejarlos entrar haría que la última línea de media bandeja fuera un registro
 * de cambios. Es el mismo criterio que aplica Chatwoot al elegir su
 * `lastMessageInChat`.
 *
 * Las notas internas **sí** entran, y es deliberado: la última cosa que pasó en
 * la conversación es información aunque la escribiera el equipo. La fila las
 * marca con su propio prefijo.
 */
export const previewOf = (
  payload: ChatwootWebhookEvent,
): ConversationPreview | null => {
  const chatwootMessageId = payload.id;

  if (typeof chatwootMessageId !== 'number') return null;
  if (payload.message_type === 'activity') return null;

  const isOutgoing =
    payload.message_type === 'outgoing' || payload.message_type === 'template';

  const base: Omit<ConversationPreview, 'text'> = {
    isOutgoing,
    chatwootMessageId,
  };

  if (payload.content_attributes?.deleted === true) {
    return { ...base, text: 'Deleted message' };
  }

  const content = collapse(payload.content ?? '');

  if (content !== '') return { ...base, text: truncate(content) };

  const attachment = attachmentLabel(payload);

  if (attachment) return { ...base, text: attachment };

  // Un correo entrante sin cuerpo de texto plano es el caso corriente: el
  // contenido va en el HTML, que este payload no trae.
  if (payload.content_type === 'incoming_email') {
    return { ...base, text: 'Email' };
  }

  // Un payload que no dice nada no significa que el mensaje esté vacío: un
  // `message_updated` puede llegar sin `attachments` sobre un mensaje que sí los
  // tiene, y así fue como una nota de voz pasó a leerse «Sin contenido» (#34).
  return { ...base, text: 'No content', isPlaceholder: true };
};
