import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  type InboxRow,
  identifierFor,
  normalizeChannelType,
  providerFor,
} from 'src/shared/channel';

import { createUnlessRaced, includingDeleted } from '../chatwoot-webhook/mirror-shared';
import { onlyChanged } from '../chatwoot-webhook/diff';
import type { ChannelType } from '../chatwoot-webhook/enums';
import {
  OUTBOUND_MESSAGE_TYPES,
  type ChatwootRestMessage,
  deliveryFieldsOf,
} from './delivery';
import { type OperationContext, listLabels, listTeams } from './operations';
import { callChatwoot } from './client';

// Pone al día los catálogos que el webhook no puede mantener.
//
// POR QUÉ HACE FALTA
// Las bandejas **no se pueden espejar por webhook**: el payload de
// `inbox_created` / `inbox_updated` de Chatwoot no incluye ni `id` ni `name`
// (`app/presenters/inbox/event_data_presenter.rb` produce diecisiete claves de
// configuración y ninguna de esas dos). Así que el receptor solo puede crear
// esbozos con lo que anida un evento de mensaje, y quedan cosas fuera:
//
//   · el nombre, hasta que llegue un mensaje por esa bandeja
//   · el teléfono, que no viaja en ningún evento
//   · el canal real de un `Channel::TwilioSms`, que sirve SMS y WhatsApp y solo
//     se distingue por `medium`, que tampoco viaja
//   · las bandejas sin tráfico, que simplemente no existen para el espejo
//
// `GET /inboxes` sí trae las cuatro cosas. Las etiquetas y los equipos van por el
// mismo camino, por coherencia y porque su webhook tampoco existe.

// Una lista blanca, no el objeto entero: ver `InboxRow` en shared/channel.ts —la
// respuesta trae secretos de administrador que no tienen nada que hacer aquí—.
type ChatwootInboxRow = InboxRow & {
  id?: number;
  name?: string;
};

export const payloadOf = <T>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];

  const wrapped = (data as { payload?: T[] } | undefined)?.payload;

  return Array.isArray(wrapped) ? wrapped : [];
};

/**
 * `Channel::TwilioSms` sirve SMS **y** WhatsApp, y lo único que los distingue es
 * `medium`. En el webhook ese campo no viaja, así que el receptor asume SMS y
 * acierta la mayoría de las veces; aquí sí viaja, y es la única forma de
 * corregir una bandeja de WhatsApp mal clasificada.
 */
const channelFor = (row: ChatwootInboxRow): ChannelType => {
  if (row.medium === 'whatsapp') return 'WHATSAPP';

  return normalizeChannelType(row.channel_type);
};

/**
 * Que cada agente de la cuenta esté en cada bandeja viva.
 *
 * Es la red de seguridad de #76. El alta desde los ajustes ya añade a los
 * agentes al crear la bandeja, pero eso no cubre las que se conectan **desde el
 * panel de Chatwoot** —Instagram, Facebook, WhatsApp Cloud, email—, que nunca
 * pasan por `createInbox`, ni las bandejas anteriores a un miembro nuevo.
 *
 * Un agente que no es miembro de la bandeja recibe un 401 al responder
 * (`app/policies/conversation_policy.rb`), y el mensaje ni siquiera llega a
 * crearse en Chatwoot.
 *
 * Una consulta por bandeja cada quince minutos. Si algo falla, se deja como
 * está y lo intenta el barrido siguiente.
 */
export const ensureInboxMembers = async (
  ctx: OperationContext,
  rows: ChatwootInboxRow[],
): Promise<number> => {
  const agents = await callChatwoot(
    ctx.session.baseUrl,
    ctx.token,
    'GET',
    ctx.session.account('/agents'),
  );

  if (!agents.ok) return 0;

  // Solo los agentes: un administrador ya ve todo sin ser miembro, y añadirlo
  // solo lo metería en la lista de asignables de cada bandeja.
  const userIds = payloadOf<{ id?: number; role?: string }>(agents.data)
    .filter((agent) => agent.role !== 'administrator')
    .map((agent) => agent.id)
    .filter((id): id is number => typeof id === 'number');

  if (userIds.length === 0) return 0;

  let added = 0;

  for (const row of rows) {
    if (!row.id) continue;

    const members = await callChatwoot(
      ctx.session.baseUrl,
      ctx.token,
      'GET',
      ctx.session.account(`/inbox_members/${row.id}`),
    );

    if (!members.ok) continue;

    const present = new Set(
      payloadOf<{ id?: number }>(members.data).map((member) => member.id),
    );
    const missing = userIds.filter((id) => !present.has(id));

    if (missing.length === 0) continue;

    // Uno solo con todos los que faltan: Chatwoot resta los que ya están
    // (`agents_to_be_added_ids`), así que repetir no duplica nada.
    const response = await callChatwoot(
      ctx.session.baseUrl,
      ctx.token,
      'POST',
      ctx.session.account('/inbox_members'),
      { inbox_id: row.id, user_ids: missing },
    );

    if (response.ok) added += missing.length;
  }

  return added;
};

