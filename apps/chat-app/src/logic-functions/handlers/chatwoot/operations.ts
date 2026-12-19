import { type LogicFunctionExecutionContext, kv } from 'twenty-sdk/logic-function';
import { agentUserIdKey } from 'src/constants/universal-identifiers';
import { CHATWOOT_STATUSES, chatwootStatusOf } from 'src/shared/conversation-status';

import { WINDOW_CLOSED_CODE } from 'src/shared/channel';
import { type OperationFailure, failure } from 'src/shared/operation-errors';

import {
  type ChatwootFailure,
  type ChatwootResult,
  type ChatwootSession,
  callChatwoot,
  chatwootReason,
  isFailure,
  openSession,
} from './client';
import { type IntentStore, expectAssignees } from './assignment-intent';
import { resolveMemberToken } from './identity';

// Las operaciones contra Chatwoot, una por acción del agente.
//
// Cada logic function de F7 es una envoltura fina sobre una de estas. El motivo
// de que la lógica viva aquí y no en la propia función es que hay dos clases de
// llamante con necesidades distintas —el navegador, que quiere una ruta HTTP; y
// la IA y los workflows, que quieren un nombre, una descripción y un esquema de
// entrada por acción— y ninguna de las dos debería tener su propia copia de la
// llamada a Chatwoot.

export type OperationContext = {
  session: ChatwootSession;
  token: string;
  /** Falso cuando se cayó al token compartido; el llamante lo devuelve para que se note. */
  perMember: boolean;
  /**
   * Quién llama, en Twenty.
   *
   * Viaja de vuelta al navegador en la envoltura de `chatOperation`, y es lo que
   * hace posible la pestaña «Mías» de la bandeja: el espejo guarda el asignado
   * como relación a `WorkspaceMember`, así que filtrar por él exige conocer el
   * id del que mira. Dentro del sandbox no hay forma de averiguarlo —el SDK solo
   * expone `userId`— y aquí ya lo tenemos sin pedir nada.
   *
   * Nulo cuando la llamada no la hace una persona: el cron de reconciliación y
   * el barrido de SLA corren sin miembro en el contexto.
   */
  workspaceMemberId: string | null;
};

/**
 * Abre sesión y resuelve el token del miembro que llama. Es lo primero que hace
 * toda operación, así que se hace una sola vez y bien.
 */
export const prepare = async (
  context: LogicFunctionExecutionContext,
): Promise<OperationContext | ChatwootFailure> => {
  const session = await openSession();

  if (isFailure(session)) return session;

  const { token, perMember } = await resolveMemberToken(
    session.baseUrl,
    session.accountId,
    session.token,
    context.workspaceMemberId,
  );

  return {
    session,
    token,
    perMember,
    workspaceMemberId: context.workspaceMemberId ?? null,
  };
};

/** Toda ruta va bajo `/api/v1/accounts/{id}`, así que se compone una sola vez. */
const request = <T = unknown>(
  ctx: OperationContext,
  method: string,
  accountPath: string,
  body?: unknown,
): Promise<ChatwootResult<T>> =>
  callChatwoot<T>(
    ctx.session.baseUrl,
    ctx.token,
    method,
    ctx.session.account(accountPath),
    body,
  );

// Cuántos mensajes devuelve Chatwoot, que **no se puede elegir**.
//
// `MessageFinder` no acepta ningún parámetro `limit`: los topes están fijos en
// el código y dependen de qué cursores se manden.
//   sin cursores     →   20, ascendente
//   before=<id>      →   20, ascendente
//   after=<id>       →  100, ascendente
//   after + before   → 1000, ascendente, con `id >= after AND id < before`
//
// Antes esto se mandaba como `?limit=50` y Chatwoot lo ignoraba en silencio, así
// que la herramienta le prometía a la IA una página que nunca recibía.
export const MESSAGES_DEFAULT_PAGE = 20;

const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

const integrationUserId = async (): Promise<number | null> => {
  const id = await kv.get<number>(agentUserIdKey, { scope: 'WORKSPACE' });

  return typeof id === 'number' ? id : null;
};

/**
 * Los agentes de la cuenta, sin el usuario de la integración (#238): el que firma
 * cuando un miembro no tiene token propio. «Asignar agente» lo ofrecía como uno
 * más, y asignarle una conversación es dejarla sin nadie que la atienda.
 */
