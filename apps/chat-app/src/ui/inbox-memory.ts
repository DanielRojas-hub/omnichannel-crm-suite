import type { AssigneeTab, SortOption, StatusFilter } from './chat-types';

// LO QUE LA BANDEJA RECUERDA DE UNA VISITA A LA SIGUIENTE
//
// Hasta ahora no recordaba nada: pestaña, estado, orden, filtros y conversación
// abierta volvían al valor por defecto en cada montaje. Un agente que trabaja en
// «Mías · Pendientes · más tiempo esperando» tenía que rehacer esa elección cada
// vez que entraba en la bandeja, incluso volviendo de mirar una ficha.
//
// `localStorage` **sí funciona** dentro del sandbox (medido en ADR-0001), pero no
// es el del navegador tal cual. El iframe no tiene origen propio: el renderer de
// Twenty lo sustituye por uno que guarda en el `localStorage` del host con el
// prefijo `frontComponentStorage:<app>:<usuario>:`, y cada montaje parte de una
// copia tomada al montar. O sea que lo comparten **todos los front components de
// esta app** para ese usuario y ese navegador —así le deja el comando «Abrir
// conversación» a la bandeja la conversación que tiene que abrir (#12)—, y no
// viaja a otro dispositivo ni lo ve el servidor.
//
// TODO LO QUE SE LEE SE VALIDA
// Lo de `localStorage` es texto que alguien pudo editar, y sobre todo es texto
// que **escribió una versión anterior de este código**. Un valor que ya no
// existe —una pestaña que se quitó, un orden que se renombró— entraría como
// estado imposible y dejaría la bandeja pidiendo un filtro que el servidor no
// entiende. Por eso nada se lee sin contrastarlo contra los valores válidos de
// hoy, y lo que no cuadra cae al valor por defecto en silencio: es preferencia,
// no dato.

const CLAVE = 'chat-bandeja-v1';

export type InboxMemory = {
  tab: AssigneeTab;
  status: StatusFilter;
  sort: SortOption;
  label: string | null;
  inboxName: string | null;
  /** El id de Twenty de la última conversación abierta. */
  selectedId: string | null;
};

export const DEFAULTS: InboxMemory = {
  tab: 'all',
  status: 'open',
  sort: 'lastActivityDesc',
  label: null,
  inboxName: null,
  selectedId: null,
};

// Los válidos van como `Record<Union, true>` y no como array, y la diferencia es
// la que separa un fallo ruidoso de uno silencioso: si mañana alguien añade una
// ordenación a `SortOption` y no la añade aquí, **el typecheck se cae**. Con un
// array, la ordenación nueva se guardaría bien y al volver a entrar caería al
// valor por defecto sin que nada lo dijera. Es la misma pieza que el `never` del
// receptor de webhooks.
const TABS: Record<InboxMemory['tab'], true> = {
  all: true,
  mine: true,
  unassigned: true,
};

const STATUSES: Record<StatusFilter, true> = {
  open: true,
  unattended: true,
  pending: true,
  snoozed: true,
  resolved: true,
  all: true,
};

const SORTS: Record<SortOption, true> = {
  lastActivityDesc: true,
  lastActivityAsc: true,
  createdDesc: true,
  createdAsc: true,
  waitingLongest: true,
  unread: true,
};

const unoDe = <T extends string>(
  validos: Record<T, true>,
  valor: unknown,
  porDefecto: T,
): T =>
  // `Object.hasOwn` sería lo natural y no se puede: el tsconfig apunta a es2020 y
  // ahí no existe. El typecheck lo cazó; en local corría igual, porque el Node
  // que ejecuta las pruebas sí lo tiene.
  typeof valor === 'string' && (validos as Record<string, true | undefined>)[valor]
    ? (valor as T)
    : porDefecto;

// Se devuelve recortado: un `'  Telegram  '` guardado por descuido no casaría
// con el nombre del catálogo y el filtro no encontraría nada.
const textoONulo = (valor: unknown): string | null => {
  if (typeof valor !== 'string') return null;

  const limpio = valor.trim();

  return limpio === '' ? null : limpio;
};

/** Interpreta lo guardado. Nunca lanza: lo que no cuadre cae al valor por defecto. */
export const parseMemory = (crudo: string | null): InboxMemory => {
  if (!crudo) return DEFAULTS;

  let leido: unknown;

  try {
    leido = JSON.parse(crudo);
  } catch {
    return DEFAULTS;
  }

  if (typeof leido !== 'object' || leido === null) return DEFAULTS;

  const dato = leido as Record<string, unknown>;

  return {
    tab: unoDe(TABS, dato.tab, DEFAULTS.tab),
    status: unoDe(STATUSES, dato.status, DEFAULTS.status),
    sort: unoDe(SORTS, dato.sort, DEFAULTS.sort),
    label: textoONulo(dato.label),
    inboxName: textoONulo(dato.inboxName),
    selectedId: textoONulo(dato.selectedId),
  };
};

/**
 * Lee lo recordado.
 *
 * El try/catch no es adorno: en un iframe con las cookies de terceros
 * bloqueadas, **el propio acceso a `localStorage` lanza**, no devuelve null. Sin
 * capturarlo, la bandeja no montaría en ese navegador.
 */
export const readMemory = (): InboxMemory => {
  try {
    return parseMemory(localStorage.getItem(CLAVE));
  } catch {
    return DEFAULTS;
  }
};

/** Guarda. Falla en silencio a propósito: perder una preferencia no es un error que mostrar. */
export const writeMemory = (memoria: InboxMemory): void => {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(memoria));
  } catch {
    // Modo privado, cuota llena, o el acceso bloqueado. No hay nada que hacer.
  }
};

/**
 * Deja apuntada la conversación que la bandeja tiene que abrir al montar.
 *
 * Lo usa el comando «Abrir conversación» de un aviso (#12). Conserva el resto de
 * lo recordado, así que la bandeja vuelve con su pestaña y sus filtros; si la
 * conversación no cae en ellos, la trae igual (`fetchConversation`, #40).
 */
export const rememberSelectedConversation = (conversationId: string): void =>
  writeMemory({ ...readMemory(), selectedId: conversationId });
