import { CoreApiClient } from 'twenty-client-sdk/core';

import { createUnlessRaced, includingDeleted } from './mirror-shared';
import type { ChatwootTeam } from './types';

/** La fila del equipo, borrada o no. `null` si no existe. */
const findTeamRow = async (client: CoreApiClient, chatwootTeamId: number) => {
  const existing = await client.query({
    chatTeams: {
      __args: {
        filter: { and: [{ chatwootTeamId: { eq: chatwootTeamId } }, includingDeleted] },
        first: 1,
      },
      edges: { node: { id: true, deletedAt: true, name: true } },
    },
  });

  return existing.chatTeams?.edges?.[0]?.node ?? null;
};

/**
 * Espeja el equipo de soporte al que está asignada la conversación.
 *
 * Un equipo borrado en el CRM se respeta (#29): ni se toca ni se recrea, y la
 * conversación se queda sin equipo. Un `create` que choca con el índice único
 * porque otro evento se adelantó se relee en vez de fallar.
 */
export const mirrorTeam = async (
  client: CoreApiClient,
  team: ChatwootTeam | null | undefined,
): Promise<string | null> => {
  const chatwootTeamId = team?.id;

  if (!team || !chatwootTeamId) return null;

  const node = await findTeamRow(client, chatwootTeamId);

  if (node?.deletedAt) return null;

  const name = team.name?.trim();

  if (!node) {
    return createUnlessRaced(
      async () => {
        const created = await client.mutation({
          createChatTeam: {
            __args: {
              data: {
                chatwootTeamId,
                name: name ?? `Equipo ${chatwootTeamId}`,
                allowAutoAssign: team.allow_auto_assign === true,
              },
            },
            id: true,
          },
        });

        return created.createChatTeam?.id ?? null;
      },
      async () => {
        const raced = await findTeamRow(client, chatwootTeamId);

        return raced && !raced.deletedAt ? raced.id : null;
      },
    );
  }

  if (name && name !== node.name) {
    await client.mutation({
      updateChatTeam: {
        __args: { id: node.id, data: { name } },
        id: true,
      },
    });
  }

  return node.id;
};
