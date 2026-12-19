import { CoreApiClient } from 'twenty-client-sdk/core';
import { kv } from 'twenty-sdk/logic-function';

import { missingConversationsCursorKey } from 'src/constants/universal-identifiers';

import {
  CONVERSATION_DELETED,
  mirrorConversation,
} from '../chatwoot-webhook/mirror-conversation';
import { mirrorMessage } from '../chatwoot-webhook/mirror-message';
import { previewOf } from '../chatwoot-webhook/preview';
import type {
  ChatwootConversation,
  ChatwootWebhookEvent,
} from '../chatwoot-webhook/types';
import { callChatwoot } from './client';
import { deliveryFieldsOf } from './delivery';
import type { OperationContext } from './operations';

// Relleno del espejo: lo que el webhook perdió.
//
// POR QUÉ HACE FALTA, Y POR QUÉ NO BASTA CON REINTENTAR
// Chatwoot **no reintenta** los webhooks de cuenta. `lib/webhooks/trigger.rb`
// captura el error, escribe un `warn` en su log y sigue; los reintentos son
// exclusivos de los webhooks de `agent_bot`, y el timeout por defecto son cinco
// segundos. Así que si Twenty está caído, reiniciándose, o simplemente lento,
// ese mensaje no vuelve a intentarse nunca.
//
// Y no dejaba rastro: una conversación que perdió mensajes se ve exactamente
// igual que una conversación tranquila. El worker estuvo diez horas caído sin
// que nadie se enterara (docs/evaluacion-2026-09-08.md §1); todo lo que entró en
// esas diez horas seguía sin estar.
//
// POR QUÉ NO CUELGA DE `reconcileDelivery`, QUE ERA EL PLAN
// El issue proponía aprovechar que el barrido de entrega ya pide
// `/conversations/{id}/messages`. No sirve: ese barrido solo visita
// conversaciones que **ya tienen** un saliente espejado con estado nulo. Las que
// perdieron mensajes durante una caída no cumplen eso —puede que no tengan ni
// una fila— así que jamás las visitaría. El relleno tiene que partir de lo que
// hay en Chatwoot, no de lo que hay en el espejo.
//
// UN ATAJO QUE SE PROBÓ Y NO SIRVE
// La primera versión comparaba el id del último mensaje —que el listado ya
// trae— contra el `lastMessageChatwootId` del espejo, y saltaba la conversación
// cuando coincidían. Parecía gratis y estaba mal: **una conversación puede tener
// el último mensaje y faltarle los de en medio.**
//
// No es teórico. Al probarlo contra la instancia, la conversación 4 tenía en
// Chatwoot los ids 25…72 y en el espejo faltaban 31-35, 43-47 y 49 — once
// mensajes— con el 72 presente en los dos lados. El atajo la daba por al día y
// pasaba de largo justo por encima de la pérdida que este barrido existe para
// encontrar.
//
// Así que se pregunta por todas. El coste, dicho entero y no solo la parte
// bonita: por conversación revisada va **una llamada a Chatwoot** —dos o más si
// hay huecos que obliguen a paginar hacia atrás— y las consultas que
// `mirrorConversation` hace de suyo (la fila existente, la bandeja, el contacto,
// el enlace a empresa). Con cuatro páginas de veinticinco eso son ~100 llamadas
// y unas pocas centenas de consultas cada cuarto de hora. El límite de Chatwoot
// son tres mil peticiones por minuto, así que la holgura es enorme; lo que se
// gastaría de más al crecer es en la base, y ahí es donde habrá que mirar
// primero si algún día molesta.

/** Cuántas páginas del listado se recorren por pasada. Chatwoot sirve 25 por página. */
const SWEEP_PAGES = 4;

/** Tope de mensajes que se rellenan de una conversación en una pasada. */
const BACKFILL_LIMIT_PER_CONVERSATION = 40;

/**
 * Cuántas páginas hacia atrás se recorren de una conversación.
 *
 * `/messages` sin cursores devuelve las **veinte últimas**, así que un hueco más
 * viejo que eso es invisible desde la primera página. Se camina hacia atrás con
 * `before=<id>` hasta cubrir todo el rango que el espejo dice tener, con este
 * tope como red: cinco páginas son cien mensajes, y una conversación con un
 * agujero más profundo que eso tiene un problema que no arregla un cron.
 */
