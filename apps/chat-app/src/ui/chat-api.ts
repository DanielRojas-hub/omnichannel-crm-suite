import { CoreApiClient } from 'twenty-client-sdk/core';
import { t } from 'twenty-sdk/front-component';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { RestApiClient } from 'twenty-client-sdk/rest';

import {
  CONVERSATION_RECORD_PAGE_LAYOUT,
  INBOX_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  TWENTY_ATTACHMENT_OBJECT,
} from 'src/constants/universal-identifiers';

import { pickPageLayoutId, pickTabId } from './conversation-ops';
import { type ConversationQuery, filterFor } from './conversation-filter';
import { contentSearchTerm, conversationIdsOf } from './content-search';
import { type CustomerMatches, customerSearchOf } from './customer-search';
import type { NextNotice } from './notices';

import type {
  Agent,
  Attachment,
  Conversation,
  LabelDefinition,
  Message,
  PersonHit,
  SortOption,
  WhatsappTemplate,
} from './chat-types';

export type { ConversationQuery } from './conversation-filter';

// Acceso a datos de la bandeja.
//
// SE USA GRAPHQL, NO REST, Y HAY UN MOTIVO CONCRETO
// El parser de filtros de la API REST solo conoce estos comparadores:
// `eq, neq, in, containsAny, is, gt, gte, lt, lte, startsWith, endsWith, like,
// ilike`. Un campo ARRAY como `labels` solo acepta `containsIlike`, que no está
// en esa lista: los dos niveles de validación no se ponen de acuerdo y filtrar
// por etiqueta desde REST devuelve 400. Por GraphQL funciona.
//
// De paso GraphQL trae las relaciones —bandeja, contacto— en la misma consulta,
// en vez de una petición por fila.

export const CONVERSATION_PAGE_SIZE = 30;
export const MESSAGE_WINDOW = 50;

const CONVERSATION_FIELDS = {
  id: true,
  title: true,
  contactName: true,
  channel: true,
  inboxName: true,
  status: true,
  priority: true,
  labels: true,
  unreadCount: true,
  agentLastSeenAt: true,
  lastMessageAt: true,
  lastMessagePreview: true,
  lastMessageIsOutgoing: true,
  waitingSince: true,
  snoozedUntil: true,
  slaState: true,
  slaDueAt: true,
  // El resumen viaja con la lista y no en una consulta aparte al seleccionar:
  // son ~30 filas por carga y el coste medido del puente es por **nodo**
  // (~4.5 ms, ADR-0001), no por byte de un campo que ya viene en un nodo que se
  // pide igualmente. Una consulta más al abrir cada conversación sí se notaría.
  aiSummary: true,
  suggestedLabels: true,
  canReply: true,
  isLive: true,
  chatwootConversationId: true,
  displayId: true,
  assigneeName: true,
  assigneeMemberId: true,
  personId: true,
  chatContactId: true,
  // La columna de la relación, no el nodo: sale gratis en la misma fila y es lo
  // que filtra las plantillas de WhatsApp que ofrece el selector del composer.
  chatInboxId: true,
  // El canal normalizado vive en la bandeja, no en la conversación (#31). Viene
  // por la relación en la misma consulta: es un nodo más por fila, no una
  // petición más.
  chatInbox: { channelType: true },
  // Ídem el equipo: el selector necesita el id de Chatwoot para mostrar el
  // valor actual, y solo lo tiene el espejo del equipo (#16).
  chatTeam: { chatwootTeamId: true },
} as const;

const orderByFor = (sort: SortOption) => {
  switch (sort) {
    case 'lastActivityAsc':
      return [{ lastMessageAt: 'AscNullsLast' as const }];
    case 'createdDesc':
      return [{ createdAt: 'DescNullsLast' as const }];
    case 'createdAsc':
      return [{ createdAt: 'AscNullsLast' as const }];
    case 'waitingLongest':
      // El que lleva más tiempo esperando primero: es la cola de trabajo real.
      return [{ waitingSince: 'AscNullsLast' as const }];
    case 'unread':
      return [
        { unreadCount: 'DescNullsLast' as const },
        { lastMessageAt: 'DescNullsLast' as const },
      ];
    default:
      return [{ lastMessageAt: 'DescNullsLast' as const }];
  }
};