export const reconcileInboxes = async (ctx: OperationContext) => {
  const response = await callChatwoot(
    ctx.session.baseUrl,
    ctx.token,
    'GET',
    ctx.session.account('/inboxes'),
  );

  if (!response.ok) return { checked: 0, updated: 0, deactivated: 0, membersAdded: 0 };

  const rows = payloadOf<ChatwootInboxRow>(response.data);
  const client = new CoreApiClient();

  const existing = await client.query({
    chatInboxes: {
      // Con las borradas: una fila borrada en el CRM se respeta (#29) y no se
      // recrea; sin pedirlas, «no está» y «está borrada» se ven igual y el
      // create choca con el índice único cada quince minutos.
      __args: { first: 200, filter: includingDeleted },
      edges: {
        node: {
          id: true,
          deletedAt: true,
          chatwootInboxId: true,
          name: true,
          channelType: true,
          phoneNumber: true,
          provider: true,
          identifier: true,
          isActive: true,
        },
      },
    },
  });

  const mirrored = new Map<number, any>();

  for (const edge of existing.chatInboxes?.edges ?? []) {
    const node = edge.node as any;

    if (typeof node.chatwootInboxId === 'number') {
      mirrored.set(node.chatwootInboxId, node);
    }
  }

  let updated = 0;

  for (const row of rows) {
    if (!row.id) continue;

    const desired = {
      name: row.name?.trim() ?? `Bandeja ${row.id}`,
      channelType: channelFor(row),
      // Twilio guarda el de WhatsApp como `whatsapp:+1762…`; el prefijo sobra.
      phoneNumber: row.phone_number?.replace(/^whatsapp:/, '') ?? null,
      // Para la tabla «Canales»: sin esto, Twilio y Meta se ven iguales.
      provider: providerFor(row),
      identifier: identifierFor(row),
      isActive: true,
    };

    const node = mirrored.get(row.id);

    // Borrada en el CRM: se respeta (#29). Ni se recrea ni se actualiza.
    if (node?.deletedAt) continue;

    if (!node) {
      // Un webhook pudo crearla entre la lectura y esta inserción. No hay nada
      // que releer —el barrido siguiente la verá al día—; solo que no falle.
      await createUnlessRaced(
        () =>
          client.mutation({
            createChatInbox: {
              __args: { data: { chatwootInboxId: row.id, ...desired } },
              id: true,
            },
          }),
        async () => null,
      );
      updated += 1;
      continue;
    }

    const changes = onlyChanged(desired, node);

    if (Object.keys(changes).length === 0) continue;

    await client.mutation({
      updateChatInbox: { __args: { id: node.id, data: changes }, id: true },
    });
    updated += 1;
  }

  // Lo que ya no está en Chatwoot se apaga, no se borra: las conversaciones
  // viejas siguen apuntando a su bandeja y el historial se lee igual.
  const live = new Set(rows.map((row) => row.id));
  let deactivated = 0;

  for (const [chatwootInboxId, node] of mirrored) {
    if (live.has(chatwootInboxId) || node.isActive === false || node.deletedAt) continue;

    await client.mutation({
      updateChatInbox: {
        __args: { id: node.id, data: { isActive: false } },
        id: true,
      },
    });
    deactivated += 1;
  }

  const membersAdded = await ensureInboxMembers(ctx, rows);

  return { checked: rows.length, updated, deactivated, membersAdded };
};

export type ChatwootLabelRow = {
  id?: number;
  title?: string;
  color?: string;
  description?: string;
};

export const reconcileLabels = async (ctx: OperationContext) => {
  const response = await listLabels(ctx);

  if (!('ok' in response) || !response.ok) return { checked: 0, updated: 0, deactivated: 0 };

  return syncLabelCatalog(
    new CoreApiClient(),
    payloadOf<ChatwootLabelRow>((response as { data?: unknown }).data),
  );
};

/**
 * El catálogo de Chatwoot, en el espejo: crea lo nuevo, actualiza lo que cambió
 * y **apaga** lo que ya no está. Apagar y no borrar, como las bandejas: las
 * conversaciones viejas siguen llevando el nombre, y una etiqueta que vuelve a
 * aparecer se enciende sola.
 *
 * Una respuesta vacía no apaga nada: con todo el catálogo borrado de golpe es
 * mucho más probable un fallo de Chatwoot que una decisión, y apagarlo dejaría
 * la tabla vacía hasta el barrido siguiente.
 */
