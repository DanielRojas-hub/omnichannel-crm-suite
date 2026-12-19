import { t } from 'twenty-sdk/front-component';

import { chatwootStatusOf } from 'src/shared/conversation-status';

import { priorityLabel } from './chat-format';
import type { Agent, Conversation, LabelDefinition } from './chat-types';
import type { SnoozePreset } from './snooze';

// El menú de la fila (#13): lo que el menú de la tarjeta de Chatwoot ofrece
// (`widgets/conversation/contextMenu/Index.vue`), en su orden, y qué se enseña
// según cómo esté la conversación.
//
// En Chatwoot se abre con el clic derecho. Aquí no se puede: el sandbox reenvía
// `contextmenu`, pero el host no le hace `preventDefault` y el del invitado llega
// tarde, así que saldría también el menú del navegador. Se abre con el botón
// «⋯» de la fila.

export type RowMenuPage = 'main' | 'snooze' | 'priority' | 'labels' | 'agent';

export type ChatwootPriority = 'urgent' | 'high' | 'medium' | 'low';

export type RowAction =
  | { kind: 'mark-read' }
  | { kind: 'mark-unread' }
  | { kind: 'status'; status: 'open' | 'pending' | 'resolved' }
  /** `null` es «hasta que conteste», sin fecha. */
  | { kind: 'snooze'; preset: SnoozePreset | null }
  | { kind: 'priority'; priority: ChatwootPriority | null }
  /** La lista entera que debe quedar: Chatwoot la reemplaza. */
  | { kind: 'labels'; labels: string[] }
  | { kind: 'agent'; agent: Agent | null }
  | { kind: 'copy-number' }
  | { kind: 'open-record' };

/**
 * Funciones y no constantes en todo lo que lleva `t()`: una constante de módulo
 * se evalúa al importarlo, que puede ser antes de que el catálogo esté cargado,
 * y entonces el texto se queda en el idioma fuente para toda la sesión.
 */
export const pageTitle = (page: Exclude<RowMenuPage, 'main'>): string =>
  ({
    snooze: t('Snooze'),
    priority: t('Priority'),
    labels: t('Labels'),
    agent: t('Assign agent'),
  })[page];

/** Las del menú de Chatwoot (`statusMenuConfig`), en su orden. */
const statusActionList = () =>
  [
    { status: 'resolved', label: t('Resolve') },
    { status: 'open', label: t('Reopen') },
    { status: 'pending', label: t('Mark as pending') },
  ] as const;

/** Sin la del estado que ya tiene, como `show(key)` en Chatwoot. */
export const statusActions = (status: string | null) =>
  statusActionList().filter((action) => action.status !== (chatwootStatusOf(status) ?? 'open'));

/**
 * Posponer, en una abierta o en una pendiente (#238). Chatwoot solo lo ofrece en
 * una abierta (`showSnooze`), pero su API lo acepta desde pendiente, y a una
 * pendiente es a la que más le toca esperar.
 */
export const canSnooze = (status: string | null): boolean => {
  const current = chatwootStatusOf(status) ?? 'open';

  return current === 'open' || current === 'pending';
};

/** Las salidas de posponer de Chatwoot menos la fecha libre, que el sandbox no puede pintar. */
export const snoozeActions = (): { preset: SnoozePreset | null; label: string }[] => [
  { preset: null, label: t('Until they reply') },
  { preset: 'hour', label: t('An hour') },
  { preset: 'tomorrow', label: t('Until tomorrow at 9') },
  { preset: 'next-week', label: t('Until Monday at 9') },
  { preset: 'next-month', label: t('Until next month') },
];

const priorityActionList = (): { priority: ChatwootPriority | null; label: string }[] => [
  { priority: null, label: t('None') },
  { priority: 'urgent', label: priorityLabel('URGENT') },
  { priority: 'high', label: priorityLabel('HIGH') },
  { priority: 'medium', label: priorityLabel('MEDIUM') },
  { priority: 'low', label: priorityLabel('LOW') },
];