/**
 * Los nodos de una conexión, con su forma declarada.
 *
 * No se deja inferir, y no es manía: el cliente tipado solo existe DESPUÉS de
 * aplicar la app, así que la primera vez que se despliega en un workspace virgen
 * —CI, siempre— `tsc` corre contra el paquete genérico de npm y el parámetro del
 * `map` queda implícitamente `any`. Declararlo rompe ese círculo. Ver ESQUEMA §9.
 *
 * Vive aquí, en un solo sitio, en vez de repetir el mismo `as` en cada consulta.
 */
const nodesOf = <T>(
  connection: { edges?: unknown } | null | undefined,
): T[] => ((connection?.edges ?? []) as { node: T }[]).map((edge) => edge.node);

/**
 * Las conversaciones con algún mensaje que contiene `term` (#13).
 *
 * Como Chatwoot, sobre los mensajes entrantes y salientes, notas internas
 * incluidas, y no sobre las actividades. Se miran los cien más recientes que
 * casan: es una búsqueda para encontrar una conversación, no un informe, y cien
 * mensajes llenan de sobra una página de la lista.
 */
export const fetchContentMatches = async (term: string): Promise<string[]> => {
  const texto = contentSearchTerm(term);

  if (texto === null) return [];

  const client = new CoreApiClient();

  const result = await client.query({
    chatMessages: {
      __args: {
        filter: {
          and: [
            { content: { ilike: `%${texto}%` } },
            { messageType: { in: ['INCOMING', 'OUTGOING'] } },
          ],
        },
        orderBy: [{ sentAt: 'DescNullsLast' as const }],
        first: CONTENT_SEARCH_LIMIT,
      },
      edges: { node: { chatConversationId: true } },
    },
  });

  return conversationIdsOf(nodesOf<{ chatConversationId?: string | null }>(result.chatMessages));
};

const CONTENT_SEARCH_LIMIT = 100;

/** Cuántos contactos y personas trae la búsqueda por cliente: la lista es para elegir, no un listado. */
const CUSTOMER_SEARCH_LIMIT = 50;

/**
 * Contactos del chat y personas del CRM que casan con lo buscado (#241): por
 * teléfono, sus cifras; por texto, el correo, y en la persona también el nombre.
 * Sus conversaciones entran en la lista, además de las que casan por nombre del
 * contacto, asunto, número o mensajes.
 */
export const fetchCustomerMatches = async (term: string): Promise<CustomerMatches | null> => {
  const search = customerSearchOf(term);

  if (search === null) return null;

  const client = new CoreApiClient();
  const like = search.kind === 'phone' ? `%${search.digits}%` : `%${search.text}%`;
  const [contacts, people] = await Promise.all([
    client.query({
      chatContacts: {
        __args: {
          filter: search.kind === 'phone' ? { phone: { ilike: like } } : { email: { ilike: like } },
          first: CUSTOMER_SEARCH_LIMIT,
        },
        edges: { node: { id: true } },
      },
    }),
    client.query({
      people: {
        __args: {
          filter:
            search.kind === 'phone'
              ? { phones: { primaryPhoneNumber: { ilike: like } } }
              : {
                  or: [
                    { name: { firstName: { ilike: like } } },
                    { name: { lastName: { ilike: like } } },
                    { emails: { primaryEmail: { ilike: like } } },
                  ],
                },
          first: CUSTOMER_SEARCH_LIMIT,
        },
        edges: { node: { id: true } },
      },
    }),
  ]);

  return {
    contactIds: nodesOf<{ id: string }>((contacts as { chatContacts?: { edges?: unknown } | null }).chatContacts).map((node) => node.id),
    personIds: nodesOf<{ id: string }>((people as { people?: { edges?: unknown } | null }).people).map((node) => node.id),
  };
};

export const fetchConversations = async (
  query: ConversationQuery,
): Promise<{ conversations: Conversation[]; endCursor: string | null; hasNextPage: boolean }> => {
  const client = new CoreApiClient();

  const result = await client.query({
    chatConversations: {
      __args: {
        filter: filterFor(query),
        orderBy: orderByFor(query.sort),
        first: CONVERSATION_PAGE_SIZE,
        ...(query.after ? { after: query.after } : {}),
      },
      edges: { node: CONVERSATION_FIELDS },
      pageInfo: { endCursor: true, hasNextPage: true },
    },
  });

  return {
    conversations: nodesOf<Conversation>(result.chatConversations),
    endCursor: result.chatConversations?.pageInfo?.endCursor ?? null,
    hasNextPage: result.chatConversations?.pageInfo?.hasNextPage ?? false,
  };
};

