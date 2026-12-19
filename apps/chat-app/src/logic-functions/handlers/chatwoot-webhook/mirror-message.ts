import { CoreApiClient } from 'twenty-client-sdk/core';

import { toIsoDate } from './dates';
import { onlyChanged } from './diff';
import { toContentType, toFileType, toMessageType } from './enums';
import { includingDeleted, isUniqueViolation } from './mirror-shared';
import type { ChatwootAttachment, ChatwootWebhookEvent } from './types';

/** Nombre presentable de un adjunto, que Chatwoot no manda como tal. */
const attachmentName = (attachment: ChatwootAttachment): string => {
  if (attachment.fallback_title?.trim()) return attachment.fallback_title.trim();

  const fromUrl = attachment.data_url?.split('?')[0]?.split('/').pop();

  if (fromUrl) return decodeURIComponent(fromUrl);

  return attachment.file_type ?? 'adjunto';
};

const mirrorAttachments = async (
  client: CoreApiClient,
  chatMessageId: string,
  attachments: ChatwootAttachment[] | undefined,
) => {
  for (const attachment of attachments ?? []) {
    if (!attachment.id) continue;

    // Idempotente por id de Chatwoot: un webhook reintentado no duplica el
    // adjunto, igual que no duplica el mensaje. Incluidas las borradas: un
    // adjunto que alguien quitó del CRM no vuelve (#29).
    const existing = await client.query({
      chatAttachments: {
        __args: {
          filter: {
            and: [{ chatwootAttachmentId: { eq: attachment.id } }, includingDeleted],
          },
          first: 1,
        },
        edges: { node: { id: true } },
      },
    });

    if ((existing.chatAttachments?.edges ?? []).length > 0) continue;

    const fileType = toFileType(attachment.file_type);

    try {
      await client.mutation({
        createChatAttachment: {
          __args: {
            data: {
              chatwootAttachmentId: attachment.id,
              name: attachmentName(attachment),
              ...(fileType ? { fileType } : {}),
              ...(attachment.data_url ? { dataUrl: attachment.data_url } : {}),
              ...(attachment.thumb_url ? { thumbUrl: attachment.thumb_url } : {}),
              ...(attachment.content_type
                ? { contentType: attachment.content_type }
                : {}),
              ...(typeof attachment.file_size === 'number'
                ? { fileSize: attachment.file_size }
                : {}),
              ...(attachment.transcribed_text
                ? { transcribedText: attachment.transcribed_text }
                : {}),
              chatMessageId,
            },
          },
          id: true,
        },
      });
    } catch (caught) {
      // Otra ejecución lo creó entre la consulta y la inserción. El adjunto
      // no cambia, así que no hay nada que releer.
      if (!isUniqueViolation(caught)) throw caught;
    }
  }
};

/** La fila del mensaje, borrada o no. `null` si no existe. */
const findMessageRow = async (client: CoreApiClient, chatwootMessageId: number) => {
  const existing = await client.query({
    chatMessages: {
      __args: {
        filter: {
          and: [{ chatwootMessageId: { eq: chatwootMessageId } }, includingDeleted],
        },
        first: 1,
      },
      edges: {
        node: {
          id: true,
          deletedAt: true,
          content: true,
          isPrivate: true,
          isDeleted: true,
          messageType: true,
          contentType: true,
          senderName: true,
          senderType: true,
          sourceId: true,
          inReplyToId: true,
          externalError: true,
          contentAttributes: true,
        },
      },
    },
  });

  return existing.chatMessages?.edges?.[0]?.node ?? null;
};

export type MirroredMessage = {
  /** El id en Twenty de la fila espejada, creada o encontrada. */
  id: string;
  created: boolean;
  changed: boolean;
  deliveryHint: boolean;
  /** La fila existe pero alguien la borró en el CRM: no se tocó (#29). */
  deleted: boolean;
};

