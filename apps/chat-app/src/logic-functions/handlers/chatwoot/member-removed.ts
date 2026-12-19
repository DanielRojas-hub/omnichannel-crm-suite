import { CoreApiClient } from 'twenty-client-sdk/core';
import { kv } from 'twenty-sdk/logic-function';

import { memberTokenKey } from 'src/constants/universal-identifiers';

import type { ChatwootAgent } from './assignee';
import { type ChatwootSession, callChatwoot, isFailure, openSession } from './client';
import { agentIdForMember } from './conversation-push';

// CUANDO SE VA UN MIEMBRO (#228)
//
// Twenty quita al miembro y pone a null sus relaciones, pero lo que la app le
// dio fuera de Twenty se quedaba: su usuario de Chatwoot seguía en la cuenta,
// en todas las bandejas y con sus conversaciones; su token seguía en el
// key-value; y en el espejo sus conversaciones llevaban su nombre, así que en la
// Bandeja parecían suyas y nadie las recogía. Se midió en el repaso del
// 2026-09-24 con la baja de un agente de prueba.
//
// QUÉ SE HACE
// - Se le saca de la cuenta de Chatwoot con la Platform API. Al quitar el
//   `account_user`, Chatwoot lo saca de bandejas y equipos y desasigna sus
//   conversaciones (`Agents::DestroyJob`). El usuario **no se borra**: sus
//   mensajes siguen firmados por él. La API de la cuenta (`DELETE /agents/:id`)
//   sí lo borraría si se queda sin cuentas, y por eso no se usa.
// - En el espejo, sus conversaciones pierden el nombre. `DestroyJob` desasigna
//   con `update_all`, que no dispara webhooks: sin esto, el nombre del que se
//   fue se quedaba para siempre.
// - Se olvida su token (lo hace el llamante, que es quien tiene el key-value).
//
// QUÉ NO SE HACE
// - A un administrador de Chatwoot no se le quita solo: si lo es, es por algo
//   que se decidió allí. Se dice en el resultado.
// - Si no se sabe con certeza quién es en Chatwoot, no se toca a nadie. Con
//   certeza es por su token o por un único agente con su id de miembro o su
//   email, el mismo criterio con el que se le asignan conversaciones.

export type RemovedMember = { id: string; userEmail?: string | null };

type AccountAgent = ChatwootAgent & { role?: string };

export type MemberRemovalDeps = {
  session: ChatwootSession;
  platformToken: string | undefined;
  /** El token que la app le guardó, si llegó a usar el chat. */
  memberToken: string | null;
  /** Con la identidad de la app: quien quita al miembro no tiene por qué poder escribir en el espejo. */
  client: CoreApiClient;
};

export type MemberRemoval = {
  /** Su usuario en Chatwoot, si se supo cuál era. */
  agentId: number | null;
  removedFromAccount: boolean;
  /** Las conversaciones del espejo a las que se les quitó el agente. */
  conversationsCleared: number;
  /** Por qué no se hizo algo, cuando no se hizo. */
  note?: string;
};

// Twenty no cambia más de 200 filas de una vez (`QUERY_MAX_RECORDS`).
const PAGE = 200;
// 50 tandas son 10.000 conversaciones: más que suficiente, y el bucle no puede
// quedarse dando vueltas si una escritura no se aplicara.
const MAX_PAGES = 50;

const agentsOf = (data: unknown): AccountAgent[] => {
  if (Array.isArray(data)) return data as AccountAgent[];

  const payload = (data as { payload?: unknown } | null)?.payload;

  return Array.isArray(payload) ? (payload as AccountAgent[]) : [];
};

/** Quién es el dueño de ese token, según Chatwoot. Null si el token ya no vale. */
const profileOf = async (
  baseUrl: string,
  token: string,
): Promise<{ id: number; name: string | null } | null> => {
  const profile = await callChatwoot<{ id?: unknown; name?: unknown }>(baseUrl, token, 'GET', '/api/v1/profile');

  if (!profile.ok || typeof profile.data?.id !== 'number') return null;

  return {
    id: profile.data.id,
    name: typeof profile.data.name === 'string' ? profile.data.name : null,
  };
};

/**
 * Sus conversaciones en el espejo: las que aún le apuntan —si se le mandó a la
 * papelera, Twenty no vacía la relación— y las que se quedaron sin miembro con
 * su nombre de Chatwoot, que es lo que deja un borrado definitivo.
 */