export const listAgents = async (
  ctx: OperationContext,
  { integrationUser = integrationUserId }: { integrationUser?: () => Promise<number | null> } = {},
) => {
  const [agents, excluded] = await Promise.all([request<unknown>(ctx, 'GET', '/agents'), integrationUser().catch(() => null)]);

  if (!agents.ok || excluded === null || !Array.isArray(agents.data)) return agents;

  return { ...agents, data: (agents.data as { id?: unknown }[]).filter((agent) => agent.id !== excluded) };
};

export const listLabels = (ctx: OperationContext) =>
  request(ctx, 'GET', '/labels');

export const listTeams = (ctx: OperationContext) =>
  request(ctx, 'GET', '/teams');

/**
 * Respuestas rápidas de la cuenta.
 *
 * Cada una tiene un `short_code` y un `content`. En Chatwoot se invocan con `/`
 * en el composer —en la bandeja de Twenty, con el botón que hay junto a
 * «Enviar»—, y el contenido puede traer variables `{{contact.name}}` que hay
 * que resolver antes de enviar.
 */
export const listCannedResponses = (ctx: OperationContext) =>
  request(ctx, 'GET', '/canned_responses');

/**
 * Macros: una secuencia de acciones con nombre.
 *
 * Se definen en Chatwoot —eso es configuración y no entra en el alcance— pero se
 * **ejecutan** desde aquí, que es donde está el agente. Cada una puede asignar,
 * etiquetar, cambiar el estado, mandar un mensaje o dejar una nota, todo de una
 * vez (`app/services/macros/execution_service.rb`).
 */
export const listMacros = (ctx: OperationContext) =>
  request(ctx, 'GET', '/macros');

export const executeMacro = (
  ctx: OperationContext,
  { macroId, conversationId }: { macroId?: number; conversationId?: number },
) => {
  if (!macroId) {
    return Promise.resolve(failure('INVALID_REQUEST', 'invalid macroId'));
  }

  if (!conversationId) {
    return Promise.resolve(failure('INVALID_REQUEST', 'invalid conversationId'));
  }

  // La API espera una lista aunque se ejecute sobre una sola conversación.
  return request(ctx, 'POST', `/macros/${macroId}/execute`, {
    conversation_ids: [conversationId],
  });
};

export const listMessages = (
  ctx: OperationContext,
  {
    conversationId,
    before,
    after,
  }: { conversationId?: number; before?: number; after?: number },
) => {
  if (!conversationId) {
    return Promise.resolve(failure('INVALID_REQUEST', 'invalid conversationId'));
  }

  // Los dos cursores son **ids de mensaje**, no fechas ni cursores opacos. Y
  // mandarlos juntos no es solo paginar: es acotar un rango, que es como se pide
  // un mensaje concreto sin traerse la ventana entera.
  const params = [
    after === undefined ? null : `after=${after}`,
    before === undefined ? null : `before=${before}`,
  ].filter((entry): entry is string => entry !== null);

  const query = params.length > 0 ? `?${params.join('&')}` : '';

  return request(ctx, 'GET', `/conversations/${conversationId}/messages${query}`);
};

/** Lo que vuelve cuando no se envió nada: el motivo y, si es la ventana, su código. */
type SendRefused = OperationFailure;

/**
 * Responder en una conversación, o dejar una nota.
 *
 * ANTES DE RESPONDER SE PREGUNTA POR LA VENTANA
 * Con la ventana de respuesta cerrada, Chatwoot acepta el POST con un 200 y el
 * fallo llega después, en el job de envío: WhatsApp Cloud y 360dialog marcan el
 * mensaje `failed` sin llamar a Meta (`whatsapp/send_on_whatsapp_service.rb`);
 * Twilio lo manda y el rechazo vuelve por su callback, si vuelve. El agente
 * habría escrito un mensaje entero para verlo en rojo.
 *
 * Y la bandeja no lo puede saber sola: el espejo guarda `can_reply` tal como
 * vino en el último evento, y ningún evento avisa cuando la ventana caduca. Así
 * que se le pregunta a Chatwoot en el momento, que lo calcula al leer. Una nota
 * interna no sale del CRM y no pregunta nada.
 *
 * Si la pregunta falla se envía igual: es un freno de cortesía, y Chatwoot sigue
 * marcando el fallo como antes. Cuesta una lectura por respuesta.
 *
 * CITAR UN MENSAJE (#293)
 * `inReplyTo` es el id de Chatwoot del mensaje citado, y viaja en
 * `content_attributes.in_reply_to`, que es lo que lee `MessageBuilder`. Chatwoot
 * solo lo resuelve dentro de la misma conversación; si no lo encuentra, manda el
 * texto sin cita. Telegram y WhatsApp Cloud se la enseñan al cliente; Twilio no
 * la lee, y ahí solo se ve en la bandeja. Sin cita, el cuerpo es el de siempre.
 */
