import { CoreApiClient } from 'twenty-client-sdk/core';

import { onlyChanged } from '../chatwoot-webhook/diff';
import { toDeliveryStatus } from '../chatwoot-webhook/enums';
import { callChatwoot, isFailure, openSession } from './client';

// El estado de entrega, que es lo único del mensaje que el webhook no trae.
//
// `status` no está entre las trece claves de `Message#webhook_data`, y tampoco
// existe un evento `message_status_updated`: la lista de eventos de Chatwoot está
// cerrada en `app/models/webhook.rb`. Pero **sí viaja por REST**, en
// `app/views/api/v1/models/_message.json.jbuilder`.
//
// LO QUE HACE QUE ESTO NO SEA UN POLL
// Un cambio de estado sí genera tráfico de webhook: `message.update!` dispara
// `after_update_commit` → `MESSAGE_UPDATED`, y no hay excepciones por lote —el
// job de «marcar como leído» recorre con `find_each` y llama a
// `StatusUpdateService` mensaje a mensaje, así que también emite uno por
// mensaje—. El listener descarta el `previous_changes` que llevaría el valor,
// pero el aviso llega siempre.
//
// Así que la señal es gratis y ya la recibimos: un `message_updated` que no
// cambia nada de lo que el espejo guarda es, casi siempre, un cambio de estado.
// Solo entonces se sale a Chatwoot. En reposo, cero llamadas.
//
// QUÉ CANALES REPORTAN DE VERDAD
// Conviene saberlo antes de reportar un hueco que no existe:
//
//   Twilio · WhatsApp · Facebook   ciclo completo: sent → delivered → read
//   Instagram · SMS Bandwidth      la mitad (uno de los dos)
//   Telegram · Email               solo `failed`; nunca pasan de `sent`
//   Slack                          nunca tocan el estado
//
// En un hilo de Telegram todos los salientes se quedan en `SENT` para siempre, y
// eso es correcto: significa «Chatwoot lo aceptó», que es todo lo que ese canal
// sabe decir.

/** `message_type` llega por REST como entero: 1 saliente, 3 plantilla. */
export const OUTBOUND_MESSAGE_TYPES = new Set([1, 3]);

export type ChatwootRestMessage = {
  id?: number;
  status?: string;
  message_type?: number;
  content_attributes?: { external_error?: string | null } | null;
};

type DeliveryFields = {
  deliveryStatus: string | null;
  externalError: string;
};

export const deliveryFieldsOf = (
  message: ChatwootRestMessage,
): DeliveryFields => ({
  deliveryStatus: toDeliveryStatus(message.status),
  // Escribir el vacío explícitamente es deliberado y arregla un fallo que se ve
  // poco: `StatusUpdateService` **vacía** `external_error` en cuanto un mensaje
  // sale de `failed` —un reintento con éxito, por ejemplo—, mientras que el
  // espejo solo escribía ese campo cuando venía, así que nunca lo borraba. Un
  // mensaje reintentado se quedaba marcado en rojo para siempre.
  //
  // Y el vacío es `''`, no `null`: un campo TEXT de Twenty guarda cadena vacía,
  // así que mandar `null` haría que `sameValue` lo viera distinto **en cada
  // pasada** y esto escribiría para siempre sin converger nunca. Medido: la
  // segunda pasada idéntica volvía a escribir.
  externalError: message.content_attributes?.external_error ?? '',
});

/**
 * Trae de Chatwoot el estado de **un** mensaje y lo escribe en el espejo.
 *
 * Se pide ese mensaje y no la ventana entera acotando con los dos cursores:
 * `after`/`before` son ids, y `MessageFinder` resuelve el rango como
 * `id >= after AND id < before`. Importa en el caso ráfaga —cuando alguien abre
 * una conversación y Chatwoot marca cincuenta mensajes como leídos llegan
 * cincuenta avisos— porque cincuenta llamadas de un mensaje cuestan mucho menos
 * que cincuenta de veinte.
 *
 * Devuelve si escribió algo. Nunca lanza: un fallo aquí no debe tumbar el
 * espejado del mensaje, que es lo importante. Lo que no se consiga por esta vía
 * lo recoge el barrido de `chat-reconcile`.
 */
export const syncMessageDelivery = async (
  client: CoreApiClient,
  conversationDisplayId: number,
  chatwootMessageId: number,
): Promise<{ updated: boolean; reason?: string }> => {
  const session = await openSession();

  if (isFailure(session)) return { updated: false, reason: session.error };

  const result = await callChatwoot<{ payload?: ChatwootRestMessage[] }>(
    session.baseUrl,
    session.token,
    'GET',
    session.account(
      `/conversations/${conversationDisplayId}/messages` +
        `?after=${chatwootMessageId - 1}&before=${chatwootMessageId + 1}`,
    ),
  );

  if (!result.ok) {
    return { updated: false, reason: `Chatwoot respondió ${result.status}` };
  }

  const message = (result.data?.payload ?? []).find(
    (entry) => entry.id === chatwootMessageId,
  );

  if (!message) {
    return { updated: false, reason: 'el mensaje ya no está en Chatwoot' };
  }

  // Un entrante nace en `sent` y se queda ahí: escribirlo pondría una marca en
  // cada burbuja del cliente para no decir nada.
  if (!OUTBOUND_MESSAGE_TYPES.has(Number(message.message_type))) {
    return { updated: false, reason: 'entrante' };
  }

  const existing = await client.query({
    chatMessages: {
      __args: {
        filter: { chatwootMessageId: { eq: chatwootMessageId } },
        first: 1,
      },
      edges: {
        // Exactamente los dos campos que se escriben, ni uno más ni uno menos.
        // Escribir un campo que no se selecciona hace que `onlyChanged` lo
        // compare contra `undefined`, concluya que cambió y escriba **siempre**;
        // es el fallo que tenía `mirror-conversation` con `chatwootConversationId`
        // y que hacía que todo webhook de conversación acabara escribiendo.
        node: { id: true, deliveryStatus: true, externalError: true },
      },
    },
  });

  const node = existing.chatMessages?.edges?.[0]?.node ?? null;

  if (!node) return { updated: false, reason: 'no está espejado' };

  const changes = onlyChanged(
    deliveryFieldsOf(message) as unknown as Record<string, unknown>,
    node as Record<string, unknown>,
  );

  if (Object.keys(changes).length === 0) return { updated: false };

  await client.mutation({
    updateChatMessage: { __args: { id: node.id, data: changes }, id: true },
  });

  return { updated: true };
};