/**
 * Una conversación concreta, **ignorando el filtro de la bandeja**.
 *
 * Existe para el caso de entrar a la bandeja con una conversación ya elegida:
 * al restaurar la última abierta, o cuando alguien deja escrito el id para
 * abrirla desde fuera (#12). Sin esto, «abrir esa conversación» solo funcionaba
 * si además caía entre las treinta primeras del filtro que hubiera puesto —o
 * sea, casi nunca para la que un aviso quiere enseñar, que suele estar resuelta
 * o asignada a otro.
 *
 * Devuelve `null` sin ruido cuando el id ya no existe: una conversación borrada,
 * o un recuerdo de hace semanas.
 */
export const fetchConversation = async (
  chatConversationId: string,
): Promise<Conversation | null> => {
  const client = new CoreApiClient();

  const result = await client.query({
    chatConversations: {
      __args: { filter: { id: { eq: chatConversationId } }, first: 1 },
      edges: { node: CONVERSATION_FIELDS },
    },
  });

  return nodesOf<Conversation>(result.chatConversations)[0] ?? null;
};

/**
 * El latido: «¿cambió algo?» sin traer una sola fila.
 *
 * POR QUÉ EXISTE
 * El coste de un poll no es la frecuencia, es lo que se pide. Preguntar por 30
 * conversaciones con sus relaciones cada cinco segundos obliga a que el
 * intervalo sea de cinco segundos. Esta consulta pide **solo agregados de la
 * conexión** —ni `edges`, ni `pageInfo`— así que se puede repetir cada segundo,
 * y la carga completa solo se relee cuando alguno de estos números se mueve.
 *
 * DOS CAMPOS RAÍZ, NO ALIAS
 * El runtime de genql que trae el cliente no conoce alias: solo `__args`,
 * `__scalar`, `__name` y `on_<Tipo>`, y emite el nombre de cada clave tal cual
 * como nombre de campo. Se pueden pedir campos raíz **distintos** en una misma
 * operación —que es lo que hace falta— pero no el mismo dos veces con filtros
 * distintos. Aquí no se necesita.
 *
 * EL FILTRO ES EL MISMO QUE EL DE LA LISTA, Y NO ES POR ELEGANCIA
 * `filterFor` se comparte con `fetchConversations` a propósito: si el latido
 * mirara un conjunto distinto del que se pinta, la lista se quedaría vieja **sin
 * que nada fallara**, que es la peor forma de romperse.
 */
export type Pulse = {
  list: {
    totalCount: number | null;
    maxUpdatedAt: string | null;
    maxLastMessageAt: string | null;
    sumUnreadCount: number | null;
  };
  thread: {
    totalCount: number | null;
    maxUpdatedAt: string | null;
    maxChatwootMessageId: number | null;
  } | null;
};

const LIST_PULSE_FIELDS = {
  totalCount: true,
  maxUpdatedAt: true,
  maxLastMessageAt: true,
  sumUnreadCount: true,
} as const;

const THREAD_PULSE_FIELDS = {
  totalCount: true,
  maxUpdatedAt: true,
  maxChatwootMessageId: true,
} as const;

type PulseResponse = {
  chatConversations?: Partial<Pulse['list']> | null;
  chatMessages?: Partial<NonNullable<Pulse['thread']>> | null;
};

export const fetchPulse = async (
  query: ConversationQuery,
  chatConversationId: string | null,
): Promise<Pulse> => {
  const client = new CoreApiClient();
  const filter = filterFor(query);

  // Las dos ramas se escriben enteras en vez de componer el objeto con un
  // spread condicional porque el cliente está tipado campo a campo y un objeto
  // de forma variable no le pasa el typecheck.
  const raw = (chatConversationId
    ? await client.query({
        chatConversations: { __args: { filter }, ...LIST_PULSE_FIELDS },
        chatMessages: {
          __args: { filter: { chatConversationId: { eq: chatConversationId } } },
          ...THREAD_PULSE_FIELDS,
        },
      })
    : await client.query({
        chatConversations: { __args: { filter }, ...LIST_PULSE_FIELDS },
      })) as PulseResponse;

  return {
    list: {
      totalCount: raw.chatConversations?.totalCount ?? null,
      maxUpdatedAt: raw.chatConversations?.maxUpdatedAt ?? null,
      maxLastMessageAt: raw.chatConversations?.maxLastMessageAt ?? null,
      sumUnreadCount: raw.chatConversations?.sumUnreadCount ?? null,
    },
    thread: chatConversationId
      ? {
          totalCount: raw.chatMessages?.totalCount ?? null,
          maxUpdatedAt: raw.chatMessages?.maxUpdatedAt ?? null,
          maxChatwootMessageId: raw.chatMessages?.maxChatwootMessageId ?? null,
        }
      : null,
  };
};