export const sendMessage = async (
  ctx: OperationContext,
  {
    conversationId,
    content,
    isPrivate,
    inReplyTo,
  }: { conversationId?: number; content?: string; isPrivate?: boolean; inReplyTo?: unknown },
): Promise<ChatwootResult | SendRefused> => {
  if (!conversationId) return failure('INVALID_REQUEST', 'invalid conversationId');
  if (!content?.trim()) return failure('EMPTY_MESSAGE', 'empty content');

  const quotes = inReplyTo !== undefined && inReplyTo !== null;

  if (quotes && !(typeof inReplyTo === 'number' && Number.isInteger(inReplyTo) && inReplyTo > 0)) {
    return failure('INVALID_REQUEST', 'invalid inReplyTo');
  }

  if (isPrivate !== true) {
    const conversation = await request<{ can_reply?: boolean }>(
      ctx,
      'GET',
      `/conversations/${conversationId}`,
    );

    if (conversation.ok && conversation.data?.can_reply === false) {
      return failure(WINDOW_CLOSED_CODE, 'The reply window is closed: the customer has to write first. On WhatsApp, an approved template can still be sent.');
    }
  }

  const sent = await request(ctx, 'POST', `/conversations/${conversationId}/messages`, {
    content: content.trim(),
    message_type: 'outgoing',
    private: isPrivate === true,
    ...(quotes ? { content_attributes: { in_reply_to: inReplyTo } } : {}),
  });

  // Sin `error` la bandeja solo puede decir «No se pudo enviar»; con él, lo que
  // contestó Chatwoot.
  return sent.ok ? sent : { ...sent, ...failure('CHATWOOT_REJECTED', `Chatwoot refused the message: ${chatwootReason(sent)}`, { reason: chatwootReason(sent) }) };
};

/**
 * `snoozed_until` viaja en SEGUNDOS UNIX, no en ISO. Y falla en silencio.
 *
 * Chatwoot lo lee con `DateTime.strptime(datetime, '%s')`
 * (`date_range_helper.rb:13-19`), que significa «esto es epoch». Mandarle un ISO
 * no da error: `strptime` se queda con los dígitos de delante y los toma por
 * segundos, así que `2026-09-10T13:00:00.000Z` se guarda como **1970-01-01
 * 00:33:46** —2026 segundos— y la conversación se despierta en el acto.
 *
 * Medido contra la instancia, no deducido: la API contestó 200 y devolvió
 * `snoozed_until: "1970-01-01T00:33:46.000Z"`. El nombre de la clave estaba
 * bien desde F7; lo que nadie había comprobado es el formato, porque la interfaz
 * nunca llegaba a mandar el campo.
 *
 * Se acepta ISO en la entrada porque es lo que escribe una persona y lo que
 * genera un modelo desde el esquema de la herramienta; la conversión se hace
 * aquí, que es el único sitio que sabe cómo habla Chatwoot.
 *
 * Exportada para poder probarla: es pura, y es lo único que separa «pospuesta
 * hasta mañana» de «pospuesta hasta 1970».
 */
export const toEpochSeconds = (valor: string | number): number | null => {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : null;
  }

  const texto = valor.trim();

  // Un número en texto ya viene en segundos, y no puede pasar por `Date.parse`:
  // ahí "1789000000" se interpretaría como el año 1789.
  if (/^\d+$/.test(texto)) {
    const segundos = Number(texto);

    return segundos > 0 ? segundos : null;
  }

  const instante = Date.parse(texto);

  return Number.isNaN(instante) ? null : Math.floor(instante / 1000);
};

/** El usuario de Chatwoot del token en uso: el del miembro, o el administrador si se cayó al compartido. */
const chatwootUserOf = async (ctx: OperationContext): Promise<number | null> => {
  const profile = await callChatwoot<{ id?: number }>(ctx.session.baseUrl, ctx.token, 'GET', '/api/v1/profile');

  return profile.ok && typeof profile.data?.id === 'number' ? profile.data.id : null;
};

