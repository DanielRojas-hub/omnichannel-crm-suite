import { CoreApiClient } from 'twenty-client-sdk/core';
import { kv } from 'twenty-sdk/logic-function';

import { lostWebhooksAlertKey, silentInboxesAlertKey } from 'src/constants/universal-identifiers';

import { NO_READER, when } from './notice-texts';
import { notifyInfraOnce } from './notify';

// EL CHIVATO DEL BARRIDO (#28)
//
// El barrido ya sabía cuándo se perdía algo: devuelve cuántas conversaciones y
// mensajes tuvo que reponer, y una pasada sana da cero. Pero ese número no iba a
// ninguna parte. Los tres fallos más caros de la evaluación del 2026-09-08 —el
// worker caído, la señal de entrega enmascarada, Twilio sin recibir— se veían
// igual desde fuera: «no pasa nada».
//
// Así que dos avisos, sin conversación ni destinatario —«para quien lo vea», en la
// vista de avisos sin leer—, con los umbrales que eligió el usuario el 2026-09-12:
//
//   · WEBHOOKS PERDIDOS. Una pasada que repone 5 mensajes o más, o que repone
//     algo dos pasadas seguidas. Un mensaje suelto es una carrera normal entre el
//     webhook y el barrido, o el hueco de un despliegue: al reiniciar las logic
//     functions, alguno cae ahí.
//   · BANDEJA EN SILENCIO. El otro lado, que el relleno no ve: si Twilio apunta a
//     un túnel muerto, Chatwoot tampoco tiene los mensajes y no hay nada que
//     reponer. Avisa una bandeja activa que ya recibió algo y lleva 48 horas sin
//     recibir nada. Una que nunca recibió no tiene con qué compararse.
//
// Un aviso por avería, no uno cada quince minutos: el estado vive en el key-value
// del workspace. Una pasada limpia cierra la avería de webhooks; un mensaje
// entrante nuevo cierra el silencio de su bandeja.

/** Mensajes repuestos en una sola pasada a partir de los que ya es una avería. */
export const LOST_WEBHOOKS_MIN_MESSAGES = 5;

/** Horas sin un mensaje entrante a partir de las que una bandeja se da por caída. */
export const SILENCE_HOURS = 48;

/**
 * Cuántas conversaciones de una bandeja, las de actividad más reciente, se miran
 * para encontrar su último entrante: los mensajes se buscan por conversación,
 * igual que en el resto de la app. Para equivocarse harían falta más de cien
 * conversaciones seguidas sin un solo entrante, como un envío masivo que nadie
 * contestó.
 */
const RECENT_CONVERSATIONS = 100;

export type StateStore<T> = {
  read: () => Promise<T | null>;
  write: (value: T) => Promise<void>;
};

const kvStore = <T>(key: string): StateStore<T> => ({
  read: async () => (await kv.get<T>(key, { scope: 'WORKSPACE' })) ?? null,
  write: async (value) => {
    await kv.set(key, value, { scope: 'WORKSPACE' });
  },
});

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 200);

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// ─── Webhooks perdidos ──────────────────────────────────────────────────────────

export type SweepCounters = {
  checked: number;
  conversationsCreated: number;
  messagesBackfilled: number;
};

export type LostWebhooksState = {
  /** Conversaciones más mensajes repuestos en la pasada anterior. */
  repairedLastSweep: number;
  /** Si la avería en curso ya tiene su aviso. */
  alerted: boolean;
};

export type LostWebhooksOutcome = 'avisado' | 'avería ya avisada' | 'vigilando' | 'sin avería' | 'sin datos';

/** La regla entera, sin tocar nada: qué hacer con lo que repuso esta pasada. */
export const decideLostWebhooks = (
  previous: LostWebhooksState | null,
  counters: SweepCounters,
): { outcome: LostWebhooksOutcome; next: LostWebhooksState } => {
  const before = previous ?? { repairedLastSweep: 0, alerted: false };
  const repaired = counters.conversationsCreated + counters.messagesBackfilled;

  // Una pasada limpia cierra la avería: la próxima vuelve a avisar.
  if (repaired === 0) return { outcome: 'sin avería', next: { repairedLastSweep: 0, alerted: false } };

  const breach = counters.messagesBackfilled >= LOST_WEBHOOKS_MIN_MESSAGES || before.repairedLastSweep > 0;
  const next = { repairedLastSweep: repaired, alerted: before.alerted || breach };

  if (!breach) return { outcome: 'vigilando', next };

  return { outcome: before.alerted ? 'avería ya avisada' : 'avisado', next };
};

const describeRepaired = ({ conversationsCreated, messagesBackfilled }: SweepCounters) =>
  [
    messagesBackfilled > 0 ? plural(messagesBackfilled, 'mensaje', 'mensajes') : null,
    conversationsCreated > 0 ? plural(conversationsCreated, 'conversación', 'conversaciones') : null,
  ]
    .filter(Boolean)
    .join(' y ');

export const alertLostWebhooks = async (
  counters: SweepCounters,
  client: CoreApiClient = new CoreApiClient(),
  store: StateStore<LostWebhooksState> = kvStore(lostWebhooksAlertKey),
  now: Date = new Date(),
): Promise<LostWebhooksOutcome> => {
  // Sin nada listado —Chatwoot no contestó, o la cuenta no tiene conversaciones—
  // la pasada no dice nada: ni abre ni cierra una avería.
  if (counters.checked === 0) return 'sin datos';

  const previous = await store.read();
  const { outcome, next } = decideLostWebhooks(previous, counters);

  if (outcome === 'avisado') {
    const again = (previous?.repairedLastSweep ?? 0) > 0 ? ' La pasada anterior también tuvo que reponer.' : '';

    await notifyInfraOnce(client, {
      kind: 'WEBHOOKS_LOST',
      title: 'Se perdieron webhooks de Chatwoot',
      body: `El barrido repuso ${describeRepaired(counters)} que el webhook no había traído.${again} Conviene mirar si Chatwoot sigue entregando los webhooks a Twenty.`,
      occurredAt: now.toISOString(),
    });
  }

  await store.write(next);

  return outcome;
};

