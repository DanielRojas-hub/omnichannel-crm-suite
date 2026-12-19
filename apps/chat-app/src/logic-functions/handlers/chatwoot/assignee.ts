import { CoreApiClient } from 'twenty-client-sdk/core';

import { listAgents, type OperationContext } from './operations';

// Traduce el id numérico del agente asignado en Chatwoot a un `WorkspaceMember`
// de Twenty.
//
// LA CORRELACIÓN YA EXISTE, EN UNA SOLA DIRECCIÓN
// Al aprovisionar el usuario de Chatwoot de un miembro, `identity.ts` le
// escribe `custom_attributes: { twenty_member_id }`. Nadie la lee de vuelta: el
// webhook de asignación solo trae `meta.assignee: { id, name }`, sin email ni
// custom_attributes. Así que hace falta una llamada a `/agents` para traer esa
// correlación de vuelta.
//
// Para agentes sin esa correlación —creados a mano en Chatwoot, o
// aprovisionados antes de que existiera— se cae al email, con el mismo
// criterio que `link-crm.ts` ya usa: ambiguo significa vacío, nunca se adivina.

export type ChatwootAgent = {
  id: number;
  name?: string;
  email?: string;
  custom_attributes?: { twenty_member_id?: string };
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `custom_attributes` es texto libre en Chatwoot: cualquiera puede editarlo a
 * mano y dejar un `twenty_member_id` que no es un id de Twenty. Filtrar por un
 * UUID inválido no vuelve vacío — la API lo rechaza con un error de GraphQL, y
 * `CoreApiClient` lo propaga como excepción. Mejor tratarlo como si no hubiera
 * candidato, igual que un id colgante de un miembro borrado.
 *
 * Exportada por el mismo motivo que `matchAgentToWorkspaceMember`: es pura y es
 * lo único que separa un `custom_attributes` editado a mano de una excepción en
 * mitad del espejado. En la instancia de desarrollo ya hay un agente con
 * `twenty_member_id: "demo"`, así que esto no es un caso hipotético.
 */
export const isUuid = (value: string): boolean => UUID_RE.test(value);

/** El `/agents` de Chatwoot no está tipado en este código; cubre las dos formas de respuesta que ya se ven en el resto del handler (array plano, o `{ payload: [...] }`). */
const asAgentList = (data: unknown): ChatwootAgent[] => {
  if (Array.isArray(data)) return data as ChatwootAgent[];

  const payload = (data as { payload?: unknown } | null)?.payload;

  return Array.isArray(payload) ? (payload as ChatwootAgent[]) : [];
};

/** Un miembro del workspace, con lo que hace falta para reconocerlo y nombrarlo. */
export type MemberRow = {
  id: string;
  userEmail?: string | null;
  name?: { firstName?: string | null; lastName?: string | null } | null;
};

/** Nombre y apellido, como los enseña Twenty; `null` si no tiene ninguno. */
const memberNameOf = (member: MemberRow): string | null => {
  const name = [member.name?.firstName, member.name?.lastName]
    .map((part) => (part ?? '').trim())
    .filter((part) => part !== '')
    .join(' ');

  return name === '' ? null : name;
};

/**
 * Cada agente de Chatwoot con el miembro de Twenty que es (#276). «Asignar
 * agente» enseñaba el nombre de Chatwoot, y dos agentes que se llaman igual
 * solo se distinguían por el correo.
 *
 * El criterio es el de `resolveAssigneeMemberId`: primero `twenty_member_id`, si
 * es un id válido de un miembro que existe; si no, un correo que casa con un
 * solo miembro. Ambiguo o sin correlación, sin miembro: el menú enseña el
 * nombre de Chatwoot, como antes.
 *
 * Pura: recibe los miembros ya leídos, para que la ruta haga una sola consulta
 * para todos los agentes y no una por agente.
 */
export const withMembers = <T extends ChatwootAgent>(
  agents: T[],
  members: MemberRow[],
): (T & { memberId: string | null; memberName: string | null })[] => {
  const byId = new Map(members.map((member) => [member.id, member]));
  const byEmail = new Map<string, MemberRow[]>();

  for (const member of members) {
    const email = member.userEmail?.trim().toLowerCase();

    if (email) byEmail.set(email, [...(byEmail.get(email) ?? []), member]);
  }

  return agents.map((agent) => {
    const candidate = agent.custom_attributes?.twenty_member_id;
    const email = agent.email?.trim().toLowerCase();
    const sameEmail = email ? byEmail.get(email) ?? [] : [];
    const member =
      (candidate && isUuid(candidate) ? byId.get(candidate) : undefined) ??
      (sameEmail.length === 1 ? sameEmail[0] : undefined);

    return { ...agent, memberId: member?.id ?? null, memberName: member ? memberNameOf(member) : null };
  });
};

/**
 * Los miembros del workspace, en una sola consulta. `null` si no se pueden
 * leer: quien llama sigue sin nombres de Twenty en vez de fallar entero.
 */
export const loadWorkspaceMembers = async (client: CoreApiClient = new CoreApiClient()): Promise<MemberRow[] | null> => {
  try {
    const result = await client.query({
      workspaceMembers: {
        __args: { first: 200 },
        edges: { node: { id: true, userEmail: true, name: { firstName: true, lastName: true } } },
      },
    });

    const edges = ((result as { workspaceMembers?: { edges?: { node: unknown }[] } }).workspaceMembers?.edges ?? []);

    return edges.map((edge) => edge.node as MemberRow);
  } catch {
    return null;
  }
};

/**
 * Pura y exportada a propósito: se puede probar con arrays de agentes de
 * prueba, sin red.
 */
export const matchAgentToWorkspaceMember = (
  agents: ChatwootAgent[],
  chatwootAssigneeId: number,
): { candidateId?: string; email?: string } | null => {
  const agent = agents.find((candidate) => candidate.id === chatwootAssigneeId);

  if (!agent) return null;

  const candidateId = agent.custom_attributes?.twenty_member_id;
  const email = agent.email?.trim().toLowerCase();

  if (!candidateId && !email) return null;

  return { candidateId, email };
};

/**
 * Devuelve `null` cuando no se puede resolver —agente sin correlación, id
 * colgante de un miembro borrado, email ambiguo o sin coincidencia—. Es un
 * vacío legítimo, no un error: el llamante lo guarda tal cual, igual que la
 * resolución de `person` en `link-crm.ts`.
 *
 * Envuelta en un try/catch a propósito: que Chatwoot o Twenty tengan un
 * hipo no puede tumbar el espejado de toda la conversación, que es lo que
 * importa. Fallo blando, mismo criterio que `syncMessageDelivery` en el
 * webhook.
 */
export const resolveAssigneeMemberId = async (
  ctx: OperationContext,
  client: CoreApiClient,
  chatwootAssigneeId: number,
): Promise<string | null> => {
  try {
    const agentsResult = await listAgents(ctx);

    if (!agentsResult.ok) return null;

    const match = matchAgentToWorkspaceMember(
      asAgentList(agentsResult.data),
      chatwootAssigneeId,
    );

    if (!match) return null;

    if (match.candidateId && isUuid(match.candidateId)) {
      const existing = await client.query({
        workspaceMember: {
          __args: { filter: { id: { eq: match.candidateId } } },
          id: true,
        },
      });

      if (existing.workspaceMember?.id) return existing.workspaceMember.id;
    }

    if (!match.email) return null;

    const byEmail = await client.query({
      workspaceMembers: {
        __args: { filter: { userEmail: { eq: match.email } }, first: 2 },
        edges: { node: { id: true } },
      },
    });

    const matches = byEmail.workspaceMembers?.edges ?? [];

    return matches.length === 1 ? matches[0].node.id : null;
  } catch {
    return null;
  }
};