/**
 * Sin la que ya tiene, como Chatwoot. El espejo la guarda en mayúsculas
 * (`URGENT`) y Chatwoot en minúsculas (`urgent`).
 */
export const priorityActions = (current: string | null) =>
  priorityActionList().filter((action) => (action.priority ?? '') !== (current ?? '').toLowerCase());

/** Cómo guarda el espejo la prioridad que se manda a Chatwoot. */
export const mirrorPriority = (priority: ChatwootPriority | null): string | null =>
  priority === null ? null : priority.toUpperCase();

/** Poner o quitar una etiqueta, devolviendo la lista entera que debe quedar. */
export const toggleLabel = (current: string[] | null, title: string): string[] => {
  const list = current ?? [];

  return list.includes(title) ? list.filter((label) => label !== title) : [...list, title];
};

const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Las etiquetas del menú: las que ya tiene primero, luego las que la IA le
 * sugirió, luego el resto, cada grupo en su orden; filtradas por la búsqueda
 * —en el título y en la descripción— sin mirar mayúsculas ni acentos.
 */
export const labelsForMenu = (
  definitions: LabelDefinition[],
  assigned: string[] | null,
  query: string,
  suggested: string[] | null = null,
): LabelDefinition[] => {
  const buscado = plain(query.trim());
  const tiene = new Set(assigned ?? []);
  const sugeridas = new Set(suggested ?? []);
  const encontradas = definitions.filter(
    (label) => buscado === '' || plain(label.title).includes(buscado) || plain(label.description ?? '').includes(buscado),
  );

  return [
    ...encontradas.filter((label) => tiene.has(label.title)),
    ...encontradas.filter((label) => !tiene.has(label.title) && sugeridas.has(label.title)),
    ...encontradas.filter((label) => !tiene.has(label.title) && !sugeridas.has(label.title)),
  ];
};

/**
 * Lo que «Aplicar sugerencias» añadiría: las sugeridas que existen en el
 * catálogo y que la conversación aún no tiene. Una sugerencia que ya no está
 * en el catálogo no se aplica: pondría una etiqueta nueva en Chatwoot.
 */
export const pendingSuggestions = (
  definitions: LabelDefinition[],
  assigned: string[] | null,
  suggested: string[] | null,
): string[] => {
  const existen = new Set(definitions.map((label) => label.title));
  const tiene = new Set(assigned ?? []);

  return [...new Set(suggested ?? [])].filter((title) => existen.has(title) && !tiene.has(title));
};

const AVAILABILITY_ORDER: Record<string, number> = { online: 0, busy: 1, offline: 2 };

/**
 * Primero los conectados, luego los ocupados y al final los desconectados, como
 * `getSortedAgentsByAvailability`. Chatwoot descarta los que no tienen ninguno
 * de los tres estados; aquí van al final, que es mejor que desaparecer.
 */
export const agentsForMenu = (agents: Agent[]): Agent[] =>
  agents
    .map((agent, index) => ({ agent, index }))
    .sort(
      (a, b) =>
        (AVAILABILITY_ORDER[a.agent.availability_status ?? ''] ?? 3) -
          (AVAILABILITY_ORDER[b.agent.availability_status ?? ''] ?? 3) || a.index - b.index,
    )
    .map(({ agent }) => agent);

/**
 * Cómo sale un agente en «Asignar agente» (#276): con el nombre de su miembro
 * de Twenty si se sabe quién es, que es como lo conoce el equipo, y con «(tú)»
 * si es quien mira. Si no se sabe, con el nombre de Chatwoot, como antes.
 */
export const agentLabel = (agent: Agent, myMemberId: string | null = null): string => {
  const name = agent.memberName?.trim() || agent.name;

  return myMemberId !== null && agent.memberId === myMemberId ? t('{name} (you)', { name }) : name;
};

/**
 * Las etiquetas que llevan dos agentes o más, contadas como las enseña el menú.
 * Esos van con su email al lado. Con los nombres de Twenty y el «(tú)» ya casi
 * no quedan: solo dos personas que de verdad se llaman igual.
 */
