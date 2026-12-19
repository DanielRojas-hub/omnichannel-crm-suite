import { isOutgoing } from './chat-format';
import type { Conversation, Message } from './chat-types';

// LA LÓGICA PURA DE LA BANDEJA, FUERA DEL COMPONENTE PARA PODER PROBARLA
//
// Todo lo de este fichero son funciones sin estado, sin red y sin React: se les
// da un array y devuelven otro. Vivían dentro de `inbox.front-component.tsx`, y
// ahí no había forma de escribirles una prueba sin arrastrar React, styled-
// components y el SDK entero al proceso de test.
//
// Y son justo las que más falta hacía cubrir: sus fallos no salen en rojo en
// ninguna parte, salen como burbujas duplicadas, burbujas que desaparecen o
// cambios optimistas que se revierten solos. Las sondas de contrato no las ven
// porque no miran la pantalla.
//
// La regla para lo que entra aquí: si necesita un hook, no entra.

/**
 * Un mensaje que el agente ya mandó y que todavía no ha vuelto por el webhook.
 *
 * NO VIVE DENTRO DE `messages`. El hilo se reemplaza entero en cada relectura, y
 * meter fantasmas en ese array obligaría a reconciliar dos listas en cada tick.
 * Viven aparte y se funden **en el render**, así que `loadThread` puede seguir
 * siendo el reemplazo tonto que era.
 */
export type Pending = {
  key: string;
  conversationId: string;
  content: string;
  isPrivate: boolean;
  createdAt: number;
  /** Id que devolvió Chatwoot al aceptar el POST. Es la clave del cotejo. */
  chatwootMessageId: number | null;
  /** El id de Chatwoot del mensaje que cita, para pintar la cita desde el primer momento (#293). */
  inReplyToId?: number | null;
  state: 'sending' | 'sent' | 'unconfirmed';
};

/** Un cambio optimista sobre una conversación, con su fecha de caducidad. */
export type Hold = {
  values: Partial<Conversation>;
  before: Partial<Conversation>;
  until: number;
};

export const ghostOf = (entry: Pending): Message => ({
  // `pending:` delante para que no pueda chocar con un uuid del espejo.
  id: `pending:${entry.key}`,
  content: entry.content,
  author: 'agent',
  messageType: 'OUTGOING',
  contentType: 'TEXT',
  deliveryStatus: null,
  // Vacío a propósito: el componente no sabe cómo se llama uno en Chatwoot, y
  // no hace falta que lo sepa. Ver el comentario de la agrupación en ChatThread.
  senderName: null,
  // Tiene que ser una fecha de verdad: con `sentAt` nulo, `dayKey` devuelve
  // cadena vacía y el hilo pinta un separador de día en blanco.
  sentAt: new Date(entry.createdAt).toISOString(),
  // Innegociable. Una nota que se pinte como mensaje al cliente es el fallo del
  // que avisa el comentario de la burbuja en ChatThread.
  isPrivate: entry.isPrivate,
  isDeleted: false,
  externalError: null,
  chatwootMessageId: entry.chatwootMessageId,
  // La cita, si respondió citando (#293): el hilo la resuelve como la de
  // cualquier otro mensaje. Y lo firma él, no un bot.
  inReplyToId: entry.inReplyToId ?? null,
  senderType: 'user',
  localState: entry.state === 'unconfirmed' ? 'unconfirmed' : 'sending',
});

/** Margen del cotejo de reserva por contenido, cuando no hay id que cotejar. */
const ECHO_MATCH_SLACK_MS = 5000;

/**
 * ¿Ya volvió del servidor este mensaje optimista?
 *
 * Camino bueno: por `chatwootMessageId`. El POST a Chatwoot devuelve el mensaje
 * creado con su id —`callChatwoot` entrega el cuerpo crudo y `chatOperation` no
 * lo recorta— y ese id es la misma clave con la que el espejo desduplica. Es
 * exacto, no heurístico.
 *
 * Camino de reserva, por si algún día dejara de venir: cotejo por contenido
 * dentro de una ventana. La condición de «no reclamado» es lo único que evita
 * que dos mensajes idénticos mandados seguidos colapsen en una sola burbuja.
 */
