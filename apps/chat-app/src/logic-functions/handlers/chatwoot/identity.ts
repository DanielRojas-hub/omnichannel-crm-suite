import { CoreApiClient } from 'twenty-client-sdk/core';
import { kv } from 'twenty-sdk/logic-function';

import { memberTokenKey } from 'src/constants/universal-identifiers';

// Un token de Chatwoot por cada miembro del workspace.
//
// EL PROBLEMA QUE RESUELVE
// Hasta ahora todo el tráfico hacia Chatwoot iba con un único token de
// administrador guardado en `chatwoot.agentToken`. Eso tenía dos consecuencias
// que se notan en cuanto hay más de una persona:
//
//   1. Toda la autoría en Chatwoot era de «Twenty Chat». Los reportes por agente
//      —que es como un jefe de soporte mira el trabajo— no servían de nada.
//   2. Chatwoot acota lo que ve un agente a las bandejas de las que es miembro
//      (`Conversations::PermissionFilterService`), pero un administrador lo ve
//      todo. Con un solo token de administrador, cualquier miembro de Twenty
//      podía leer y escribir en cualquier conversación.
//
// CÓMO
// Al primer uso de un miembro se le crea su usuario en Chatwoot vía Platform
// API y se guarda su token en el key-value store del workspace. Es perezoso a
// propósito: el hook post-instalación no corre en apps registradas como LOCAL
// (ver docs/pendientes.md), así que aprovisionar «a la primera llamada» es lo
// único que funciona hoy y sigue funcionando cuando el hook vuelva.
//
// EL ROL Y LAS BANDEJAS, QUE VAN JUNTOS
// El usuario se crea como `agent`, no como administrador, que es lo que activa
// el acotado por bandeja de Chatwoot. Pero un agente recién creado no es miembro
// de ninguna bandeja, y por tanto **no vería ninguna conversación**. Así que se
// le añade a todas las bandejas de la cuenta.
//
// Eso deja la visibilidad como está hoy —todos ven todo— y gana la autoría real.
// La diferencia es que a partir de ahora restringir es posible: se quita a
// alguien de una bandeja en Chatwoot y deja de verla. Esa es una decisión de
// configuración, y la configuración vive en Chatwoot.

type Json = Record<string, any>;

const platformCall = async (
  baseUrl: string,
  platformToken: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ ok: boolean; status: number; data: Json }> => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      api_access_token: platformToken,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const text = await response.text();
  let data: Json = {};

  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  return { ok: response.ok, status: response.status, data };
};

/**
 * Chatwoot valida complejidad y rechaza un hex plano con un 422 que no explica
 * el motivo. Nadie usa esta contraseña: el acceso va por enlace mágico. Solo
 * tiene que pasar el validador.
 */
const throwawayPassword = () =>
  `Aa1!${Math.random().toString(36).slice(2)}${Math.random()
    .toString(36)
    .slice(2)}`;

const addToEveryInbox = async (
  baseUrl: string,
  agentToken: string,
  accountId: number,
  chatwootUserId: number,
) => {
  const inboxes = await fetch(
    `${baseUrl}/api/v1/accounts/${accountId}/inboxes`,
    { headers: { api_access_token: agentToken } },
  );

  if (!inboxes.ok) return;

  const payload = (await inboxes.json().catch(() => ({}))) as Json;

  for (const inbox of payload.payload ?? []) {
    if (!inbox?.id) continue;

    // Añadir a alguien que ya está no es un error en Chatwoot, así que no hace
    // falta comprobar antes.
    await fetch(`${baseUrl}/api/v1/accounts/${accountId}/inbox_members`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        api_access_token: agentToken,
      },
      body: JSON.stringify({
        inbox_id: inbox.id,
        user_ids: [chatwootUserId],
      }),
    }).catch(() => undefined);
  }
};

/**
 * El espejo de `addToEveryInbox`: todos los agentes de la cuenta, dentro de una
 * bandeja.
 *
 * Hace falta porque `addToEveryInbox` corre **una sola vez por miembro**, la
 * primera vez que entra, y solo lo mete en las bandejas que existían en ese
 * momento. Una bandeja conectada después le queda vedada: en Chatwoot un agente
 * solo ve y escribe en una conversación si es miembro de su bandeja
 * (`app/policies/conversation_policy.rb`), así que responder desde la bandeja
 * da 401 (#76).
 *
 * Un solo POST con todos los ids: añadir a alguien que ya está no es un error.
 * Devuelve cuántos se mandaron, y 0 si algo falló — no es fatal, porque el
 * barrido lo repara dentro de quince minutos.
 */
/**
 * Los ids de los que son **agentes**, no administradores.
 *
 * Un administrador ya ve todas las conversaciones de la cuenta sin ser miembro
 * de nada, así que meterlo no le da acceso; lo que sí hace es meterlo en la
 * lista de asignables de esa bandeja —en Chatwoot los miembros de una bandeja
 * son sus agentes asignables—, y el usuario compartido de la app no tiene por
 * qué aparecer ahí.
 */
