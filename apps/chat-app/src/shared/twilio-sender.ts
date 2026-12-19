import { type OperationFailure, failure } from './operation-errors';

/**
 * Quién se queda con el remitente de WhatsApp en Twilio.
 *
 * Desde Chatwoot 4.18.0, dar de alta una bandeja de Twilio registra el webhook
 * **también** cuando el medio es WhatsApp (#165): el controlador perdió el
 * `if @twilio_channel.sms?` y `Twilio::WebhookSetupService#update_whatsapp_sender`
 * reescribe el `callback_url` del remitente en la cuenta de Twilio.
 *
 * Esa URL la arma Chatwoot con su propio `FRONTEND_URL`, así que la instancia
 * que da el alta le impone su dirección a un remitente que es **compartido**.
 * Hacerlo desde un entorno que no es el público deja el número entregando donde
 * no escucha nadie, y sin error en ninguna parte: Twilio acepta el cambio y
 * deja de repartir.
 *
 * La misma URL viaja en el JSON de cualquier bandeja que Chatwoot sepa apuntar
 * —`Inbox#callback_webhook_url`, que para `Channel::TwilioSms` es literalmente
 * `"#{FRONTEND_URL}/twilio/callback"`—, así que se puede leer **antes** de
 * escribir nada, sin preguntarle a Twilio y sin efectos secundarios.
 */

/** El origen de una URL, o `null` si no lo es. */
const originOf = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.trim() === '') return null;

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

/**
 * El origen que esta instancia de Chatwoot escribiría, leído de sus bandejas.
 *
 * `null` cuando ninguna lo declara: `callback_webhook_url` solo viene en los
 * canales que Chatwoot apunta (Twilio, Line, SMS, WhatsApp), así que una cuenta
 * recién creada —o con solo Telegram y correo— no lo dice.
 */
export const callbackOriginOf = (inboxes: unknown): string | null => {
  const rows = Array.isArray(inboxes)
    ? inboxes
    : Array.isArray((inboxes as { payload?: unknown })?.payload)
      ? ((inboxes as { payload: unknown[] }).payload)
      : [];

  for (const row of rows) {
    const origin = originOf((row as { callback_webhook_url?: unknown })?.callback_webhook_url);

    if (origin) return origin;
  }

  return null;
};

export type SenderCheck =
  /** Esta instancia es la pública: escribir el remitente es lo que se quiere. */
  | { verdict: 'ok'; origin: string }
  /** Escribiría una dirección que no es la pública (un túnel, otra instancia). */
  | { verdict: 'mismatch'; origin: string; expected: string }
  /** Escribiría algo a lo que Twilio no puede llegar. */
  | { verdict: 'insecure'; origin: string }
  /** Ninguna bandeja declara la URL, así que no se puede saber de antemano. */
  | { verdict: 'unknown' };

/**
 * Compara lo que Chatwoot escribiría con la URL pública que tenemos
 * configurada. `publicUrl` es `CHATWOOT_PUBLIC_URL`: la que alcanza el
 * navegador del agente, que en Railway es el dominio público de Chatwoot y en
 * local es `localhost`.
 */
export const checkSenderOwner = (inboxes: unknown, publicUrl: string | undefined): SenderCheck => {
  const origin = callbackOriginOf(inboxes);

  if (!origin) return { verdict: 'unknown' };
  if (!origin.startsWith('https://')) return { verdict: 'insecure', origin };

  const expected = originOf(publicUrl);

  if (expected && expected !== origin) return { verdict: 'mismatch', origin, expected };

  return { verdict: 'ok', origin };
};

/**
 * El motivo por el que no se debe crear la bandeja, o `null` si puede seguir.
 *
 * `unknown` **no** bloquea: una cuenta sin ninguna bandeja apuntable es el caso
 * del primer alta, y negarse ahí rompería el montaje inicial en producción, que
 * es justo donde escribir el remitente es lo correcto.
 */
export const senderOwnerError = (check: SenderCheck): OperationFailure | null => {
  // English for the logs; the settings panel says it in the viewer's language by its code (#194).
  const tail =
    "Creating a Twilio WhatsApp inbox rewrites the sender's webhook in the Twilio account, and the number would stop delivering where it does today. Create it from the public instance, or from Chatwoot's panel if you know what you are doing.";

  switch (check.verdict) {
    case 'mismatch':
      return failure(
        'TWILIO_SENDER_ELSEWHERE',
        `This Chatwoot instance would point the sender at ${check.origin}/twilio/callback, and the public one is ${check.expected}. ${tail}`,
        { origin: check.origin, expected: check.expected ?? '' },
      );
    case 'insecure':
      return failure(
        'TWILIO_SENDER_UNREACHABLE',
        `This Chatwoot instance would point the sender at ${check.origin}/twilio/callback, which Twilio cannot reach. ${tail}`,
        { origin: check.origin },
      );
    default:
      return null;
  }
};