export const echoOf = (
  entry: Pending,
  rows: Message[],
  claimed: Set<string>,
): Message | null => {
  if (entry.chatwootMessageId !== null) {
    return (
      rows.find(
        (message) => message.chatwootMessageId === entry.chatwootMessageId,
      ) ?? null
    );
  }

  const text = entry.content.trim();
  const floor = entry.createdAt - ECHO_MATCH_SLACK_MS;

  return (
    rows.find(
      (message) =>
        !claimed.has(message.id) &&
        isOutgoing(message) &&
        (message.isPrivate === true) === entry.isPrivate &&
        (message.content ?? '').trim() === text &&
        (message.sentAt ? Date.parse(message.sentAt) : 0) >= floor,
    ) ?? null
  );
};

/** Los pendientes que todavía no tienen eco, en orden. */
export const unechoed = (entries: Pending[], rows: Message[]): Pending[] => {
  const claimed = new Set<string>();

  return entries.filter((entry) => {
    const echo = echoOf(entry, rows, claimed);

    if (echo) {
      claimed.add(echo.id);

      return false;
    }

    return true;
  });
};

/**
 * Funde la ventana recién leída con lo que ya había.
 *
 * Antes el refresco hacía un reemplazo total, así que a los pocos segundos de
 * pulsar «cargar mensajes anteriores» las páginas viejas desaparecían solas. Se
 * ancla por **identidad de fila** y no por fecha, porque `sentAt` puede ser nulo
 * y porque un mensaje editado cambia de contenido pero no de id.
 *
 * Si el ancla no está, la ventana nueva no solapa con lo que había —han entrado
 * más mensajes de los que caben en una página— y lo viejo ya no es contiguo:
 * entonces sí se reemplaza.
 */
export const mergeMessages = (
  previous: Message[],
  fresh: Message[],
): { messages: Message[]; replaced: boolean } => {
  if (fresh.length === 0) return { messages: previous, replaced: false };
  if (previous.length === 0) return { messages: fresh, replaced: true };

  const anchor = previous.findIndex((message) => message.id === fresh[0].id);

  return anchor === -1
    ? { messages: fresh, replaced: true }
    : { messages: [...previous.slice(0, anchor), ...fresh], replaced: false };
};

/** A partir de aquí una burbuja sin eco deja de decir «enviando». */
export const ECHO_GRACE_MS = 12_000;

/** Y a partir de aquí se retira: a los diez minutos, si no está, no está. */
export const PENDING_MAX_AGE_MS = 10 * 60_000;

/**
 * Envejece los pendientes: se retiran los que pasaron de diez minutos, y los
 * enviados sin eco pasan a «sin confirmar».
 *
 * Devuelve **el mismo array** cuando no cambia nada: con la bandeja quieta, un
 * array nuevo en cada latido sería un repintado por segundo.
 */
export const agePending = (entries: Pending[], now: number): Pending[] => {
  if (entries.length === 0) return entries;

  let touched = false;

  const next = entries
    .filter((entry) => {
      const keep = now - entry.createdAt < PENDING_MAX_AGE_MS;

      if (!keep) touched = true;

      return keep;
    })
    .map((entry) => {
      if (entry.state === 'sent' && now - entry.createdAt > ECHO_GRACE_MS) {
        touched = true;

        return { ...entry, state: 'unconfirmed' as const };
      }

      return entry;
    });

  return touched ? next : entries;
};

/**
 * Retira los pendientes de una conversación cuyo eco ya está en su hilo. Los de
 * otras conversaciones no se tocan, y sin cambios devuelve el mismo array.
 */
export const prunePendingFor = (
  entries: Pending[],
  conversationId: string,
  rows: Message[],
): Pending[] => {
  const mine = entries.filter((entry) => entry.conversationId === conversationId);

  if (mine.length === 0) return entries;

  const survivors = new Set(unechoed(mine, rows).map((entry) => entry.key));
  const next = entries.filter(
    (entry) => entry.conversationId !== conversationId || survivors.has(entry.key),
  );

  return next.length === entries.length ? entries : next;
};

/**
 * Lo que queda de un pendiente cuando su envío falla: se quita, salvo que la
 * petición ni contestara y se pidiera conservarlo, que entonces se queda «sin
 * confirmar» porque no se sabe si salió y quitarlo invitaría a repetirlo.
 */
export const failPendingIn = (entries: Pending[], key: string, keepAsUnconfirmed: boolean): Pending[] =>
  keepAsUnconfirmed
    ? entries.map((entry) => (entry.key === key ? { ...entry, state: 'unconfirmed' as const } : entry))
    : entries.filter((entry) => entry.key !== key);