/**
 * El hilo, del más reciente hacia atrás.
 *
 * Se piden en orden descendente y se le da la vuelta en el cliente, porque lo
 * que hace falta es «los últimos N», no «los primeros N». Con orden ascendente,
 * una conversación de mil mensajes mostraría los de hace un año.
 */
export const fetchThread = async (
  chatConversationId: string,
  before?: string | null,
): Promise<{ messages: Message[]; endCursor: string | null; hasNextPage: boolean }> => {
  const client = new CoreApiClient();

  const result = await client.query({
    chatMessages: {
      __args: {
        filter: { chatConversationId: { eq: chatConversationId } },
        orderBy: [{ sentAt: 'DescNullsLast' as const }],
        first: MESSAGE_WINDOW,
        ...(before ? { after: before } : {}),
      },
      edges: {
        node: {
          id: true,
          content: true,
          author: true,
          messageType: true,
          contentType: true,
          deliveryStatus: true,
          senderName: true,
          contentAttributes: true,
          sentAt: true,
          isPrivate: true,
          isDeleted: true,
          externalError: true,
          chatwootMessageId: true,
          inReplyToId: true,
          senderType: true,
        },
      },
      pageInfo: { endCursor: true, hasNextPage: true },
    },
  });

  const messages = nodesOf<Message>(result.chatMessages).reverse();

  return {
    messages,
    endCursor: result.chatMessages?.pageInfo?.endCursor ?? null,
    hasNextPage: result.chatMessages?.pageInfo?.hasNextPage ?? false,
  };
};

/**
 * Adjuntos de una tanda de mensajes, en una sola consulta.
 *
 * Pedirlos anidados dentro del hilo sería lo natural, pero la relación va del
 * adjunto al mensaje y traerla por cada burbuja multiplica el coste de cruzar
 * al sandbox, que ADR-0001 midió en ~4.5 ms por nodo.
 */
export const fetchAttachments = async (
  messageIds: string[],
): Promise<Map<string, Attachment[]>> => {
  const byMessage = new Map<string, Attachment[]>();

  if (messageIds.length === 0) return byMessage;

  const client = new CoreApiClient();

  const result = await client.query({
    chatAttachments: {
      __args: {
        filter: { chatMessageId: { in: messageIds } },
        first: 100,
      },
      edges: {
        node: {
          id: true,
          name: true,
          fileType: true,
          dataUrl: true,
          thumbUrl: true,
          contentType: true,
          fileSize: true,
          chatMessageId: true,
        },
      },
    },
  });

  for (const edge of result.chatAttachments?.edges ?? []) {
    const node = edge.node as unknown as Attachment & { chatMessageId: string };
    const list = byMessage.get(node.chatMessageId) ?? [];

    list.push(node);
    byMessage.set(node.chatMessageId, list);
  }

  return byMessage;
};

/**
 * Los nombres de bandeja que hay, para el desplegable del filtro.
 *
 * Sale del espejo y no de Chatwoot **porque el filtro compara contra el espejo**:
 * `filterFor` hace `inboxName: { eq: … }` sobre `chatConversation`, así que una
 * lista traída de otro sitio podría ofrecer un nombre que aquí no case con nada.
 * `chat-reconcile` mantiene `chatInbox` al día cada quince minutos, incluidas las
 * bandejas sin tráfico.
 *
 * Se piden solo las activas: una bandeja borrada en Chatwoot queda desactivada en
 * el espejo, y ofrecerla en un filtro es ofrecer un conjunto vacío.
 */
export const listInboxNames = async (): Promise<string[]> => {
  const client = new CoreApiClient();

  const result = await client.query({
    chatInboxes: {
      __args: {
        filter: { isActive: { eq: true } },
        orderBy: [{ name: 'AscNullsLast' as const }],
        first: 100,
      },
      edges: { node: { name: true } },
    },
  });

  return nodesOf<{ name?: string | null }>(result.chatInboxes)
    .map((node) => node?.name)
    .filter((name): name is string => typeof name === 'string' && name !== '');
};

/**
 * Las respuestas rápidas, del CRM y no de Chatwoot.
 *
 * Desde F12 se crean y editan en Twenty (`chatCannedResponse`) y viajan a
 * Chatwoot por evento; leerlas de aquí es una llamada menos al proxy por carga
 * y refleja al instante lo que alguien acaba de crear. `chat-reconcile` trae lo
 * que se edite en el panel de Chatwoot cada quince minutos.
 */