const BACKFILL_PAGES = 5;

/**
 * Lo que Chatwoot sirve por página de mensajes, hacia atrás.
 *
 * Está fijo en su código —`message_finder.rb:47` y `:57`, `limit(20)`— y no hay
 * parámetro para cambiarlo, así que aquí se puede dar por bueno. Pero es una
 * suposición sobre el upstream, y esas se rompen al mover un pin: la cubre la
 * sonda de contrato «Chatwoot ignora `limit` y tapa en 20 sin cursores», que
 * comprueba el número exacto para que un cambio **en cualquiera de las dos
 * direcciones** salga en rojo.
 *
 * Si bajara y nadie se enterara, el recorrido cortaría antes de tiempo y dejaría
 * mensajes sin reponer sin decir nada.
 */
const CHATWOOT_MESSAGE_PAGE_SIZE = 20;

/**
 * `push_event_data` y el partial REST serializan el tipo de mensaje como
 * **entero**; el webhook lo manda como cadena. Es la única diferencia entre las
 * dos formas, y normalizarla deja reutilizar `mirrorMessage` tal cual en vez de
 * escribir un segundo espejado que se separaría del primero con el tiempo.
 */
const MESSAGE_TYPE_BY_NUMBER: Record<number, string> = {
  0: 'incoming',
  1: 'outgoing',
  2: 'activity',
  3: 'template',
};

type RemoteMessage = ChatwootWebhookEvent & {
  message_type?: string | number;
  status?: string;
};

export const toWebhookShape = (message: RemoteMessage): ChatwootWebhookEvent => ({
  ...message,
  message_type:
    typeof message.message_type === 'number'
      ? MESSAGE_TYPE_BY_NUMBER[message.message_type]
      : message.message_type,
});

type RemoteConversation = ChatwootConversation & {
  messages?: RemoteMessage[];
  inbox_id?: number;
  last_activity_at?: number;
};

type MirrorRow = {
  id: string;
  chatwootConversationId?: number | null;
};

/**
 * Da de alta en el espejo los mensajes de una conversación que no estén.
 *
 * Se reutiliza `mirrorMessage`, que ya sabe crear y actualizar, y **después** se
 * escribe el estado de entrega: el espejado pone `SENT` al crear un saliente
 * porque es el valor por defecto de Chatwoot y el webhook no trae más, pero aquí
 * sí sabemos el estado real —viene en el mismo payload— y un mensaje viejo
 * rellenado no volvería a pasar por el barrido de entrega, que solo mira los que
 * están en null.
 */