const agentUserIds = (rows: Json[]): number[] =>
  rows
    .filter((agent) => agent?.role !== 'administrator')
    .map((agent) => agent?.id)
    .filter((id): id is number => typeof id === 'number');

export const addEveryAgentToInbox = async (
  baseUrl: string,
  agentToken: string,
  accountId: number,
  inboxId: number,
): Promise<number> => {
  const agents = await fetch(`${baseUrl}/api/v1/accounts/${accountId}/agents`, {
    headers: { api_access_token: agentToken },
  }).catch(() => null);

  if (!agents?.ok) return 0;

  const payload = (await agents.json().catch(() => [])) as Json;
  const rows: Json[] = Array.isArray(payload) ? payload : (payload.payload ?? []);
  const userIds = agentUserIds(rows);

  if (userIds.length === 0) return 0;

  const added = await fetch(
    `${baseUrl}/api/v1/accounts/${accountId}/inbox_members`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        api_access_token: agentToken,
      },
      body: JSON.stringify({ inbox_id: inboxId, user_ids: userIds }),
    },
  ).catch(() => null);

  return added?.ok ? userIds.length : 0;
};

/**
 * Devuelve el token de Chatwoot del miembro, creándole el usuario si es su
 * primera vez.
 *
 * Devuelve `null` cuando no se puede —no hay miembro en el contexto, falta el
 * token de plataforma, Chatwoot rechaza la creación—, y el llamante cae al
 * token compartido. Es una degradación deliberada: perder la autoría es malo,
 * pero dejar al agente sin poder responder es peor.
 */
export const resolveMemberToken = async (
  baseUrl: string,
  accountId: number,
  sharedAgentToken: string,
  workspaceMemberId: string | null,
): Promise<{ token: string; perMember: boolean }> => {
  const fallback = { token: sharedAgentToken, perMember: false };

  if (!workspaceMemberId) return fallback;

  const cached = await kv.get<string>(memberTokenKey(workspaceMemberId), {
    scope: 'WORKSPACE',
  });

  if (cached) return { token: cached, perMember: true };

  const platformToken = process.env.CHATWOOT_PLATFORM_APP_TOKEN;

  if (!platformToken) return fallback;

  const client = new CoreApiClient();
  const member = await client.query({
    workspaceMember: {
      __args: { filter: { id: { eq: workspaceMemberId } } },
      id: true,
      userEmail: true,
      name: { firstName: true, lastName: true },
    },
  });

  const email = member.workspaceMember?.userEmail;

  if (!email) return fallback;

  const displayName =
    [member.workspaceMember?.name?.firstName, member.workspaceMember?.name?.lastName]
      .filter(Boolean)
      .join(' ')
      .trim() || email;

  const created = await platformCall(
    baseUrl,
    platformToken,
    'POST',
    '/platform/api/v1/users',
    {
      name: displayName,
      display_name: displayName,
      email,
      password: throwawayPassword(),
      // La clave de correlación que ESQUEMA §5 ya preveía. Sirve para volver a
      // encontrar al usuario si alguna vez se pierde el key-value store.
      custom_attributes: { twenty_member_id: workspaceMemberId },
    },
  );

  // Crear es idempotente por email: el controlador de Chatwoot hace
  // `User.from_email(email) || User.new(...)`, así que a alguien que ya tuviera
  // usuario se le devuelve el suyo en vez de fallar. Y hace `skip_confirmation!`,
  // así que no se le manda ningún correo a nadie.
  const chatwootUserId = created.data?.id;

  if (!created.ok || !chatwootUserId) return fallback;

  await platformCall(
    baseUrl,
    platformToken,
    'POST',
    `/platform/api/v1/accounts/${accountId}/account_users`,
    { user_id: chatwootUserId, role: 'agent' },
  );

  const tokenResponse = await platformCall(
    baseUrl,
    platformToken,
    'POST',
    `/platform/api/v1/users/${chatwootUserId}/token`,
  );

  const token = tokenResponse.data?.access_token;

  if (!token) return fallback;

  await addToEveryInbox(baseUrl, sharedAgentToken, accountId, chatwootUserId);

  await kv.set(memberTokenKey(workspaceMemberId), token, {
    scope: 'WORKSPACE',
  });

  // La misma respuesta trae un `pubsub_token` para el RoomChannel de Chatwoot.
  // Se guardaba «para cuando llegue el tiempo real», y el tiempo real no va a
  // llegar por ahí: ADR-0001 midió que el sandbox no puede abrir el socket. Un
  // token más en el key-value que nadie lee es un secreto más que custodiar
  // por nada (#50).

  return { token, perMember: true };
};