export const listCannedResponses = async (): Promise<
  { id: string; short_code: string; content: string }[]
> => {
  const client = new CoreApiClient();

  const result = await client.query({
    chatCannedResponses: {
      __args: {
        orderBy: [{ shortCode: 'AscNullsLast' as const }],
        first: 200,
      },
      edges: { node: { id: true, shortCode: true, content: true } },
    },
  });

  return nodesOf<{ id: string; shortCode?: string | null; content?: string | null }>(
    result.chatCannedResponses,
  )
    .filter((node) => typeof node?.shortCode === 'string' && node.shortCode !== '')
    .map((node) => ({ id: node.id, short_code: node.shortCode as string, content: node.content ?? '' }));
};

export const searchPeople = async (term: string): Promise<PersonHit[]> => {
  const client = new CoreApiClient();

  const result = await client.query({
    people: {
      __args: {
        filter: {
          or: [
            { name: { firstName: { ilike: `%${term}%` } } },
            { name: { lastName: { ilike: `%${term}%` } } },
            { emails: { primaryEmail: { ilike: `%${term}%` } } },
          ],
        },
        first: 6,
      },
      edges: {
        node: {
          id: true,
          name: { firstName: true, lastName: true },
          emails: { primaryEmail: true },
        },
      },
    },
  });

  return nodesOf<PersonHit>(result.people);
};

export const linkPerson = async (
  chatConversationId: string,
  personId: string | null,
): Promise<void> => {
  const client = new CoreApiClient();

  await client.mutation({
    updateChatConversation: {
      __args: { id: chatConversationId, data: { personId } },
      id: true,
    },
  });
};

/**
 * Reescribe las etiquetas **sugeridas**, que viven solo en el espejo.
 *
 * Va directa al espejo y no por una operación de F7 porque Chatwoot no las
 * conoce: son propuestas nuestras (`chat-suggest-labels`), y aplicarlas es otra
 * cosa —eso sí pasa por `set-labels`, que escribe en Chatwoot—. Aquí solo se
 * quita de la lista de propuestas lo que el agente ya ha decidido.
 */
export const setSuggestedLabels = async (
  chatConversationId: string,
  suggestedLabels: string[],
): Promise<void> => {
  const client = new CoreApiClient();

  await client.mutation({
    updateChatConversation: {
      __args: { id: chatConversationId, data: { suggestedLabels } },
      id: true,
    },
  });
};

/**
 * Las plantillas aprobadas de WhatsApp de una bandeja, del espejo.
 *
 * Por bandeja y cuando hacen falta, no todas al montar: solo las usa quien abre
 * una conversación de WhatsApp, y el puente cobra por nodo (ADR-0001).
 * `chat-reconcile` las pone al día cada quince minutos con lo que Chatwoot tenga;
 * las de Twilio, Chatwoot solo las vuelve a bajar cuando alguien pulsa
 * «Sincronizar plantillas».
 */
export const listTemplates = async (chatInboxId: string): Promise<WhatsappTemplate[]> => {
  const client = new CoreApiClient();

  const result = await client.query({
    chatWhatsappTemplates: {
      __args: {
        filter: { and: [{ chatInboxId: { eq: chatInboxId } }, { status: { eq: 'APPROVED' } }] },
        orderBy: [{ name: 'AscNullsLast' as const }],
        first: 100,
      },
      edges: {
        node: {
          id: true,
          name: true,
          language: true,
          category: true,
          status: true,
          parameterFormat: true,
          provider: true,
          bodyText: true,
          footerText: true,
          variableNames: true,
          exampleValues: true,
          sendLimitation: true,
          chatInboxId: true,
        },
      },
    },
  });

  return nodesOf<WhatsappTemplate>(result.chatWhatsappTemplates).map((node) => ({
    ...node,
    category: node.category ?? '',
    bodyText: node.bodyText ?? '',
    footerText: node.footerText ?? '',
    variableNames: Array.isArray(node.variableNames) ? node.variableNames : [],
    exampleValues: Array.isArray(node.exampleValues) ? node.exampleValues : [],
    sendLimitation: node.sendLimitation ?? '',
  }));
};