export const backfillMessagesOf = async (
  ctx: OperationContext,
  client: CoreApiClient,
  displayId: number,
  chatConversationId: string,
  /** Cuántas páginas hacia atrás. Una, para las líneas de actividad de un cambio que acaba de pasar (#238). */
  { pages = BACKFILL_PAGES }: { pages?: number } = {},
): Promise<number> => {
  // Lo que el espejo tiene de esta conversación, **de más nuevo a más viejo**.
  // El orden importa: el recorrido va hacia atrás desde el último mensaje, así
  // que estos quinientos tienen que cubrir esa dirección.
  //
  // Y CUENTAN TAMBIÉN LAS BORRADAS EN SUAVE. Twenty las esconde por defecto y
  // solo las devuelve si el filtro menciona `deletedAt` —de ahí el `or`, que
  // parece redundante y no lo es—. Sin eso, una fila borrada no aparecía en
  // `known`, el barrido la daba por ausente y `mirrorMessage` —que busca por
  // `chatwootMessageId` y tampoco ve las borradas— creaba **una segunda fila con
  // el mismo id de Chatwoot**. Medido: borrando en suave el mensaje 60, la
  // siguiente pasada dejaba dos filas con ese id.
  //
  // Resucitar lo que alguien borró a mano es otra discusión, y no es de aquí:
  // esto solo se asegura de no duplicar.
  const mirrored = await client.query({
    chatMessages: {
      __args: {
        filter: {
          and: [
            { chatConversationId: { eq: chatConversationId } },
            {
              or: [
                { deletedAt: { is: 'NULL' } },
                { deletedAt: { is: 'NOT_NULL' } },
              ],
            },
          ],
        },
        orderBy: [{ chatwootMessageId: 'DescNullsLast' as const }],
        first: 500,
      },
      edges: { node: { chatwootMessageId: true } },
    },
  });

  const known = new Set(
    (
      (mirrored.chatMessages?.edges ?? []) as {
        node?: { chatwootMessageId?: number | null };
      }[]
    )
      .map((edge) => edge.node?.chatwootMessageId)
      .filter((id): id is number => typeof id === 'number'),
  );

  let created = 0;
  let before: number | undefined;
  let restante = BACKFILL_LIMIT_PER_CONVERSATION;

  for (let page = 0; page < pages && restante > 0; page += 1) {
    const query = before === undefined ? '' : `?before=${before}`;
    const response = await callChatwoot<{ payload?: RemoteMessage[] }>(
      ctx.session.baseUrl,
      ctx.token,
      'GET',
      ctx.session.account(`/conversations/${displayId}/messages${query}`),
    );

    if (!response.ok) break;

    const remote = (response.data?.payload ?? []).filter(
      (message): message is RemoteMessage & { id: number } =>
        typeof message.id === 'number',
    );

    if (remote.length === 0) break;

    for (const message of remote) {
      if (restante <= 0) break;
      if (known.has(message.id)) continue;

      const result = await mirrorMessage(
        client,
        toWebhookShape(message),
        chatConversationId,
      );

      if (!result?.created) continue;

      created += 1;
      restante -= 1;

      await writeDeliveryStatus(client, result.id, message);
    }

    // La ÚNICA parada por contenido: Chatwoot devolvió una página incompleta, o
    // sea que no le quedan mensajes más atrás. Lo demás lo acota `BACKFILL_PAGES`.
    //
    // Aquí hubo un suelo —«no bajar del mensaje más viejo que el espejo dice
    // tener»— y estaba mal por la misma razón que el atajo del cursor que ya se
    // retiró de este fichero: **daba por sabido lo que no se sabe.** El suelo
    // asume que lo más viejo del espejo es lo más viejo de la conversación, y
    // eso es falso justo cuando lo que se perdió es el principio.
    //
    // Medido: la conversación 4 tenía en Chatwoot los ids 25…72 y en el espejo
    // 26…72. Chatwoot sirve los veinte **más cercanos** por debajo del cursor,
    // así que con veintiún mensajes por debajo de 46 la página devolvía 26…45 y
    // el 25 se quedaba fuera; el suelo (26) cortaba ahí y ese mensaje no volvía
    // nunca, pasada tras pasada, con el barrido informando «0 repuestos».
    if (remote.length < CHATWOOT_MESSAGE_PAGE_SIZE) break;

    before = Math.min(...remote.map((message) => message.id));
  }

  return created;
};

/**
 * El estado de entrega real del mensaje recién repuesto.
 *
 * El espejado pone `SENT` al crear un saliente, porque es el valor por defecto
 * de Chatwoot y el webhook no trae más. Aquí sí se sabe —viene en el mismo
 * payload— y hay que escribirlo: un mensaje viejo repuesto no volvería a pasar
 * por el barrido de entrega, que solo mira los que están en null.
 */
const writeDeliveryStatus = async (
  client: CoreApiClient,
  rowId: string,
  message: RemoteMessage & { id: number },
): Promise<void> => {
  // Se le pasan los dos campos que lee, y no el mensaje entero: la forma REST
  // tipa `message_type` como número y la del webhook como cadena, así que el
  // objeto de aquí —que admite las dos— no encaja en ninguna de las dos firmas.
  const delivery = deliveryFieldsOf({
    status: message.status,
    content_attributes: {
      external_error: message.content_attributes?.external_error ?? null,
    },
  });

  if (delivery.deliveryStatus === null) return;

  await client.mutation({
    updateChatMessage: {
      __args: {
        id: rowId,
        data: delivery as unknown as Record<string, unknown>,
      },
      id: true,
    },
  });
};