export const syncLabelCatalog = async (client: CoreApiClient, rows: ChatwootLabelRow[]) => {
  const existing = await client.query({
    chatLabels: {
      // Con las borradas: una fila borrada en el CRM se respeta (#29) y no se
      // recrea; sin pedirlas, «no está» y «está borrada» se ven igual y el
      // create choca con el índice único cada quince minutos.
      __args: { first: 200, filter: includingDeleted },
      edges: {
        node: {
          id: true,
          deletedAt: true,
          chatwootLabelId: true,
          title: true,
          color: true,
          description: true,
          isActive: true,
        },
      },
    },
  });

  const mirrored = new Map<number, any>();

  for (const edge of existing.chatLabels?.edges ?? []) {
    const node = edge.node as any;

    if (typeof node.chatwootLabelId === 'number') {
      mirrored.set(node.chatwootLabelId, node);
    }
  }

  let updated = 0;

  for (const row of rows) {
    if (!row.id || !row.title) continue;

    const desired = {
      title: row.title,
      color: row.color ?? null,
      description: row.description ?? null,
      isActive: true,
    };

    const node = mirrored.get(row.id);

    // Borrada en el CRM: se respeta (#29). Ni se recrea ni se actualiza.
    if (node?.deletedAt) continue;

    if (!node) {
      // Un webhook pudo crearla entre la lectura y esta inserción. No hay nada
      // que releer —el barrido siguiente la verá al día—; solo que no falle.
      await createUnlessRaced(
        () =>
          client.mutation({
            createChatLabel: {
              __args: { data: { chatwootLabelId: row.id, ...desired } },
              id: true,
            },
          }),
        async () => null,
      );
      updated += 1;
      continue;
    }

    const changes = onlyChanged(desired, node);

    if (Object.keys(changes).length === 0) continue;

    await client.mutation({
      updateChatLabel: { __args: { id: node.id, data: changes }, id: true },
    });
    updated += 1;
  }

  const live = new Set(rows.map((row) => row.id));
  let deactivated = 0;

  if (live.size > 0) {
    for (const [chatwootLabelId, node] of mirrored) {
      if (live.has(chatwootLabelId) || node.isActive === false || node.deletedAt) continue;

      await client.mutation({
        updateChatLabel: { __args: { id: node.id, data: { isActive: false } }, id: true },
      });
      deactivated += 1;
    }
  }

  return { checked: rows.length, updated, deactivated };
};

export const reconcileTeams = async (ctx: OperationContext) => {
  const response = await listTeams(ctx);

  if (!('ok' in response) || !response.ok) return { checked: 0, updated: 0 };

  const rows = payloadOf<{
    id?: number;
    name?: string;
    allow_auto_assign?: boolean;
  }>((response as { data?: unknown }).data);

  const client = new CoreApiClient();
  const existing = await client.query({
    chatTeams: {
      // Con las borradas: una fila borrada en el CRM se respeta (#29) y no se
      // recrea; sin pedirlas, «no está» y «está borrada» se ven igual y el
      // create choca con el índice único cada quince minutos.
      __args: { first: 200, filter: includingDeleted },
      edges: {
        node: {
          id: true,
          deletedAt: true,
          chatwootTeamId: true,
          name: true,
          allowAutoAssign: true,
        },
      },
    },
  });

  const mirrored = new Map<number, any>();

  for (const edge of existing.chatTeams?.edges ?? []) {
    const node = edge.node as any;

    if (typeof node.chatwootTeamId === 'number') {
      mirrored.set(node.chatwootTeamId, node);
    }
  }

  let updated = 0;

  for (const row of rows) {
    if (!row.id || !row.name) continue;

    const desired = {
      name: row.name,
      allowAutoAssign: row.allow_auto_assign === true,
    };

    const node = mirrored.get(row.id);

    // Borrada en el CRM: se respeta (#29). Ni se recrea ni se actualiza.
    if (node?.deletedAt) continue;

    if (!node) {
      // Un webhook pudo crearla entre la lectura y esta inserción. No hay nada
      // que releer —el barrido siguiente la verá al día—; solo que no falle.
      await createUnlessRaced(
        () =>
          client.mutation({
            createChatTeam: {
              __args: { data: { chatwootTeamId: row.id, ...desired } },
              id: true,
            },
          }),
        async () => null,
      );
      updated += 1;
      continue;
    }

    const changes = onlyChanged(desired, node);

    if (Object.keys(changes).length === 0) continue;

    await client.mutation({
      updateChatTeam: { __args: { id: node.id, data: changes }, id: true },
    });
    updated += 1;
  }

  return { checked: rows.length, updated };
};

