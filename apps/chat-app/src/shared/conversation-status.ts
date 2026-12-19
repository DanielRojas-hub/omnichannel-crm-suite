// El estado de una conversación, en los dos idiomas que se hablan aquí.
//
// Chatwoot lo dice en minúsculas (`open`, `pending`, `snoozed`, `resolved`), y
// su API lo pide así. El espejo lo guarda en un SELECT, y Twenty obliga a que el
// valor de una opción vaya en MAYÚSCULAS (`isSnakeCaseString` en
// `validate-enum-flat-field-metadata.util.ts`). Se traduce en la frontera, en los
// dos sentidos, con estas dos funciones y no a mano (#72).

export const CHATWOOT_STATUSES = ['open', 'pending', 'snoozed', 'resolved'] as const;

export type ChatwootStatus = (typeof CHATWOOT_STATUSES)[number];

/** Como lo guarda el espejo. */
export type ConversationStatus = Uppercase<ChatwootStatus>;

const isChatwootStatus = (value: string): value is ChatwootStatus =>
  (CHATWOOT_STATUSES as readonly string[]).includes(value);

/**
 * Al espejo. Acepta el valor de Chatwoot o el del espejo, y devuelve `null` si
 * no es ninguno de los cuatro: un valor raro no entra en el SELECT, donde daría
 * error, sino que se deja sin escribir.
 */
export const mirrorStatusOf = (value: unknown): ConversationStatus | null => {
  if (typeof value !== 'string') return null;

  const lower = value.trim().toLowerCase();

  return isChatwootStatus(lower) ? (lower.toUpperCase() as ConversationStatus) : null;
};

/** A Chatwoot. Acepta también el valor del espejo, que es lo que leen la ficha y la IA. */
export const chatwootStatusOf = (value: unknown): ChatwootStatus | null => {
  const mirror = mirrorStatusOf(value);

  return mirror === null ? null : (mirror.toLowerCase() as ChatwootStatus);
};
