import { CoreApiClient } from 'twenty-client-sdk/core';

import { normalizeChannelType } from 'src/shared/channel';

import { createUnlessRaced, includingDeleted } from './mirror-shared';

/** La fila de la bandeja, borrada o no. `null` si no existe. */
const findInboxRow = async (client: CoreApiClient, chatwootInboxId: number) => {
  const existing = await client.query({
    chatInboxes: {
      __args: {
        filter: { and: [{ chatwootInboxId: { eq: chatwootInboxId } }, includingDeleted] },
        first: 1,
      },
      edges: { node: { id: true, deletedAt: true, name: true, channelType: true } },
    },
  });

  return existing.chatInboxes?.edges?.[0]?.node ?? null;
};

/**
 * Deja el `chatInbox` creado o al día y devuelve su id de Twenty.
 *
 * Se llama **desde los eventos de conversación y de mensaje**, no desde
 * `inbox_created`: el presenter de webhook de las bandejas no incluye ni `id`
 * ni `name` (`app/presenters/inbox/event_data_presenter.rb`), así que ese
 * evento no permite correlacionar nada. Lo que sí llega es el `inbox: {id,name}`
 * anidado en cada mensaje y el `inbox_id` + `channel` de cada conversación.
 *
 * De ahí que esto sea un esbozo: crea con lo poco que hay —que es justo lo que
 * la bandeja necesita para pintar— y deja que la reconciliación complete el
 * resto leyendo `GET /inboxes`.
 *
 * Una bandeja borrada en el CRM se respeta, como la conversación (#29): ni se
 * toca ni se recrea, y la conversación se queda sin enlace a ella. Y si dos
 * eventos de una bandeja nueva llegan a la vez, el segundo `create` choca con
 * el índice único y se relee en vez de tumbar el webhook entero.
 */
export const mirrorInbox = async (
  client: CoreApiClient,
  inbox: { id?: number; name?: string },
  channelTypeHint: string | undefined,
): Promise<string | null> => {
  const chatwootInboxId = inbox.id;

  if (!chatwootInboxId) return null;

  const node = await findInboxRow(client, chatwootInboxId);

  if (node?.deletedAt) return null;

  const name = inbox.name?.trim();
  const channelType = channelTypeHint
    ? normalizeChannelType(channelTypeHint)
    : null;

  if (!node) {
    return createUnlessRaced(
      async () => {
        const created = await client.mutation({
          createChatInbox: {
            __args: {
              data: {
                chatwootInboxId,
                name: name ?? `Bandeja ${chatwootInboxId}`,
                ...(channelType ? { channelType } : {}),
                isActive: true,
              },
            },
            id: true,
          },
        });

        return created.createChatInbox?.id ?? null;
      },
      async () => {
        const raced = await findInboxRow(client, chatwootInboxId);

        return raced && !raced.deletedAt ? raced.id : null;
      },
    );
  }

  // Solo se escribe lo que cambió de verdad. Un update por cada mensaje
  // entrante sería una escritura inútil por conversación activa y minuto.
  const changes: Record<string, unknown> = {};

  if (name && name !== node.name) changes.name = name;
  // El canal solo se rellena si falta: el hint de un evento de mensaje es más
  // pobre que lo que trae la reconciliación, y no debe pisarlo.
  if (channelType && !node.channelType) changes.channelType = channelType;

  if (Object.keys(changes).length > 0) {
    await client.mutation({
      updateChatInbox: {
        __args: { id: node.id, data: changes },
        id: true,
      },
    });
  }

  return node.id;
};