/**
 * Los valores de una plantilla que ya se saben del cliente, por nombre de
 * variable: su nombre, la suscripción que vence, el último pago. Los rellena
 * Subscriptions por significado (`POST /s/subscriptions/template-values`), con
 * el permiso de quien mira. Sin Subscriptions, sin persona enlazada o si algo
 * falla, ninguno: el agente los escribe como antes.
 */
export const fetchTemplateValues = async (
  personId: string | null | undefined,
  template: Pick<WhatsappTemplate, 'name' | 'bodyText' | 'variableNames'>,
): Promise<Record<string, string>> => {
  if (!personId || template.variableNames.length === 0) return {};

  try {
    const answer = (await new RestApiClient().post('/s/subscriptions/template-values', {
      personId,
      templateName: template.name,
      bodyText: template.bodyText,
      variableNames: template.variableNames,
    })) as { values?: Record<string, unknown> } | null;

    return Object.fromEntries(
      Object.entries(answer?.values ?? {}).filter(
        (entry): entry is [string, string] => template.variableNames.includes(entry[0]) && typeof entry[1] === 'string',
      ),
    );
  } catch {
    return {};
  }
};

export type OperationResult = {
  ok?: boolean;
  error?: string;
  data?: unknown;
  /** Por qué no se hizo: la bandeja reacciona a `WINDOW_CLOSED`, y dice cada código en el idioma de quien mira (#194). */
  code?: string;
  /** Los valores del código: el motivo de Chatwoot, el fichero… */
  params?: Record<string, string>;
  /**
   * La petición ni llegó a contestar: no se sabe si la operación se hizo. Para
   * un envío, quitar la burbuja invitaría a repetirlo.
   */
  transport?: boolean;
  signedByMember?: boolean;
  /** Quién llama, en Twenty. Lo pone `chatOperation`; ver `OperationContext`. */
  workspaceMemberId?: string | null;
};

/** Llama a una de las operaciones de F7 (`/s/chat/<path>`). */
export const callOperation = async (
  path: string,
  body: Record<string, unknown> = {},
): Promise<OperationResult> => {
  try {
    return (await new RestApiClient().post(
      `/s/chat/${path}`,
      body,
    )) as OperationResult;
  } catch (caught) {
    return {
      ok: false,
      transport: true,
      error: caught instanceof Error ? caught.message : t('The operation failed'),
    };
  }
};

const payloadOf = <T>(result: OperationResult): T[] => {
  const data = result.data as { payload?: T[] } | T[] | undefined;

  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.payload)) return data.payload;

  return [];
};

/**
 * Los agentes de la cuenta **y** quién es el que pregunta.
 *
 * Las dos cosas en la misma llamada porque las dos hacen falta al montar y el
 * servidor tiene la segunda gratis: `chatOperation` la adjunta a toda respuesta.
 * Una operación aparte solo para preguntar «¿quién soy?» sería una ruta más que
 * mantener para un dato que ya viaja.
 */
export const listAgents = async (): Promise<{
  agents: Agent[];
  myMemberId: string | null;
  /**
   * Si esta llamada se firmó con el token propio del agente o con el compartido.
   *
   * Sale de aquí y no de la primera escritura porque `list-agents` ya corre al
   * montar: la degradación se sabe **antes** de que nadie mande nada en nombre
   * de otro, en vez de descubrirse cuando el mensaje ya salió firmado como
   * «Twenty Chat».
   *
   * `undefined` es un tercer estado real —la llamada falló, o el envoltorio no
   * llegó a añadir el campo— y no se puede colapsar a `false`: pintar el aviso
   * cuando no se sabe es tan mentira como no pintarlo cuando toca.
   */
  signedByMember: boolean | undefined;
}> => {
  const result = await callOperation('list-agents');

  return {
    agents: payloadOf<Agent>(result),
    myMemberId: result.workspaceMemberId ?? null,
    signedByMember: result.signedByMember,
  };
};

export const listLabels = async (): Promise<LabelDefinition[]> =>
  payloadOf<LabelDefinition>(await callOperation('list-labels'));

type LabelRow = {
  chatwootLabelId: number | null;
  title: string | null;
  color: string | null;
  description: string | null;
  automation: string | null;
};

/**
 * Las etiquetas que se pueden poner, del catálogo de Twenty (`chatLabel`, lo
 * trae el barrido cada quince minutos): las activas, con su color, para qué son
 * y lo que otra app hace con ellas. Sin tocar Chatwoot, así que carga aunque
 * Chatwoot tarde. Recién instalada la app, antes del primer barrido, el catálogo
 * está vacío: entonces, la lista de Chatwoot (`listLabels`).
 */
