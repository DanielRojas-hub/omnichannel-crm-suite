import { mirrorStatusOf } from 'src/shared/conversation-status';

// Cálculo del SLA.
//
// En Chatwoot el SLA es de pago: la flag `sla` es premium y su implementación
// vive entera en `enterprise/`. Pero lo que hace falta para calcularlo ya viaja
// gratis en cada webhook:
//
//   `waiting_since`            desde cuándo el cliente espera respuesta
//   `first_reply_created_at`   si alguna vez se le contestó
//
// Con eso, un plazo es una resta. Lo que compra la licencia de Chatwoot son las
// políticas por bandeja, los horarios laborales y los informes; el semáforo que
// un agente mira para saber qué se le está escapando, no.

const DEFAULT_FIRST_RESPONSE_MINUTES = 60;
const DEFAULT_NEXT_RESPONSE_MINUTES = 120;

/** A partir de qué fracción del plazo se avisa de que está por vencer. */
const DUE_SOON_FRACTION = 0.75;

export type SlaState = 'ON_TIME' | 'DUE_SOON' | 'BREACHED';

export type SlaVerdict = {
  slaDueAt: string | null;
  slaState: SlaState | null;
};

const minutesFromEnv = (name: string, fallback: number): number => {
  const raw = Number(process.env[name]);

  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
};

/**
 * El reloj se para en lo que el agente dejó en espera a propósito, como en
 * cualquier mesa de soporte: pendiente o pospuesta. Es lo mismo que ya contaban
 * las vistas de SLA y el tablero «Atención», que solo miran lo abierto; el
 * barrido, en cambio, las ponía en rojo y avisaba (#221). Al volver a abrirse,
 * el plazo se cuenta otra vez desde `waitingSince`.
 */
const PAUSED = ['RESOLVED', 'PENDING', 'SNOOZED'];

/**
 * Devuelve el plazo y el semáforo de una conversación.
 *
 * `null` en los dos significa «no aplica»: nadie está esperando. Es el caso de
 * una conversación resuelta, en espera o que ya no existe en Chatwoot, o de una
 * en la que el último mensaje es nuestro. Distinguirlo de «a tiempo» importa:
 * una vista de SLA que incluya lo que no espera respuesta no sirve para
 * priorizar.
 */
export const evaluateSla = (
  conversation: {
    status?: string | null;
    waitingSince?: string | null;
    firstReplyAt?: string | null;
    /** `false` cuando ya no existe en Chatwoot (#33): nadie puede contestar ahí. */
    isLive?: boolean | null;
  },
  now: Date = new Date(),
): SlaVerdict => {
  if (PAUSED.includes(mirrorStatusOf(conversation.status) ?? '')) return { slaDueAt: null, slaState: null };
  if (conversation.isLive === false) return { slaDueAt: null, slaState: null };

  const waitingSince = conversation.waitingSince
    ? new Date(conversation.waitingSince)
    : null;

  if (!waitingSince || Number.isNaN(waitingSince.getTime())) {
    return { slaDueAt: null, slaState: null };
  }

  // El plazo de la primera respuesta es más corto que el de las siguientes, que
  // es como lo modela Chatwoot y como lo vive un cliente: la primera espera es
  // la que decide si te toman en serio.
  const minutes = conversation.firstReplyAt
    ? minutesFromEnv('CHAT_SLA_NEXT_RESPONSE_MINUTES', DEFAULT_NEXT_RESPONSE_MINUTES)
    : minutesFromEnv('CHAT_SLA_FIRST_RESPONSE_MINUTES', DEFAULT_FIRST_RESPONSE_MINUTES);

  const dueAt = new Date(waitingSince.getTime() + minutes * 60_000);
  const elapsed = now.getTime() - waitingSince.getTime();
  const budget = minutes * 60_000;

  const state: SlaState =
    elapsed >= budget
      ? 'BREACHED'
      : elapsed >= budget * DUE_SOON_FRACTION
        ? 'DUE_SOON'
        : 'ON_TIME';

  return { slaDueAt: dueAt.toISOString(), slaState: state };
};