// ─── Bandejas en silencio ───────────────────────────────────────────────────────

export type InboxActivity = {
  id: string;
  name: string;
  /** El último mensaje entrante del espejo en esa bandeja; `null` si nunca recibió. */
  lastIncomingAt: string | null;
};

/** Cada bandeja en silencio que ya tiene aviso, con el último entrante que tenía entonces. */
export type SilentInboxesState = Record<string, string>;

export const findSilentInboxes = (
  inboxes: InboxActivity[],
  alerted: SilentInboxesState | null,
  now: Date,
): { toNotify: InboxActivity[]; next: SilentInboxesState } => {
  const limit = now.getTime() - SILENCE_HOURS * 60 * 60 * 1000;
  const next: SilentInboxesState = {};
  const toNotify: InboxActivity[] = [];

  for (const inbox of inboxes) {
    const last = inbox.lastIncomingAt ? Date.parse(inbox.lastIncomingAt) : Number.NaN;

    // Sin un entrante nunca, o recibiendo con normalidad: nada que avisar, y fuera
    // del estado, para que un silencio futuro vuelva a avisar.
    if (Number.isNaN(last) || last > limit || !inbox.lastIncomingAt) continue;

    next[inbox.id] = inbox.lastIncomingAt;

    if (alerted?.[inbox.id] !== inbox.lastIncomingAt) toNotify.push(inbox);
  }

  return { toNotify, next };
};

const loadInboxActivity = async (client: CoreApiClient): Promise<InboxActivity[]> => {
  const inboxes = await client.query({
    chatInboxes: {
      __args: { filter: { isActive: { eq: true } }, first: 200 },
      edges: { node: { id: true, name: true } },
    },
  });

  const activity: InboxActivity[] = [];

  for (const edge of (inboxes.chatInboxes?.edges ?? []) as { node?: { id?: string; name?: string | null } }[]) {
    const inboxId = edge.node?.id;

    if (!inboxId) continue;

    const conversations = await client.query({
      chatConversations: {
        __args: {
          filter: { chatInboxId: { eq: inboxId } },
          orderBy: [{ lastMessageAt: 'DescNullsLast' as const }],
          first: RECENT_CONVERSATIONS,
        },
        edges: { node: { id: true } },
      },
    });

    const ids = ((conversations.chatConversations?.edges ?? []) as { node?: { id?: string } }[])
      .map((conversation) => conversation.node?.id)
      .filter((id): id is string => typeof id === 'string');

    let lastIncomingAt: string | null = null;

    if (ids.length > 0) {
      const messages = await client.query({
        chatMessages: {
          __args: {
            filter: { and: [{ chatConversationId: { in: ids } }, { messageType: { eq: 'INCOMING' as const } }] },
            orderBy: [{ sentAt: 'DescNullsLast' as const }],
            first: 1,
          },
          edges: { node: { sentAt: true } },
        },
      });

      const [latest] = (messages.chatMessages?.edges ?? []) as { node?: { sentAt?: string | null } }[];

      lastIncomingAt = latest?.node?.sentAt ?? null;
    }

    activity.push({ id: inboxId, name: edge.node?.name?.trim() || 'sin nombre', lastIncomingAt });
  }

  return activity;
};


export const alertSilentInboxes = async (
  client: CoreApiClient = new CoreApiClient(),
  store: StateStore<SilentInboxesState> = kvStore(silentInboxesAlertKey),
  now: Date = new Date(),
): Promise<number> => {
  const { toNotify, next } = findSilentInboxes(await loadInboxActivity(client), await store.read(), now);

  for (const inbox of toNotify) {
    await notifyInfraOnce(client, {
      kind: 'INBOX_SILENT',
      title: `La bandeja «${inbox.name}» no recibe mensajes`,
      body: `El último mensaje entrante es del ${when(inbox.lastIncomingAt as string, NO_READER)}, hace más de ${SILENCE_HOURS} horas. Si no es normal en esta bandeja, conviene mirar si el canal sigue entregando a Chatwoot: el webhook del proveedor, el túnel o el token.`,
      occurredAt: now.toISOString(),
    });
  }

  await store.write(next);

  return toNotify.length;
};

// ─── Las dos, al final del barrido ──────────────────────────────────────────────

export type SweepAlerts = {
  lostWebhooks: LostWebhooksOutcome;
  /** Bandejas en silencio avisadas en esta pasada. */
  silentInboxes: number;
  skipped?: string;
};

/** Cada aviso con su propio fallo blando: que uno falle no calla al otro ni tumba el barrido. */
export const watchSweep = async (
  counters: SweepCounters,
  client: CoreApiClient = new CoreApiClient(),
): Promise<SweepAlerts> => {
  const result: SweepAlerts = { lostWebhooks: 'sin datos', silentInboxes: 0 };
  const skipped: string[] = [];

  try {
    result.lostWebhooks = await alertLostWebhooks(counters, client);
  } catch (error) {
    skipped.push(`webhooks: ${reason(error)}`);
  }

  try {
    result.silentInboxes = await alertSilentInboxes(client);
  } catch (error) {
    skipped.push(`silencio: ${reason(error)}`);
  }

  return skipped.length > 0 ? { ...result, skipped: skipped.join(' · ') } : result;
};
