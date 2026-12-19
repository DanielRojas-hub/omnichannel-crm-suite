// Cuándo y con qué nombre se encola la reposición de las líneas de actividad de
// una conversación (chat-activity-backfill.logic-function.ts, #238).

/** Unos segundos: el trabajo de Chatwoot que las escribe suele tardar menos de uno. */
export const ACTIVITY_BACKFILL_DELAY_MS = 3_000;

/** Una ráfaga de cambios —estado, asignado, prioridad— dentro de esta ventana va en un solo trabajo. */
export const ACTIVITY_BACKFILL_WINDOW_MS = 10_000;

/** El id del trabajo: el mismo para los eventos de una conversación en la misma ventana, así la cola no repite. */
export const activityBackfillJobId = (conversationId: number, now: number): string =>
  `chat-activity-${conversationId}-${Math.floor(now / ACTIVITY_BACKFILL_WINDOW_MS)}`;