/**
 * Recorre las conversaciones de Chatwoot y repone lo que falte.
 *
 * Devuelve números, no booleanos, porque esto lo lee una persona en el resultado
 * del cron: «revisadas 40, creadas 0, mensajes repuestos 0» es una pasada sana, y
 * cualquier cosa distinta de cero en `repuestos` significa que un webhook se
 * perdió y conviene mirar por qué.
 */
type Counters = {
  conversationsCreated: number;
  messagesBackfilled: number;
  failed: number;
};

/** Una conversación del listado: se repone si falta y se le rellenan los huecos. */
const sweepOne = async (
  ctx: OperationContext,
  client: CoreApiClient,
  conversation: RemoteConversation,
  row: MirrorRow | undefined,
  inboxNames: Map<number, string>,
  counters: Counters,
): Promise<void> => {
  const displayId = conversation.id as number;
  const lastMessage = conversation.messages?.[0];
  const payload: ChatwootWebhookEvent = lastMessage
    ? toWebhookShape(lastMessage)
    : { created_at: conversation.last_activity_at };

  const chatConversationId = await mirrorConversation(
    client,
    ctx,
    payload,
    conversation,
    // La bandeja se reconstruye a mano, y hace falta: el listado no anida el
    // objeto `inbox`, solo su id, y el canal lo mete en `meta.channel` en vez de
    // en la raíz como el webhook.
    //
    // Pasar solo el id —como estaba— dejaba la conversación repuesta sin canal,
    // sin nombre de bandeja y con el título a medias («Daniel S. Rojas» en vez
    // de «Daniel S. Rojas · WhatsApp Twilio»). Medido reponiendo una de verdad.
    //
    // El nombre sale del espejo, que `reconcileInboxes` acaba de poner al día en
    // esta misma pasada del cron.
    conversation.inbox_id
      ? {
          id: conversation.inbox_id,
          name: inboxNames.get(conversation.inbox_id),
          channel_type: conversation.meta?.channel,
        }
      : undefined,
    lastMessage ? previewOf(toWebhookShape(lastMessage)) : null,
  );

  // Borrada en el CRM: se respeta (#29). El relleno no resucita lo que alguien
  // quitó a mano, igual que ya contaba las filas borradas como conocidas.
  if (chatConversationId === CONVERSATION_DELETED || !chatConversationId) return;

  if (!row) counters.conversationsCreated += 1;

  counters.messagesBackfilled += await backfillMessagesOf(
    ctx,
    client,
    displayId,
    chatConversationId,
  );
};

/** Cuántas conversaciones del espejo se confirman contra Chatwoot en cada pasada. */
const CONFIRM_BUDGET = 25;

/** Dónde se guarda por dónde va la confirmación. Por parámetro, para probarlo sin runtime. */
export type CursorStore = {
  read: () => Promise<number>;
  write: (value: number) => Promise<void>;
};

const kvCursor: CursorStore = {
  read: async () =>
    (await kv.get<number>(missingConversationsCursorKey, { scope: 'WORKSPACE' })) ?? 0,
  write: async (value) => {
    await kv.set(missingConversationsCursorKey, value, { scope: 'WORKSPACE' });
  },
};

export type MissingConversations = {
  /** Preguntadas una por una a Chatwoot, y vivas. */
  confirmed: number;
  /** Marcadas como «ya no está» en esta pasada. */
  gone: number;
  /** Estaban marcadas y Chatwoot sí las tiene: vuelven. */
  restored: number;
  /** Chatwoot contestó algo que no es ni sí ni 404: se dejan como estaban. */
  confirmFailed: number;
  skipped?: string;
};

/**
 * Lo que un 404 significa depende de quién pregunta. En Chatwoot, un agente solo
 * ve las conversaciones de sus bandejas (`permission_filter_service.rb`,
 * `conversation_policy.rb`), así que con un token que no fuera administrador «no
 * existe» y «no la podés ver» serían la misma respuesta, y esta pasada apagaría
 * conversaciones vivas. Una consulta por pasada lo descarta.
 */
