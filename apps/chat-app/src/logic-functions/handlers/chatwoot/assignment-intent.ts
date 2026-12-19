import { kv } from 'twenty-sdk/logic-function';

// UN CAMBIO DE ASIGNADO QUE HACE LA PROPIA APP (#222)
//
// El webhook que trae una asignación se la anuncia al nuevo asignado con un
// aviso ASSIGNED (mirror-conversation.ts). Algunas asignaciones las provoca la
// app, y anunciarlas es ruido, o directamente falso:
//   · al reabrir, Chatwoot 4.18 le da la conversación a quien reabre
//     (`handle_human_open`), y la app se la devuelve enseguida a quien la tenía
//     (operations.ts, `toggleStatus`): ninguno de los dos movimientos es noticia;
//   · quien se asigna una conversación ya lo sabe (`assignToSelf`).
//
// La operación apunta, antes de actuar, quién puede quedar de asignado en esa
// conversación como efecto de lo que hace, y el webhook no le avisa. El `kv` no
// caduca, así que la nota lleva su propia caducidad: un minuto, de sobra para un
// webhook, y pasado ese tiempo ya no silencia nada.

export type IntentStore = {
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: unknown) => Promise<void>;
  delete: (key: string) => Promise<unknown>;
};

const kvStore: IntentStore = {
  get: (key) => kv.get(key, { scope: 'WORKSPACE' }),
  set: (key, value) => kv.set(key, value, { scope: 'WORKSPACE' }),
  delete: (key) => kv.delete(key, { scope: 'WORKSPACE' }),
};

export const INTENT_LIFETIME_MS = 60_000;

const keyOf = (conversationId: number) => `chat:expected-assignees:${conversationId}`;

type Intent = { assignees: (number | null)[]; until: number };

/**
 * Antes de la operación: estos usuarios de Chatwoot (null, nadie) pueden quedar
 * de asignados en la conversación, y será cosa de la app. Si la nota no se puede
 * escribir, lo peor que pasa es un aviso de más: no se detiene la operación.
 */
export const expectAssignees = async (
  conversationId: number,
  assignees: (number | null)[],
  { store = kvStore, now = Date.now() }: { store?: IntentStore; now?: number } = {},
): Promise<void> => {
  try {
    await store.set(keyOf(conversationId), { assignees, until: now + INTENT_LIFETIME_MS } satisfies Intent);
  } catch {
    // Sin nota, el webhook avisa como siempre.
  }
};

/** En el webhook: si este asignado viene de una operación de la propia app. */
export const isExpectedAssignee = async (
  conversationId: number,
  assignee: number | null,
  { store = kvStore, now = Date.now() }: { store?: IntentStore; now?: number } = {},
): Promise<boolean> => {
  try {
    const intent = (await store.get(keyOf(conversationId))) as Intent | null;

    if (!intent || typeof intent.until !== 'number' || !Array.isArray(intent.assignees)) return false;

    if (intent.until < now) {
      // Caducada: ya no silencia nada, y se quita para que no quede de recuerdo.
      await store.delete(keyOf(conversationId));

      return false;
    }

    return intent.assignees.includes(assignee);
  } catch {
    return false;
  }
};