/** Un pendiente que Chatwoot aceptó, con el id que devolvió: la clave del cotejo con el eco. */
export const confirmPendingIn = (
  entries: Pending[],
  key: string,
  chatwootMessageId: number | null,
): Pending[] =>
  entries.map((entry) => (entry.key === key ? { ...entry, state: 'sent' as const, chatwootMessageId } : entry));

/** Cuánto se sostiene un cambio optimista sobre la conversación antes de ceder. */
export const HOLD_MS = 10_000;

/**
 * El cambio optimista de `patch` sobre la fila de hoy: lo que se pone, lo que
 * había —para revertir **solo eso** si la operación falla— y cuándo caduca.
 */
export const holdFor = (
  row: Conversation | undefined,
  patch: Partial<Conversation>,
  now: number,
): Hold => {
  const before: Partial<Conversation> = {};

  for (const key of Object.keys(patch) as (keyof Conversation)[]) {
    (before as Record<string, unknown>)[key] = row ? row[key] : null;
  }

  return { values: patch, before, until: now + HOLD_MS };
};

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Dos fechas ISO son el mismo instante si caen en el mismo segundo: Chatwoot
 * guarda segundos, y el espejo devuelve `…:53.000Z` para lo que se mandó como
 * `…:53.437Z`. Comparadas como texto no coincidían nunca (#223).
 */
const sameInstant = (left: unknown, right: unknown): boolean =>
  typeof left === 'string' &&
  typeof right === 'string' &&
  INSTANT.test(left) &&
  INSTANT.test(right) &&
  Math.floor(Date.parse(left) / 1000) === Math.floor(Date.parse(right) / 1000);

export const sameValue = (left: unknown, right: unknown): boolean =>
  left === right || sameInstant(left, right) || JSON.stringify(left ?? null) === JSON.stringify(right ?? null);

/**
 * Repone los cambios optimistas vivos sobre las filas que acaban de llegar.
 *
 * Sin esto la fase entera **empeora** la bandeja: entre que se aplica el parche y
 * que el webhook lo espeja pasa más de un latido, así que el cambio se desharía
 * durante un segundo para volver después. Un parpadeo es peor que esperar.
 *
 * Un hold se retira cuando la fila ya trae el valor —eco confirmado— o cuando
 * vence, y al vencer gana el servidor **y se dice**. Un optimismo sin fecha de
 * caducidad es exactamente el que miente. Devuelve **cuáles** vencieron: el
 * aviso va con el nombre de esa conversación, no encima del hilo que esté
 * abierto, que puede ser otro (#223).
 */
export const applyHolds = (
  rows: Conversation[],
  holds: Map<string, Hold>,
  now: number,
): { rows: Conversation[]; expired: string[] } => {
  if (holds.size === 0) return { rows, expired: [] };

  const expired: string[] = [];

  const next = rows.map((row) => {
    const hold = holds.get(row.id);

    if (!hold) return row;

    const keys = Object.keys(hold.values) as (keyof Conversation)[];
    const arrived = keys.every((key) => sameValue(row[key], hold.values[key]));

    if (arrived) {
      holds.delete(row.id);

      return row;
    }

    if (now > hold.until) {
      holds.delete(row.id);
      expired.push(row.id);

      return row;
    }

    return { ...row, ...hold.values };
  });

  return { rows: next, expired };
};

/**
 * Mantiene en la lista la conversación abierta aunque haya dejado de cumplir el
 * filtro.
 *
 * Resolver desde «Abiertas» la saca del conjunto. Sin esto, el hilo que el agente
 * está mirando se desmonta en el mismo gesto de resolverla — y con el latido
 * pasaría a un segundo en vez de a 1200 ms, o sea peor que antes.
 */
export const anchorSelected = (
  rows: Conversation[],
  selectedId: string | null,
  previous: Conversation[],
): { rows: Conversation[]; outOfFilterId: string | null } => {
  if (!selectedId || rows.some((row) => row.id === selectedId)) {
    return { rows, outOfFilterId: null };
  }

  const kept = previous.find((row) => row.id === selectedId);

  return kept
    ? { rows: [...rows, kept], outOfFilterId: selectedId }
    : { rows, outOfFilterId: null };
};
