import { CoreApiClient } from 'twenty-client-sdk/core';

import { onlyChanged } from './diff';
import { findPersonId } from './link-crm';
import { createUnlessRaced, includingDeleted } from './mirror-shared';
import type { ChatwootContact } from './types';

export type MirroredContact = {
  chatContactId: string;
  personId: string | null;
};

/** La fila del contacto, borrada o no. `null` si no existe. */
const findContactRow = async (client: CoreApiClient, chatwootContactId: number) => {
  const existing = await client.query({
    chatContacts: {
      __args: {
        filter: { and: [{ chatwootContactId: { eq: chatwootContactId } }, includingDeleted] },
        first: 1,
      },
      edges: {
        node: {
          id: true,
          deletedAt: true,
          name: true,
          email: true,
          phone: true,
          // Los tres que se escriben y hay que poder comparar: sin leerlos,
          // `onlyChanged` los vería siempre como nuevos.
          identifier: true,
          customAttributes: true,
          additionalAttributes: true,
          isLive: true,
          personId: true,
        },
      },
    },
  });

  return existing.chatContacts?.edges?.[0]?.node ?? null;
};

/**
 * Espeja el contacto de canal y resuelve —una sola vez— a qué `Person` del CRM
 * corresponde.
 *
 * El «una sola vez» es la diferencia con lo que había antes. Hasta ahora no se
 * guardaba ningún `chatwootContactId`, así que cada conversación nueva repetía
 * la búsqueda difusa por email o teléfono. Eso funciona la primera vez y falla
 * en cuanto alguien renombra el contacto en Chatwoot, o cuando dos personas
 * comparten un email de empresa.
 *
 * Si un agente corrigió el enlace a mano, **no se pisa**: solo se resuelve
 * cuando `personId` está vacío.
 *
 * Un contacto borrado en el CRM se respeta (#29): ni se toca ni se recrea, y
 * la conversación se queda sin contacto de canal. Un `create` que choca con el
 * índice único porque otro evento del mismo contacto se adelantó se relee en
 * vez de tumbar el webhook.
 */
export const mirrorContact = async (
  client: CoreApiClient,
  contact: ChatwootContact | undefined,
): Promise<MirroredContact | null> => {
  const chatwootContactId = contact?.id;

  if (!contact || !chatwootContactId) return null;

  const node = await findContactRow(client, chatwootContactId);

  if (node?.deletedAt) return null;

  const name = contact.name?.trim() || null;
  const email = contact.email?.trim().toLowerCase() || null;
  const phone = contact.phone_number?.trim() || null;
  const identifier = contact.identifier?.trim() || null;

  if (!node) {
    const personId = await findPersonId(client, contact);

    return createUnlessRaced(
      async () => {
        const created = await client.mutation({
          createChatContact: {
            __args: {
              data: {
                chatwootContactId,
                ...(name ? { name } : {}),
                ...(email ? { email } : {}),
                ...(phone ? { phone } : {}),
                ...(identifier ? { identifier } : {}),
                ...(contact.custom_attributes
                  ? { customAttributes: contact.custom_attributes }
                  : {}),
                ...(contact.additional_attributes
                  ? { additionalAttributes: contact.additional_attributes }
                  : {}),
                ...(personId ? { personId } : {}),
              },
            },
            id: true,
          },
        });

        const id = created.createChatContact?.id;

        return id ? { chatContactId: id, personId } : null;
      },
      async () => {
        const raced = await findContactRow(client, chatwootContactId);

        if (!raced || raced.deletedAt) return null;

        return { chatContactId: raced.id, personId: raced.personId ?? personId };
      },
    );
  }

  // Lo que el evento trae, con la regla de siempre —solo lo presente se
  // escribe— y pasado por `onlyChanged`. Nombre, email y teléfono ya se
  // comparaban a mano; identificador y atributos se escribían en cada evento aunque
  // fueran idénticos, y un barrido sin cambios reescribía todos los contactos
  // del listado (#111).
  const changes: Record<string, unknown> = onlyChanged(
    {
      ...(name ? { name } : {}),
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
      ...(identifier ? { identifier } : {}),
      ...(contact.custom_attributes ? { customAttributes: contact.custom_attributes } : {}),
      ...(contact.additional_attributes ? { additionalAttributes: contact.additional_attributes } : {}),
      // Un evento que trae el contacto prueba que sigue en Chatwoot: cura una
      // marca de «ya no está» puesta de más sin esperar al barrido (#63).
      // `onlyChanged` hace que solo se escriba cuando estaba apagado.
      isLive: true,
    },
    node as Record<string, unknown>,
  );

  // Reintentar el enlace solo mientras siga vacío. Ahora sí tiene sentido
  // reintentarlo en cada evento —antes era caro y difuso—: la persona pudo
  // crearse en el CRM después de la primera conversación.
  let personId = node.personId ?? null;

  if (!personId) {
    personId = await findPersonId(client, contact);
    if (personId) changes.personId = personId;
  }

  if (Object.keys(changes).length > 0) {
    await client.mutation({
      updateChatContact: {
        __args: { id: node.id, data: changes },
        id: true,
      },
    });
  }

  return { chatContactId: node.id, personId };
};