const sharedTokenIsAdmin = async (ctx: OperationContext): Promise<boolean> => {
  const profile = await callChatwoot<{ accounts?: { id?: number; role?: string }[] }>(
    ctx.session.baseUrl,
    ctx.token,
    'GET',
    '/api/v1/profile',
  );

  if (!profile.ok) return false;

  const account = (profile.data?.accounts ?? []).find(
    (entry) => Number(entry.id) === Number(ctx.session.accountId),
  );

  return account?.role === 'administrator';
};

/**
 * Las conversaciones que el espejo tiene y Chatwoot ya no (#33).
 *
 * POR QUÉ NO BASTA CON EL LISTADO
 * El barrido de arriba ve cuatro páginas de conversaciones, las más recientes.
 * «No salió en el listado» condenaría a todas las demás, así que el listado solo
 * sirve para saltarse las que ya se vieron vivas. El resto se confirma **una por
 * una**, y solo un 404 de la conversación concreta la da por perdida: un 403, un
 * 429, un 500 o un corte la dejan como estaba.
 *
 * Y Chatwoot no avisa de un borrado por webhook: `ALLOWED_WEBHOOK_EVENTS` no
 * trae ninguno (#63). Preguntar es la única manera.
 *
 * MARCAR, NO BORRAR
 * Como las bandejas (`reconcileInboxes`): el hilo espejado se sigue leyendo, y la
 * bandeja cierra el composer en vez de dejar escribir hasta el 404. Si la marca
 * sobra, la cura el siguiente evento de esa conversación (`mirror-conversation`).
 *
 * DE A POCAS
 * `CONFIRM_BUDGET` por pasada, con un cursor en el key-value que da la vuelta al
 * llegar al final. Sin escribir nada en las filas que están bien: cada escritura
 * de más es una entrada vacía en el historial del registro.
 */
export const reconcileMissingConversations = async (
  ctx: OperationContext,
  client: CoreApiClient,
  seen: Set<number>,
  cursor: CursorStore = kvCursor,
): Promise<MissingConversations> => {
  const result: MissingConversations = { confirmed: 0, gone: 0, restored: 0, confirmFailed: 0 };

  if (!(await sharedTokenIsAdmin(ctx))) {
    return { ...result, skipped: 'el token compartido no es administrador de la cuenta' };
  }

  const from = await cursor.read();
  const candidates = await client.query({
    chatConversations: {
      __args: {
        filter: { chatwootConversationId: { gt: from } },
        orderBy: [{ chatwootConversationId: 'AscNullsLast' as const }],
        first: CONFIRM_BUDGET,
      },
      edges: { node: { id: true, chatwootConversationId: true, isLive: true } },
    },
  });

  const rows = ((candidates.chatConversations?.edges ?? []) as {
    node?: { id: string; chatwootConversationId?: number | null; isLive?: boolean | null };
  }[])
    .map((edge) => edge.node)
    .filter(
      (node): node is { id: string; chatwootConversationId: number; isLive?: boolean | null } =>
        typeof node?.chatwootConversationId === 'number',
    );

  const setLive = (id: string, isLive: boolean) =>
    client.mutation({ updateChatConversation: { __args: { id, data: { isLive } }, id: true } });

  for (const row of rows) {
    // Vista viva en el listado de esta misma pasada: ya se sabe, y el espejado
    // de arriba acaba de curarle la marca si la tenía.
    if (seen.has(row.chatwootConversationId)) continue;

    const response = await callChatwoot(
      ctx.session.baseUrl,
      ctx.token,
      'GET',
      ctx.session.account(`/conversations/${row.chatwootConversationId}`),
    );

    if (response.ok) {
      result.confirmed += 1;

      if (row.isLive === false) {
        await setLive(row.id, true);
        result.restored += 1;
      }

      continue;
    }

    if (response.status === 404) {
      if (row.isLive !== false) {
        await setLive(row.id, false);
        result.gone += 1;
      }

      continue;
    }

    result.confirmFailed += 1;
  }

  // Con una página llena se sigue desde la última; con una corta se llegó al
  // final, y la próxima pasada empieza otra vez desde el principio.
  const last = rows[rows.length - 1]?.chatwootConversationId;

  await cursor.write(rows.length < CONFIRM_BUDGET || typeof last !== 'number' ? 0 : last);

  return result;
};