const assigneeOf = async (ctx: OperationContext, conversationId: number): Promise<{ ok: boolean; assignee: number | null }> => {
  const read = await request<{ meta?: { assignee?: { id?: number } | null } }>(ctx, 'GET', `/conversations/${conversationId}`);

  return { ok: read.ok, assignee: read.ok ? (read.data?.meta?.assignee?.id ?? null) : null };
};

/**
 * Reabrir sin quitarle la conversación a nadie (#222).
 *
 * Chatwoot 4.18, cuando reabre un usuario con rol de agente, se la asigna a él
 * sea de quien sea (`handle_human_open`): «Reabrir» se llevaba la conversación
 * de un compañero sin avisar, también en lote. Aquí se lee el asignado antes, se
 * reabre, y si cambió se pone el que había —un compañero, o nadie—. Los dos
 * cambios van apuntados como de la app (assignment-intent.ts), así que ninguno
 * deja un aviso de «asignada».
 *
 * Si no se puede leer el asignado, se reabre igual: devolverlo es lo que falla,
 * no reabrir.
 */
const reopenKeepingAssignee = async (ctx: OperationContext, conversationId: number, intents?: IntentStore) => {
  const before = await assigneeOf(ctx, conversationId);
  const me = before.ok ? await chatwootUserOf(ctx) : null;

  if (before.ok) await expectAssignees(conversationId, [before.assignee, ...(me === null ? [] : [me])], intents ? { store: intents } : {});

  const reopened = await request(ctx, 'POST', `/conversations/${conversationId}/toggle_status`, { status: 'open' });

  if (!reopened.ok || !before.ok) return reopened;

  const after = await assigneeOf(ctx, conversationId);

  if (!after.ok || after.assignee === before.assignee) return reopened;

  const givenBack = await request(ctx, 'POST', `/conversations/${conversationId}/assignments`, { assignee_id: before.assignee });

  return givenBack.ok
    ? reopened
    : { ...reopened, ...failure('REOPENED_NOT_GIVEN_BACK', 'reopened, but the conversation could not be given back to whoever had it') };
};

export const toggleStatus = (
  ctx: OperationContext,
  {
    conversationId,
    status,
    snoozedUntil,
  }: { conversationId?: number; status?: string; snoozedUntil?: string | number },
  { intents }: { intents?: IntentStore } = {},
) => {
  if (!conversationId) {
    return Promise.resolve(failure('INVALID_REQUEST', 'invalid conversationId'));
  }

  // Chatwoot lo quiere en minúsculas. Se acepta también como lo guarda el
  // espejo (`RESOLVED`), que es lo que lee quien mira la ficha o la IA (#72).
  const chatwootStatus = chatwootStatusOf(status);

  if (!chatwootStatus) {
    return Promise.resolve({
      ...failure('INVALID_REQUEST', `invalid status: use ${CHATWOOT_STATUSES.join(', ')}`),
    });
  }

  const hasta =
    snoozedUntil === undefined || snoozedUntil === null || snoozedUntil === ''
      ? null
      : toEpochSeconds(snoozedUntil);

  // Una fecha que no se entiende se rechaza en vez de mandarse: mandada, la
  // conversación se despertaría al instante y el agente creería haberla
  // pospuesto.
  if (snoozedUntil && hasta === null) {
    return Promise.resolve({
      ...failure('INVALID_REQUEST', `invalid snooze date: ${String(snoozedUntil)}`),
    });
  }

  if (chatwootStatus === 'open') return reopenKeepingAssignee(ctx, conversationId, intents);

  return request(ctx, 'POST', `/conversations/${conversationId}/toggle_status`, {
    status: chatwootStatus,
    // Solo tiene sentido con `snoozed`; Chatwoot ignora el resto de los casos.
    ...(hasta === null ? {} : { snoozed_until: hasta }),
  });
};

/**
 * Marca la conversación como vista por el agente.
 *
 * OJO CON LO QUE **NO** PASA DESPUÉS
 * Chatwoot escribe `agent_last_seen_at` con `update_columns`
 * (`conversations_controller.rb:150-156`), que salta las validaciones **y los
 * callbacks**. O sea que este POST no dispara `conversation_updated`, y por el
 * webhook no llega nada: el espejo se quedaría con el contador viejo hasta el
 * barrido de los quince minutos. Quien llama a esto tiene que escribir el espejo
 * también; ver `chat-mark-read.logic-function.ts`.
 *
 * Chatwoot además limita la escritura a una por hora cuando no hay nada sin
 * leer, así que llamar de más es barato para su base.
 */