/**
 * Crea el mensaje si es nuevo, y lo **actualiza** si ya existía.
 *
 * Lo segundo es lo que faltaba: hasta ahora, si el id ya estaba en el espejo se
 * devolvía sin hacer nada, así que una edición o un borrado en Chatwoot no
 * llegaban nunca. Un mensaje borrado seguía visible en el CRM indefinidamente.
 *
 * Lo que **no** se puede resolver aquí es el estado de entrega: `status` no está
 * entre las trece claves de `Message#webhook_data`. Eso lo rellena
 * `handlers/chatwoot/delivery.ts`, pidiéndolo por REST — y el disparador es
 * justamente el `changed: false` que esta función devuelve: un `message_updated`
 * que no cambia nada de lo que espejamos es, casi siempre, un cambio de estado.
 *
 * Por eso `deliveryStatus` no se toca aquí ni se selecciona: escribirlo sería
 * poner `null` encima de lo que el otro camino acaba de averiguar.
 *
 * Y `changed: false` **no** es la señal completa. Cuando un envío falla, el
 * mismo `message_updated` que lo anuncia trae `content_attributes.external_error`,
 * que sí es un campo espejado: `changed` sale en true y la búsqueda del estado
 * se salta justo en el caso que más la necesita. Por eso se devuelve además
 * `deliveryHint`.
 */
