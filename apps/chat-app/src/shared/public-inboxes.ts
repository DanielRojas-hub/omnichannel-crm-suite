/**
 * Lo que los ajustes de la app pueden saber de una bandeja de Chatwoot.
 *
 * `listInboxes` llama a Chatwoot con el token compartido de la cuenta, que es
 * administrador allí. A un administrador, Chatwoot le devuelve **los secretos
 * de cada canal**: el `auth_token` y el `account_sid` de Twilio, las
 * contraseñas IMAP y SMTP del correo, el `provider_config` de WhatsApp Cloud y
 * el secreto de los canales API (`app/views/api/v1/models/_inbox.json.jbuilder`).
 * La ruta pasaba esa respuesta entera a quien la pidiera (#217).
 *
 * Así que la respuesta se reduce aquí, en el servidor, a una **lista blanca**:
 * lo que pinta el panel de ajustes y nada más. Un campo nuevo que Chatwoot
 * añada mañana no sale por defecto; hay que traerlo a propósito.
 */

export type PublicInbox = {
  id: number;
  name: string;
  channel_type?: string;
  /** Twilio sirve SMS y WhatsApp con la misma clase; esto es lo que los separa. */
  medium?: string;
};

const pick = (row: unknown): PublicInbox | null => {
  if (typeof row !== 'object' || row === null) return null;

  const { id, name, channel_type: channelType, medium } = row as Record<string, unknown>;

  if (typeof id !== 'number' || typeof name !== 'string') return null;

  return {
    id,
    name,
    ...(typeof channelType === 'string' ? { channel_type: channelType } : {}),
    ...(typeof medium === 'string' ? { medium } : {}),
  };
};

/**
 * La lista de bandejas sin nada más que lo público.
 *
 * Acepta la forma en que responde Chatwoot (`{ payload: [...] }`) y la lista
 * suelta, y devuelve siempre `{ payload }`, que es lo que el panel lee.
 */
export const publicInboxes = (data: unknown): { payload: PublicInbox[] } => {
  const rows = Array.isArray(data)
    ? data
    : Array.isArray((data as { payload?: unknown } | null)?.payload)
      ? ((data as { payload: unknown[] }).payload)
      : [];

  return { payload: rows.map(pick).filter((row): row is PublicInbox => row !== null) };
};