export const duplicatedNames = (agents: Agent[], myMemberId: string | null = null): Set<string> => {
  const vistos = new Set<string>();
  const repetidos = new Set<string>();

  for (const agent of agents) {
    const label = agentLabel(agent, myMemberId);

    if (vistos.has(label)) repetidos.add(label);

    vistos.add(label);
  }

  return repetidos;
};

/**
 * Si `agent` es el asignado de la conversación. Por miembro cuando se saben los
 * dos, que es exacto. Si no, por el nombre de Chatwoot, que es lo único que
 * guarda la conversación, y nunca si otro agente se llama igual en Chatwoot:
 * marcar a los dos sería mentir en uno.
 */
export const isAssignedAgent = (
  agent: Agent,
  conversation: Pick<Conversation, 'assigneeName' | 'assigneeMemberId'>,
  agents: Agent[],
): boolean => {
  if (agent.memberId && conversation.assigneeMemberId) return agent.memberId === conversation.assigneeMemberId;

  const homonyms = agents.filter((other) => other.name === agent.name).length > 1;

  return !homonyms && agent.name === conversation.assigneeName;
};

/** La que ya no está en Chatwoot (#33) solo se puede mirar: nada que la cambie. */
export const canChange = (conversation: Pick<Conversation, 'isLive' | 'chatwootConversationId'>): boolean =>
  conversation.isLive !== false && typeof conversation.chatwootConversationId === 'number';

/** Sin medidas, hacia arriba en las últimas filas, para no salirse de la lista. */
export const opensUpward = (index: number, total: number): boolean => total > 4 && index >= total - 3;

/**
 * Dónde se pinta el menú.
 *
 * `fixed`, con las medidas de la fila, es lo normal: el renderizador de Twenty
 * (v2.39) le pasa al componente el `getBoundingClientRect` de sus elementos y el
 * de su contenedor, así que el menú se abre hacia donde hay sitio y no lo
 * recorta el scroll de la lista. Las coordenadas son relativas a ese
 * contenedor, que es el marco de lo `fixed` (ver `ChatConversationList`). `inline` es lo de antes, anclado a la fila,
 * para cuando la medida todavía no ha llegado: la primera lectura de un
 * elemento lo apunta para medirlo y devuelve ceros.
 */
export type MenuPlacement =
  | {
      kind: 'fixed';
      left: number;
      width: number;
      /** Uno de los dos: `top` si abre hacia abajo, `bottom` si abre hacia arriba. */
      top: number | null;
      bottom: number | null;
      maxHeight: number;
    }
  | { kind: 'inline'; up: boolean };

const MENU_MAX_HEIGHT = 420;
const MENU_MIN_HEIGHT = 160;
const GAP = 4;
/** Del borde de arriba de la fila al de abajo del «⋯». */
const BUTTON_BOTTOM = 30;

type Rect = { top: number; left: number; width: number; height: number };

export const menuPlacement = (
  row: Rect | null | undefined,
  viewportHeight: number,
  index: number,
  total: number,
): MenuPlacement => {
  if (!row || row.width <= 0 || row.height <= 0 || viewportHeight <= 0) {
    return { kind: 'inline', up: opensUpward(index, total) };
  }

  const top = row.top + BUTTON_BOTTOM + GAP;
  const below = viewportHeight - top - GAP;
  const above = row.top - 2 * GAP;
  // Hacia abajo mientras quepa lo mínimo, con su propio scroll (#238): hacia
  // arriba tapaba las filas de encima, que es lo que el agente estaba mirando.
  const up = below < MENU_MIN_HEIGHT && above > below;

  return {
    kind: 'fixed',
    left: row.left + GAP,
    width: row.width - 2 * GAP,
    top: up ? null : top,
    bottom: up ? viewportHeight - row.top + GAP : null,
    maxHeight: Math.max(MENU_MIN_HEIGHT, Math.min(MENU_MAX_HEIGHT, up ? above : below)),
  };
};