export const markRead = (
  ctx: OperationContext,
  { conversationId }: { conversationId?: number },
) => {
  if (!conversationId) {
    return Promise.resolve(failure('INVALID_REQUEST', 'invalid conversationId'));
  }

  return request(ctx, 'POST', `/conversations/${conversationId}/update_last_seen`);
};

/**
 * Marca la conversación como no leída (#13).
 *
 * Chatwoot deja la última lectura **un segundo antes del último mensaje
 * entrante** (`conversations_controller.rb#unread`), así que ese mensaje vuelve a
 * contar como sin leer. Sin entrantes, la deja vacía y el contador sigue en cero.
 *
 * Mismo `update_columns` que `markRead`: no hay webhook. Contesta con la
 * conversación entera, y de ahí sale lo que se escribe en el espejo; ver
 * `chat-mark-unread.logic-function.ts`.
 */
export const markUnread = (
  ctx: OperationContext,
  { conversationId }: { conversationId?: number },
) => {
  if (!conversationId) {
    return Promise.resolve(failure('INVALID_REQUEST', 'invalid conversationId'));
  }

  return request(ctx, 'POST', `/conversations/${conversationId}/unread`);
};

export const setPriority = (
  ctx: OperationContext,
  { conversationId, priority }: { conversationId?: number; priority?: string | null },
) => {
  if (!conversationId) {
    return Promise.resolve(failure('INVALID_REQUEST', 'invalid conversationId'));
  }

  if (priority && !PRIORITIES.includes(priority)) {
    return Promise.resolve({
      ...failure('INVALID_REQUEST', `invalid priority: use ${PRIORITIES.join(', ')}, or empty to remove it`),
    });
  }

  return request(ctx, 'POST', `/conversations/${conversationId}/toggle_priority`, {
    priority: priority ?? null,
  });
};

/**
 * Ojo con la semántica: este endpoint de Chatwoot **reemplaza** la lista entera,
 * no añade. Mandar `[]` borra todas las etiquetas. Para añadir o quitar una sola
 * hay que leer las actuales antes, o usar `/bulk_actions`.
 */
export const setLabels = (
  ctx: OperationContext,
  { conversationId, labels }: { conversationId?: number; labels?: string[] },
) => {
  if (!conversationId) {
    return Promise.resolve(failure('INVALID_REQUEST', 'invalid conversationId'));
  }

  if (!Array.isArray(labels)) {
    return Promise.resolve(failure('INVALID_REQUEST', 'labels must be a list'));
  }

  return request(ctx, 'POST', `/conversations/${conversationId}/labels`, {
    labels,
  });
};

/**
 * Asignar a un agente; `null` o sin id, quitar el que tiene. El mismo endpoint
 * de Chatwoot asigna equipos con `team_id`, pero desde el 2026-09-26 no se usa:
 * el dueño quiere fuera la asignación de equipos.
 */
export const assign = (
  ctx: OperationContext,
  { conversationId, assigneeId }: { conversationId?: number; assigneeId?: number | null },
) => {
  if (!conversationId) {
    return Promise.resolve(failure('INVALID_REQUEST', 'invalid conversationId'));
  }

  return request(ctx, 'POST', `/conversations/${conversationId}/assignments`, { assignee_id: assigneeId ?? null });
};

const AVAILABILITIES = ['online', 'busy', 'offline'];

/**
 * Cambia la disponibilidad del agente en Chatwoot.
 *
 * Es lo que hace que la asignación automática de Chatwoot deje de mandarle
 * conversaciones a quien se fue a comer. Sin esto, un agente que trabaja desde
 * Twenty figura siempre disponible allí, porque su disponibilidad solo se toca
 * desde el panel de Chatwoot — que es justo el panel que este producto existe
 * para no tener que abrir.
 *
 * Exige token propio por la misma razón que `assignToSelf`: con el compartido se
 * cambiaría la disponibilidad del administrador, no la de quien pulsa.
 */
export const setAvailability = async (
  ctx: OperationContext,
  { availability }: { availability?: string },
) => {
  if (!availability || !AVAILABILITIES.includes(availability)) {
    return {
      ...failure('INVALID_REQUEST', `availability must be ${AVAILABILITIES.join(', ')}`),
    };
  }

  if (!ctx.perMember) {
    return {
      ...failure('NO_OWN_CHATWOOT_USER', 'no token of their own for this member: changing it would change another account'),
    };
  }

  // Cuelga de la raíz, no de la cuenta, así que no pasa por `request`.
  return callChatwoot(ctx.session.baseUrl, ctx.token, 'POST', '/api/v1/profile/availability', {
    profile: { account_id: ctx.session.accountId, availability },
  });
};