export const reconcileConversations = async (ctx: OperationContext) => {
  const client = new CoreApiClient();

  // Los nombres de bandeja: una vez para todo el barrido, no una por página.
  // Cambian cuando alguien los edita en Chatwoot, que es raro comparado con el
  // ritmo de esto, y `reconcileInboxes` acaba de ponerlos al día en esta misma
  // pasada del cron.
  const inboxes = await client.query({
    chatInboxes: {
      __args: { first: 200 },
      edges: { node: { chatwootInboxId: true, name: true } },
    },
  });

  const inboxNames = new Map<number, string>();

  for (const edge of (inboxes.chatInboxes?.edges ?? []) as {
    node?: { chatwootInboxId?: number | null; name?: string | null };
  }[]) {
    const id = edge.node?.chatwootInboxId;

    if (typeof id === 'number' && edge.node?.name) {
      inboxNames.set(id, edge.node.name);
    }
  }

  let checked = 0;
  /** Los ids que el listado trajo en esta pasada: esas, se sabe que siguen vivas. */
  const seen = new Set<number>();
  const counters: Counters = {
    conversationsCreated: 0,
    messagesBackfilled: 0,
    failed: 0,
  };

  for (let page = 1; page <= SWEEP_PAGES; page += 1) {
    const response = await callChatwoot<{
      data?: { payload?: RemoteConversation[] };
    }>(
      ctx.session.baseUrl,
      ctx.token,
      'GET',
      ctx.session.account(`/conversations?status=all&page=${page}`),
    );

    if (!response.ok) break;

    const remote = (response.data?.data?.payload ?? []).filter(
      (conversation) => typeof conversation.id === 'number',
    );

    // La única parada por contenido, junto al tope de páginas.
    //
    // NO se compara contra un tamaño de página fijo: en Chatwoot son 25 **por
    // defecto**, pero sale de `CONVERSATION_RESULTS_PER_PAGE`
    // (`conversation_finder.rb:226`). Con el 25 escrito a mano —como estaba—,
    // bajarlo a 20 habría hecho que el barrido cortara tras la primera página
    // para siempre y sin decir nada. El precio de mirarlo así es una petición de
    // más cuando el total es múltiplo exacto del tamaño de página.
    if (remote.length === 0) break;

    checked += remote.length;

    for (const conversation of remote) seen.add(conversation.id as number);

    // Una sola consulta para toda la página, en vez de una por conversación.
    const mirrored = await client.query({
      chatConversations: {
        __args: {
          filter: {
            chatwootConversationId: {
              in: remote.map((conversation) => conversation.id as number),
            },
          },
          first: remote.length,
        },
        edges: { node: { id: true, chatwootConversationId: true } },
      },
    });

    const byDisplayId = new Map<number, MirrorRow>();

    for (const edge of (mirrored.chatConversations?.edges ?? []) as {
      node?: MirrorRow;
    }[]) {
      const id = edge.node?.chatwootConversationId;

      if (typeof id === 'number' && edge.node) byDisplayId.set(id, edge.node);
    }

    for (const conversation of remote) {
      // Una conversación que falla no puede llevarse por delante a las demás.
      // Mismo criterio que `resolveAssigneeMemberId`: fallo blando, porque lo
      // que importa es que el barrido **termine**. Si abortara en la tercera de
      // cien, las noventa y siete restantes se quedarían sin reponer y el cron
      // diría que falló sin decir cuántas alcanzó.
      try {
        await sweepOne(
          ctx,
          client,
          conversation,
          byDisplayId.get(conversation.id as number),
          inboxNames,
          counters,
        );
      } catch {
        counters.failed += 1;
      }
    }
  }

  // Después del barrido y no antes: así las conversaciones que acaba de ver vivas
  // no se preguntan dos veces. Si la pasada de ausencias falla, el barrido que ya
  // se hizo no se pierde.
  const missing = await reconcileMissingConversations(ctx, client, seen).catch(
    (error: unknown): MissingConversations => ({
      confirmed: 0,
      gone: 0,
      restored: 0,
      confirmFailed: 0,
      skipped: error instanceof Error ? error.message.slice(0, 200) : 'falló la confirmación',
    }),
  );

  return { checked, ...counters, ...missing };
};