/**
 * El suelo del estado de entrega.
 *
 * El camino rápido es el webhook: un `message_updated` que no cambia nada de lo
 * que el espejo guarda dispara la lectura por REST (`delivery.ts`). Ese camino
 * cubre lo que pasa de ahora en adelante y **deja dos huecos**:
 *
 *   · la historia anterior a que existiera el código, que se queda en null para
 *     siempre porque sus cambios de estado ya ocurrieron
 *   · los webhooks que no llegan, que no es una hipótesis: `latencia-espejo.mjs`
 *     midió 2 de 14 mensajes apareciendo fuera de plazo
 *
 * Así que este barrido hace el mismo papel que la relectura forzada de sesenta
 * segundos hace para el latido de la bandeja: la señal es buena y aun así no se
 * le confía el cien por cien.
 *
 * Va con tope por ejecución porque la primera pasada tiene toda la historia por
 * delante, y un cron de quince minutos no es sitio para una pasada de veinte.
 */
const DELIVERY_SWEEP_LIMIT = 100;

/** La fila que el barrido de entrega lee y compara. */
type PendingDeliveryRow = {
  id: string;
  chatwootMessageId?: number | null;
  deliveryStatus?: string | null;
  externalError?: string | null;
  chatConversation?: { chatwootConversationId?: number | null } | null;
};

export const reconcileDelivery = async (ctx: OperationContext) => {
  const client = new CoreApiClient();

  const pending = await client.query({
    chatMessages: {
      __args: {
        filter: {
          deliveryStatus: { is: 'NULL' },
          messageType: { in: ['OUTGOING', 'TEMPLATE'] },
        },
        orderBy: [{ sentAt: 'DescNullsLast' as const }],
        first: DELIVERY_SWEEP_LIMIT,
      },
      edges: {
        node: {
          id: true,
          chatwootMessageId: true,
          // Los dos campos que se escriben, para que `onlyChanged` compare
          // contra algo y no contra `undefined`.
          deliveryStatus: true,
          externalError: true,
          chatConversation: { chatwootConversationId: true },
        },
      },
    },
  });

  // El tipo de `edges` se declara en vez de dejarlo inferir, y no es manía: el
  // cliente generado solo existe DESPUÉS de aplicar la app, así que la primera vez
  // que se despliega en un workspace virgen —CI, siempre— `tsc` corre contra el
  // paquete genérico de npm y estos parámetros quedan implícitamente `any`.
  // Declararlos rompe ese círculo. Ver ESQUEMA §9.
  const edges = (pending.chatMessages?.edges ?? []) as {
    node?: PendingDeliveryRow;
  }[];

  const nodes = edges
    .map((edge) => edge.node)
    .filter((node): node is PendingDeliveryRow => !!node?.chatwootMessageId);

  if (nodes.length === 0) return { checked: 0, updated: 0 };

  // Se agrupa por conversación porque Chatwoot solo sabe listar mensajes de una
  // conversación: una llamada por conversación en vez de una por mensaje.
  const byConversation = new Map<number, typeof nodes>();

  for (const node of nodes) {
    const displayId = node?.chatConversation?.chatwootConversationId;

    if (!displayId) continue;

    byConversation.set(displayId, [...(byConversation.get(displayId) ?? []), node]);
  }

  let updated = 0;

  for (const [displayId, group] of byConversation) {
    // Sin cursores, que es la ventana de veinte más reciente. Los mensajes más
    // viejos que eso los recogerá otra pasada cuando dejen de estar en null…
    // o no, y entonces se quedan sin marca, que es honesto: nadie mira el tic de
    // un mensaje de hace tres semanas.
    const result = await callChatwoot<{ payload?: ChatwootRestMessage[] }>(
      ctx.session.baseUrl,
      ctx.token,
      'GET',
      ctx.session.account(`/conversations/${displayId}/messages`),
    );

    if (!result.ok) continue;

    const remote = new Map(
      (result.data?.payload ?? [])
        .filter((message) => OUTBOUND_MESSAGE_TYPES.has(Number(message.message_type)))
        .map((message) => [message.id, message]),
    );

    for (const node of group) {
      const message = remote.get(node?.chatwootMessageId ?? undefined);

      if (!message || !node) continue;

      const changes = onlyChanged(
        deliveryFieldsOf(message) as unknown as Record<string, unknown>,
        node as unknown as Record<string, unknown>,
      );

      if (Object.keys(changes).length === 0) continue;

      await client.mutation({
        updateChatMessage: { __args: { id: node.id, data: changes }, id: true },
      });
      updated += 1;
    }
  }

  return { checked: nodes.length, updated };
};
