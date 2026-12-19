import { mirrorStatusOf } from 'src/shared/conversation-status';

import type { AssigneeTab, SortOption, StatusFilter } from './chat-types';
import type { CustomerMatches } from './customer-search';

// El filtro de la lista de la bandeja, sin red: lo usan la carga de la lista y el
// latido (`chat-api.ts`), y aquí se puede probar solo.

export type ConversationQuery = {
  tab: AssigneeTab;
  status: StatusFilter;
  sort: SortOption;
  search: string;
  label: string | null;
  inboxName: string | null;
  /**
   * El `WorkspaceMember` de quien mira, para la pestaña «Mías».
   *
   * Antes esto era el **nombre** del agente en Chatwoot, y no funcionaba nunca:
   * el componente lo dejaba en `null` y la rama del filtro no llegaba a
   * entrar, así que «Mías» devolvía lo mismo que «Todas». Ahora es el id de la
   * relación `assigneeMember`, que además es exacto donde comparar nombres era
   * frágil —dos agentes homónimos, alguien que cambia de apellido, un espejo
   * con el nombre viejo.
   *
   * Sigue pudiendo ser `null` mientras carga el montaje, pero ya no en
   * silencio: ver `MATCHES_NOTHING`.
   */
  myMemberId: string | null;
  /**
   * Las conversaciones con algún mensaje que contiene lo buscado (#13), ya
   * resueltas por `fetchContentMatches`. Viajan en la consulta porque el filtro
   * es síncrono y lo comparte el latido: si la lista y el latido miraran
   * conjuntos distintos, la bandeja se quedaría vieja sin que nada fallara.
   */
  contentMatches?: string[] | null;
  /**
   * Los contactos y las personas que casan por teléfono, correo o nombre de la
   * persona (#241), resueltos igual que `contentMatches` y por la misma razón.
   */
  customerMatches?: CustomerMatches | null;
  after?: string | null;
};

/**
 * Un filtro que no puede casar con nada. `id` nunca es nulo.
 *
 * Se usa en un solo caso: «Mías» antes de que el id del miembro haya llegado.
 * La respuesta correcta a «todavía no sé quién eres» **no** es enseñar todas las
 * conversaciones —que es exactamente el fallo que se está arreglando— sino no
 * enseñar ninguna hasta saberlo. Dura lo que tarda la carga del montaje.
 *
 * Va dentro de `filterFor` y no como atajo en `fetchConversations` a propósito:
 * el latido comparte este filtro, y si el latido mirara un conjunto y la lista
 * otro, la bandeja se quedaría vieja sin que nada fallara.
 */
const MATCHES_NOTHING = { id: { is: 'NULL' } };

/**
 * «Sin atender», con la regla de Chatwoot (`Conversation.unattended`): sin
 * primera respuesta, o esperando una desde el último mensaje del cliente. Las
 * dos fechas ya están en el espejo. Va con las abiertas, que es como Chatwoot
 * abre esa vista.
 */
const UNATTENDED = { or: [{ firstReplyAt: { is: 'NULL' } }, { waitingSince: { is: 'NOT_NULL' } }] };

export const filterFor = (query: ConversationQuery): Record<string, unknown> => {
  // Solo lo que sigue en Chatwoot (#243): una conversación que ya no está allí
  // se puede leer desde la ficha de su persona, pero no se atiende, y en la
  // lista era una fila muerta más —las de pruebas viejas, sin nombre—.
  const and: Record<string, unknown>[] = [{ isLive: { eq: true } }];

  // El filtro habla como Chatwoot (`open`) y el SELECT, en MAYÚSCULAS (#72).
  if (query.status === 'unattended') and.push({ status: { eq: 'OPEN' } }, UNATTENDED);
  else if (query.status !== 'all') and.push({ status: { eq: mirrorStatusOf(query.status) } });

  // «Sin asignar» es «sin miembro», como en la vista, el tablero y el Inicio
  // (docs/layout-y-roles.md). Antes aquí se miraba el nombre que manda
  // Chatwoot, y las conversaciones de alguien que ya no estaba seguían
  // pareciendo suyas: nadie las recogía (#228).
  if (query.tab === 'unassigned') and.push({ assigneeMemberId: { is: 'NULL' } });
  if (query.tab === 'mine') {
    and.push(
      query.myMemberId
        ? { assigneeMemberId: { eq: query.myMemberId } }
        : MATCHES_NOTHING,
    );
  }

  if (query.label) and.push({ labels: { containsIlike: query.label } });
  if (query.inboxName) and.push({ inboxName: { eq: query.inboxName } });

  const term = query.search.trim();

  if (term !== '') {
    // Buscar por nombre, por asunto y por número de conversación a la vez: el
    // agente escribe «4» o «daniel» sin pensar en qué campo cae.
    const or: Record<string, unknown>[] = [
      { contactName: { ilike: `%${term}%` } },
      { title: { ilike: `%${term}%` } },
    ];

    if (/^\d+$/.test(term)) or.push({ displayId: { eq: Number(term) } });

    // Y por lo que se dijo, como Chatwoot (`ConversationFinder#filter_by_query`).
    if (query.contentMatches && query.contentMatches.length > 0) {
      or.push({ id: { in: query.contentMatches } });
    }

    // Y por el cliente (#241): su teléfono o su correo en el contacto, o la
    // persona del CRM por su nombre, correo o teléfono.
    if (query.customerMatches && query.customerMatches.contactIds.length > 0) {
      or.push({ chatContactId: { in: query.customerMatches.contactIds } });
    }
    if (query.customerMatches && query.customerMatches.personIds.length > 0) {
      or.push({ personId: { in: query.customerMatches.personIds } });
    }

    and.push({ or });
  }

  return and.length === 0 ? {} : { and };
};