/**
 * Asigna la conversación a quien llama.
 *
 * Hace falta el id del agente **en Chatwoot**, que no está en el espejo: la
 * conversación guarda el asignado como texto. Se resuelve preguntando por el
 * perfil con el token del propio miembro, que es lo que `prepare` ya eligió — si
 * el token es mío, el perfil que devuelve es el mío.
 *
 * Y por eso se comprueba `perMember`: con el token compartido de administrador,
 * `/profile` devolvería el usuario administrador y «asignarme» asignaría la
 * conversación a otra persona sin avisar. Fallar es lo correcto.
 */
export const assignToSelf = async (
  ctx: OperationContext,
  { conversationId }: { conversationId?: number },
) => {
  if (!conversationId) {
    return failure('INVALID_REQUEST', 'invalid conversationId');
  }

  if (!ctx.perMember) {
    return {
      ...failure('NO_OWN_CHATWOOT_USER', 'no token of their own for this member, so there is no telling who «me» is in Chatwoot'),
    };
  }

  // `/api/v1/profile` cuelga de la raíz, no de la cuenta, así que no pasa por
  // `request` —que prefija con `/api/v1/accounts/{id}`— y se llama a pelo.
  const profile = await callChatwoot<{ id?: number }>(
    ctx.session.baseUrl,
    ctx.token,
    'GET',
    '/api/v1/profile',
  );

  if (!('ok' in profile) || !profile.ok) return profile;

  const agentId = profile.data?.id;

  if (typeof agentId !== 'number') {
    return failure('CHATWOOT_ERROR', 'the Chatwoot profile has no id', { status: 'profile' });
  }

  // Quien se la asigna ya lo sabe: sin aviso de «asignada» para sí mismo (#222).
  await expectAssignees(conversationId, [agentId]);

  return request(ctx, 'POST', `/conversations/${conversationId}/assignments`, {
    assignee_id: agentId,
  });
};

/**
 * Métricas de soporte, leídas de Chatwoot.
 *
 * POR QUÉ SE CONSUMEN Y NO SE CALCULAN
 * La API de reportes de Chatwoot **sí está en la edición comunitaria**
 * (`/api/v2/accounts/{id}/reports`), y ya sabe hacer lo que un jefe de soporte
 * mira: tiempo de primera respuesta, de resolución, volumen por agente, bandeja
 * y etiqueta. Rehacerlo sobre el espejo sería trabajo para llegar al mismo sitio.
 *
 * Lo que **no** puede hacer Chatwoot es cruzar eso con oportunidades y empresas,
 * y para eso está el espejo y los dashboards nativos de Twenty. De ahí el
 * reparto: lo operativo se pide aquí, lo que cruza con el CRM se calcula allí.
 *
 * `live_reports/conversation_metrics` es el más útil de todos y el más barato:
 * devuelve abiertas, sin atender, sin asignar y pendientes de un vistazo.
 */
export const liveMetrics = (ctx: OperationContext) =>
  callChatwoot(
    ctx.session.baseUrl,
    ctx.token,
    'GET',
    `/api/v2/accounts/${ctx.session.accountId}/live_reports/conversation_metrics`,
  );

export const summaryReport = (
  ctx: OperationContext,
  { groupBy, since, until }: { groupBy?: string; since?: string; until?: string },
) => {
  const allowed = ['agent', 'team', 'inbox', 'label', 'channel'];
  const target = groupBy && allowed.includes(groupBy) ? groupBy : 'agent';

  // Chatwoot espera epoch en segundos, no ISO.
  const query = new URLSearchParams();

  if (since) query.set('since', since);
  if (until) query.set('until', until);

  const suffix = query.toString() ? `?${query.toString()}` : '';

  return callChatwoot(
    ctx.session.baseUrl,
    ctx.token,
    'GET',
    `/api/v2/accounts/${ctx.session.accountId}/summary_reports/${target}${suffix}`,
  );
};

export const addPrivateNote = (
  ctx: OperationContext,
  { conversationId, note, inReplyTo }: { conversationId?: number; note?: string; inReplyTo?: unknown },
) =>
  sendMessage(ctx, { conversationId, content: note, isPrivate: true, inReplyTo });