const mirrorFilter = (memberId: string, name: string | null) => {
  const pointing = { assigneeMemberId: { eq: memberId } };

  if (!name) return pointing;

  return {
    or: [pointing, { and: [{ assigneeMemberId: { is: 'NULL' as const } }, { assigneeName: { eq: name } }] }],
  };
};

const clearMirror = async (client: CoreApiClient, memberId: string, name: string | null): Promise<number> => {
  let cleared = 0;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const found = await client.query({
      chatConversations: {
        __args: { filter: mirrorFilter(memberId, name), first: PAGE },
        edges: { node: { id: true } },
      },
    });

    const ids = ((found.chatConversations?.edges ?? []) as { node: { id: string } }[]).map((edge) => edge.node.id);

    if (ids.length === 0) break;

    await client.mutation({
      updateChatConversations: {
        __args: { filter: { id: { in: ids } }, data: { assigneeMemberId: null, assigneeName: null } },
        id: true,
      },
    });

    cleared += ids.length;
  }

  return cleared;
};

export const removeMemberFromChatwoot = async (
  member: RemovedMember,
  deps: MemberRemovalDeps,
): Promise<MemberRemoval> => {
  const { session } = deps;
  const profile = deps.memberToken ? await profileOf(session.baseUrl, deps.memberToken) : null;

  const listed = await callChatwoot(session.baseUrl, session.token, 'GET', session.account('/agents'));

  // Sin la lista no se sabe si sigue dentro ni con qué rol: se lanza para que el
  // reintento lo vuelva a probar y el fallo quede en el registro.
  if (!listed.ok) throw new Error(`Chatwoot no dio la lista de agentes (HTTP ${listed.status})`);

  const agents = agentsOf(listed.data);
  const agentId = profile?.id ?? agentIdForMember(agents, member.id, member.userEmail ?? null);
  const agent = agentId === null ? null : (agents.find((row) => row.id === agentId) ?? null);

  if (agent && agent.role !== 'agent') {
    return {
      agentId,
      removedFromAccount: false,
      conversationsCleared: 0,
      note: 'es administrador en Chatwoot: no se le quita solo',
    };
  }

  if (agent) {
    if (!deps.platformToken) {
      throw new Error('Falta CHATWOOT_PLATFORM_APP_TOKEN: no se pudo sacar de Chatwoot a quien se fue');
    }

    const removed = await callChatwoot(
      session.baseUrl,
      deps.platformToken,
      'DELETE',
      `/platform/api/v1/accounts/${session.accountId}/account_users`,
      { user_id: agent.id },
    );

    if (!removed.ok) throw new Error(`Chatwoot no lo sacó de la cuenta (HTTP ${removed.status})`);
  }

  // Fuera de la cuenta: porque se le acaba de sacar, o porque ya no estaba —un
  // reintento, o se le quitó a mano en Chatwoot—. Su nombre sale de la lista o
  // de su perfil; si no hay ninguno de los dos, solo se limpian las filas que
  // aún le apuntan.
  const name = agent?.name ?? profile?.name ?? null;
  const conversationsCleared = await clearMirror(deps.client, member.id, name);

  return {
    agentId,
    removedFromAccount: agent !== null,
    conversationsCleared,
    ...(agentId === null ? { note: 'no se sabe quién era en Chatwoot: ni token ni un único agente con su id o su email' } : {}),
  };
};

/**
 * Lo que corre al quitar a un miembro. Las dos funciones —la del borrado
 * definitivo y la de la papelera— llaman a esto.
 */
export const offboardChatMember = async (member: RemovedMember) => {
  const session = await openSession();

  // Sin Chatwoot aprovisionado no hay nada que quitar.
  if (isFailure(session)) return { ok: true, skipped: session.error };

  const key = memberTokenKey(member.id);
  const memberToken = (await kv.get<string>(key, { scope: 'WORKSPACE' })) ?? null;

  const removal = await removeMemberFromChatwoot(member, {
    session,
    platformToken: process.env.CHATWOOT_PLATFORM_APP_TOKEN,
    memberToken,
    client: new CoreApiClient({ runAs: 'application' }),
  });

  // Al final: si algo de arriba falla y se reintenta, el token es lo que dice
  // quién era. Se olvida también el de un administrador: ya no es de nadie, y un
  // token que nadie usa es un secreto más que custodiar.
  if (memberToken) await kv.delete(key, { scope: 'WORKSPACE' });

  return { ok: true, ...removal, tokenForgotten: memberToken !== null };
};