export const listLabelCatalog = async (): Promise<LabelDefinition[]> => {
  try {
    const result = await new CoreApiClient().query({
      chatLabels: {
        __args: { filter: { isActive: { eq: true } }, orderBy: [{ title: 'AscNullsLast' }], first: 200 },
        edges: { node: { chatwootLabelId: true, title: true, color: true, description: true, automation: true } },
      },
    });
    const rows = nodesOf<LabelRow>((result as { chatLabels?: { edges?: unknown } }).chatLabels)
      .filter((row): row is LabelRow & { chatwootLabelId: number; title: string } => typeof row.chatwootLabelId === 'number' && !!row.title)
      .map((row) => ({ id: row.chatwootLabelId, title: row.title, color: row.color, description: row.description, automation: row.automation }));

    return rows.length > 0 ? rows : await listLabels();
  } catch {
    return listLabels();
  }
};

/**
 * El id de metadatos del campo de fichero de los adjuntos de Twenty
 * (`attachment.file`), que `uploadFile` exige para subir una nota de voz.
 *
 * No se puede fijar en el código: los ids se generan en cada instalación, y el
 * host rechaza la subida con `invalid-params` si el id no corresponde a un
 * campo FILES del workspace, así que adivinar no es una opción. Se resuelve con
 * el cliente de metadatos, que el renderer sí sirve al worker. Se filtra por el
 * **objeto** —el filtro de campos no admite `universalIdentifier`— y se busca el
 * campo por su nombre y su tipo, como hace el propio Twenty
 * (`useUploadAttachmentFile`).
 *
 * Devuelve null en vez de lanzar: sin este id la grabadora no puede funcionar,
 * pero el resto de la bandeja sí, y no tiene por qué caerse con ella.
 */
export const resolveAttachmentFileFieldId = async (): Promise<string | null> => {
  try {
    const result = await new MetadataApiClient().query({
      objects: {
        __args: {
          paging: { first: 1 },
          filter: { universalIdentifier: { eq: TWENTY_ATTACHMENT_OBJECT } },
        },
        edges: { node: { fieldsList: { id: true, name: true, type: true } } },
      },
    });

    const fields = (result.objects?.edges?.[0]?.node?.fieldsList ?? []) as { id?: string; name?: string; type?: string }[];

    return fields.find((field) => field.name === 'file' && field.type === 'FILES')?.id ?? null;
  } catch {
    return null;
  }
};

/**
 * El UUID de una pestaña de la ficha de la conversación, para
 * `openSidePanelPage({ tab })`.
 *
 * Ese parámetro espera el id **de base de datos** de la pestaña, no el
 * universalIdentifier del manifiesto, y el id lo genera cada instalación. Se
 * lee con el cliente de metadatos, como `resolveAttachmentFileFieldId`. Devuelve
 * null en vez de lanzar: sin él, el clip abre la ficha y dice en qué pestaña
 * adjuntar.
 */
export const resolveConversationTabId = async (
  tabUniversalIdentifier: string,
): Promise<string | null> => {
  try {
    const result = await new MetadataApiClient().query({
      getPageLayouts: {
        __args: { pageLayoutType: 'RECORD_PAGE' },
        universalIdentifier: true,
        tabs: { id: true, universalIdentifier: true },
      },
    });

    return pickTabId(
      result.getPageLayouts ?? [],
      CONVERSATION_RECORD_PAGE_LAYOUT,
      tabUniversalIdentifier,
    );
  } catch {
    return null;
  }
};

/**
 * Un fichero ya subido, como adjunto de la conversación: lo mismo que hace el
 * widget de ficheros de Twenty al soltarlo en la pestaña «Adjuntos»
 * (`useUploadAttachmentFile`). Crearlo **es** el envío: el evento
 * `attachment.created` lo manda al canal (`chat-send-attachments`).
 */
export const createConversationAttachment = async (
  chatConversationId: string,
  file: { fileId: string; label: string },
): Promise<void> => {
  await new RestApiClient().post('/rest/attachments', {
    name: file.label,
    file: [{ fileId: file.fileId, label: file.label }],
    targetChatConversationId: chatConversationId,
  });
};

/**
 * El id de base de datos de la página de la bandeja, para navegar a ella. Lo
 * genera cada instalación, así que se lee con el cliente de metadatos, como las
 * pestañas de la ficha. Null si no se encuentra.
 */