export const mirrorMessage = async (
  client: CoreApiClient,
  payload: ChatwootWebhookEvent,
  chatConversationId: string,
): Promise<MirroredMessage | null> => {
  const chatwootMessageId = payload.id;

  if (!chatwootMessageId) return null;

  const isDeleted = payload.content_attributes?.deleted === true;
  const messageType = toMessageType(payload.message_type);

  const data: Record<string, unknown> = {
    content: payload.content ?? '',
    isPrivate: payload.private === true,
    isDeleted,
  };

  if (messageType) data.messageType = messageType;

  const contentType = toContentType(payload.content_type);

  if (contentType) data.contentType = contentType;
  // Un eco de coexistence llega **sin remitente**: Chatwoot lo guarda con
  // `sender: nil` porque no lo escribió ningún agente, lo escribió el dueño desde
  // el teléfono (#175). Se escribía aquí «desde el móvil» como nombre, en
  // español para cualquiera; ahora queda sin nombre, y la bandeja y el
  // asistente lo dicen por `contentAttributes.external_echo`, que el espejo
  // guarda más abajo, en el idioma de quien mira (#194).
  if (payload.content_attributes?.external_echo !== true && payload.sender?.name?.trim()) {
    data.senderName = payload.sender.name.trim();
  }
  if (payload.sender?.type) data.senderType = payload.sender.type;
  if (payload.source_id) data.sourceId = payload.source_id;
  if (typeof payload.content_attributes?.in_reply_to === 'number') {
    data.inReplyToId = payload.content_attributes.in_reply_to;
  }
  if (payload.content_attributes?.external_error) {
    data.externalError = payload.content_attributes.external_error;
  }
  // El vacío se normaliza a `null`, y no es cosmética: Chatwoot manda
  // `content_attributes: {}` en casi todos los `message_updated`, y el espejo
  // guarda ese `{}` como `null`. Sin normalizar, `onlyChanged` compara `{}`
  // contra `null`, concluye que cambió **en cada evento**, y escribe siempre.
  //
  // Lo grave no es la escritura de más: es que el estado de entrega usa
  // «este evento no cambió nada» como señal para ir a buscarlo por REST, así que
  // un `changed` permanentemente en true la **enmascara** y el tic no aparece
  // nunca. Medido con un WhatsApp real que Twilio confirmó como `read` mientras
  // el espejo seguía en `SENT`; no se vio antes porque las sondas sintéticas
  // omitían este campo y entonces ni se comparaba.
  if (payload.content_attributes !== undefined) {
    const attributes = payload.content_attributes ?? {};

    data.contentAttributes =
      Object.keys(attributes).length > 0 ? attributes : null;
  }

  /** Actualiza una fila que ya existe con lo que cambió, y devuelve el veredicto. */
  const updateExisting = async (
    node: NonNullable<Awaited<ReturnType<typeof findMessageRow>>>,
  ): Promise<MirroredMessage> => {
    // Borrada en el CRM: se respeta. Ni se actualiza ni se recrea, y el
    // llamante sabe que no debe buscarle el estado de entrega (#29).
    if (node.deletedAt) {
      return { id: node.id, created: false, changed: false, deliveryHint: false, deleted: true };
    }

    // Mismo motivo que en la conversación: reescribir valores idénticos deja
    // una entrada de timeline por cada evento repetido.
    const changes = onlyChanged(data, node as Record<string, unknown>);
    const changed = Object.keys(changes).length > 0;

    if (changed) {
      await client.mutation({
        updateChatMessage: {
          __args: { id: node.id, data: changes },
          id: true,
        },
      });
    }

    await mirrorAttachments(client, node.id, payload.attachments);

    // `changed: false` es una señal, no un descarte: significa que Chatwoot
    // avisó de un cambio en algo que este espejo no guarda, y lo más probable es
    // que sea el estado de entrega. El receptor lo usa para salir a buscarlo.
    //
    // Y `contentAttributes` es la otra señal, que faltaba. Ahí viven tanto la
    // llegada de `external_error` —un envío que falló— como su borrado, que es
    // lo que `StatusUpdateService` hace cuando un reintento sale bien. Las dos
    // cosas son transiciones de estado que el payload no sabe nombrar, y las dos
    // dan `changed: true`, así que sin esto la búsqueda no se hacía **nunca** en
    // el momento del fallo. Medido: un mensaje con el error ya escrito y el
    // estado todavía en `SENT`, incoherente hasta que pasaba el barrido.
    //
    // Las otras cosas que caben en `contentAttributes` —`in_reply_to`, un
    // borrado— son raras y no cuestan más que una lectura REST de sobra.
    return {
      id: node.id,
      created: false,
      changed,
      deliveryHint: 'contentAttributes' in changes,
      deleted: false,
    };
  };

  const node = await findMessageRow(client, chatwootMessageId);

  if (node) return updateExisting(node);

  let createdId: string | undefined;

  try {
    const created = await client.mutation({
      createChatMessage: {
        __args: {
          data: {
            ...data,
            chatwootMessageId,
            // `author` se conserva porque la bandeja actual lo lee. Queda como
            // campo derivado de `messageType` hasta que la UI migre; su retirada
            // está descrita en docs/migracion-estado.md.
            author: payload.message_type === 'outgoing' ? 'agent' : 'contact',
            // `SENT` al crear no es una suposición: es el default de la columna en
            // Chatwoot, y `message_created` se despacha justo después del INSERT,
            // antes de que ningún servicio de envío haya podido tocar el estado.
            //
            // Hace falta ponerlo aquí porque el camino del estado —que es el que
            // sabe de verdad— se dispara con un `message_updated` **sin cambios**,
            // y el primero que llega tras un envío sí trae uno: el `source_id` que
            // asigna el proveedor. Sin esta línea, un mensaje recién enviado se
            // queda sin marca hasta el barrido de los quince minutos. Medido.
            deliveryStatus:
              payload.message_type === 'outgoing' || payload.message_type === 'template'
                ? 'SENT'
                : null,
            sentAt: toIsoDate(payload.created_at),
            chatConversationId,
          },
        },
        id: true,
      },
    });

    createdId = created.createChatMessage?.id;
  } catch (caught) {
    // La carrera de #44: `message_created` y su primer `message_updated`
    // llegan casi a la vez, los dos consultan, ninguno encuentra la fila, y el
    // segundo en insertar choca con el índice único. Se relee y se sigue por
    // el camino de «ya existía», que es lo que habría pasado con un segundo
    // más de separación.
    if (!isUniqueViolation(caught)) throw caught;

    const raced = await findMessageRow(client, chatwootMessageId);

    if (!raced) throw caught;

    return updateExisting(raced);
  }

  if (!createdId) return null;

  await mirrorAttachments(client, createdId, payload.attachments);

  return { id: createdId, created: true, changed: true, deliveryHint: false, deleted: false };
};
