// Chatwoot mezcla dos formatos de fecha en el mismo payload, y confundirlos
// llena el CRM de conversaciones que llevan esperando desde 1970.
//
// `Conversations::EventDataPresenter` pasa unos campos por `.to_i` —epoch en
// segundos— y otros los deja como fecha, que JSON serializa a ISO 8601. Y el
// truco venenoso: `nil.to_i` en Ruby es **0**, no null. Así que un
// `waiting_since` vacío no llega como `null`, llega como `0`, que es una fecha
// perfectamente válida y perfectamente falsa.

const EPOCH_SECONDS_LOWER_BOUND = 1;

/** Fecha que puede faltar. Devuelve null en vez de inventarse el ahora. */
export const toIsoDateOrNull = (
  value: string | number | null | undefined,
): string | null => {
  if (value === null || value === undefined) return null;

  if (typeof value === 'number') {
    // El 0 de `nil.to_i`. También descarta negativos, que no significan nada acá.
    if (value < EPOCH_SECONDS_LOWER_BOUND) return null;

    return new Date(value * 1000).toISOString();
  }

  const trimmed = value.trim();

  if (trimmed === '') return null;

  const parsed = new Date(trimmed);

  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
};

/**
 * La misma fecha, truncada al segundo.
 *
 * Es para `first_reply_created_at`, el **único** campo que Chatwoot serializa
 * distinto según por dónde venga: el webhook manda el datetime entero
 * —`event_data_presenter.rb:17`, que JSON convierte a ISO con milisegundos— y
 * la API REST lo pasa por `.to_i` —`_conversation.json.jbuilder:55`, segundos
 * pelados—. Todos los demás campos de fecha van con `.to_i` en los dos lados,
 * o crudos en los dos.
 *
 * Para `onlyChanged` esos son dos instantes distintos, así que el espejo
 * reescribía el campo en cada vuelta: medido en tcs, 77 entradas en una sola
 * conversación alternando `…46.229Z` (webhook) y `…46.000Z` (el barrido
 * `chat-reconcile`, que lee por REST cada quince minutos), más algún par a 21 ms
 * de distancia cuando dos manejadores leían la fila a la vez (#149).
 *
 * Truncar al segundo hace que las dos fuentes digan lo mismo y el campo deje de
 * moverse. Lo que se pierde son menos de mil milisegundos en «cuándo se
 * contestó por primera vez», que no cambia ninguna decisión: el SLA se mide en
 * minutos.
 */
export const toIsoSecondsOrNull = (
  value: string | number | null | undefined,
): string | null => {
  const iso = toIsoDateOrNull(value);

  if (iso === null) return null;

  const instant = new Date(iso).getTime();

  return new Date(Math.floor(instant / 1000) * 1000).toISOString();
};

/**
 * Para campos que siempre tienen que valer algo, como la hora del último
 * mensaje: si el payload no la trae, la hora de recepción es la mejor
 * aproximación disponible y es mejor que dejar la conversación sin ordenar.
 */
export const toIsoDate = (value: string | number | null | undefined): string =>
  toIsoDateOrNull(value) ?? new Date().toISOString();