export const resolveInboxPageLayoutId = async (): Promise<string | null> => {
  try {
    const result = await new MetadataApiClient().query({
      getPageLayouts: {
        __args: { pageLayoutType: 'STANDALONE_PAGE' },
        id: true,
        universalIdentifier: true,
      },
    });

    return pickPageLayoutId(result.getPageLayouts ?? [], INBOX_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER);
  } catch {
    return null;
  }
};

/** La conversación de un aviso y si ya estaba leído. Null si el aviso no existe. */
export const fetchNotificationTarget = async (
  notificationId: string,
): Promise<{ conversationId: string | null; isRead: boolean } | null> => {
  const result = await new CoreApiClient().query({
    chatNotifications: {
      __args: { filter: { id: { eq: notificationId } }, first: 1 },
      edges: { node: { id: true, isRead: true, chatConversationId: true } },
    },
  });

  const node = result.chatNotifications?.edges?.[0]?.node as
    | { isRead?: boolean | null; chatConversationId?: string | null }
    | undefined;

  if (!node) return null;

  return { conversationId: node.chatConversationId ?? null, isRead: node.isRead === true };
};

export const markNotificationRead = async (notificationId: string): Promise<void> => {
  await new CoreApiClient().mutation({
    updateChatNotification: {
      __args: { id: notificationId, data: { isRead: true } },
      id: true,
    },
  });
};

/** Pospone avisos hasta `snoozedUntil`, uno por uno. Cuenta los que salieron y los que no. */
export const snoozeNotices = async (
  ids: string[],
  snoozedUntil: string,
): Promise<{ hechos: number; fallidos: number }> => {
  const client = new CoreApiClient();
  const resultados = await Promise.allSettled(
    ids.map((id) =>
      client.mutation({
        updateChatNotification: { __args: { id, data: { snoozedUntil } }, id: true },
      }),
    ),
  );
  const hechos = resultados.filter((resultado) => resultado.status === 'fulfilled').length;

  return { hechos, fallidos: resultados.length - hechos };
};

/**
 * Cuántos avisos le quedan a un miembro y cuál es el siguiente (#12): sin leer,
 * sin posponer y con conversación, en el orden de «Mis avisos».
 */
export const fetchNextNotice = async (memberId: string): Promise<NextNotice> => {
  const result = await new CoreApiClient().query({
    chatNotifications: {
      __args: {
        filter: {
          and: [
            { workspaceMemberId: { eq: memberId } },
            { isRead: { eq: false } },
            { snoozedUntil: { is: 'NULL' as const } },
            { chatConversationId: { is: 'NOT_NULL' as const } },
          ],
        },
        orderBy: [{ occurredAt: 'DescNullsLast' as const }],
        first: 1,
      },
      totalCount: true,
      edges: { node: { id: true, chatConversationId: true } },
    },
  });

  const conexion = result.chatNotifications as
    | { totalCount?: number | null; edges?: { node?: { id?: string; chatConversationId?: string | null } }[] }
    | undefined;
  const nodo = conexion?.edges?.[0]?.node;

  return {
    total: conexion?.totalCount ?? 0,
    next:
      nodo?.id && nodo.chatConversationId
        ? { id: nodo.id, conversationId: nodo.chatConversationId }
        : null,
  };
};

/**
 * La etapa del cliente de Subscriptions (`customerStatus`), por REST: el
 * cliente tipado de esta app no conoce los campos que otra le añade a Person.
 * Sin Subscriptions, o sin permiso, ninguna.
 */
export const fetchCustomerStage = async (personId: string): Promise<string | null> => {
  try {
    const answer = (await new RestApiClient().get(`/rest/people/${encodeURIComponent(personId)}`)) as {
      data?: Record<string, { customerStatus?: string | null } | null>;
    };

    return Object.values(answer?.data ?? {})[0]?.customerStatus ?? null;
  } catch {
    return null;
  }
};

/**
 * Si el asistente de Twenty tiene con qué contestar (#238): la configuración
 * pública de la instancia trae sus modelos, y sin proveedor de IA la lista va
 * vacía. Sin esto, «Resumir el hilo» abría el asistente con «No AI provider is
 * configured…» y a la vez decía que la pregunta estaba lista. Si no se puede
 * saber, se da por configurado: el asistente dirá lo suyo.
 */
export const assistantIsConfigured = async (): Promise<boolean> => {
  try {
    const config = (await new RestApiClient().get('/client-config')) as { aiModels?: unknown };

    return !Array.isArray(config?.aiModels) || config.aiModels.length > 0;
  } catch {
    return true;
  }
};
