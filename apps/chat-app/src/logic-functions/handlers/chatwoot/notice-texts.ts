import { type CoreApiClient } from 'twenty-client-sdk/core';

// LO QUE DICE UN AVISO, EN EL IDIOMA Y LA HORA DE QUIEN LO LEE (#236)
//
// Un aviso (`chatNotification`) es un dato: se escribe una vez, en el servidor,
// y Twenty lo enseña tal cual. Salía siempre en español y con la fecha ISO en
// UTC —«El plazo de respuesta vencía el 2026-09-24T18:15:19.000Z»—, en pasado
// también cuando todavía no había vencido. Ahora se redacta para quien lo
// recibe: en su idioma (el `locale` de su miembro) y con la hora de su zona
// (su `timeZone`). Un aviso sin destinatario —los de equipo, los de
// infraestructura— va en español y con la hora del negocio.

export type Reader = { spanish: boolean; timeZone: string };

/** La zona del negocio, para quien no dice la suya ('system' es la del navegador, que el servidor no conoce). */
export const BUSINESS_TIME_ZONE = 'America/Caracas';

export const NO_READER: Reader = { spanish: true, timeZone: BUSINESS_TIME_ZONE };

const validZone = (zone: string | null | undefined): string | null => {
  if (!zone || zone === 'system') return null;

  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });

    return zone;
  } catch {
    return null;
  }
};

/** Un miembro como lector: su idioma y su zona. Sin miembro, o si no se puede leer, el del equipo. */
export const readerOf = (member: { locale?: string | null; timeZone?: string | null } | null): Reader =>
  member
    ? { spanish: !member.locale || member.locale.toLowerCase().startsWith('es'), timeZone: validZone(member.timeZone) ?? BUSINESS_TIME_ZONE }
    : NO_READER;

export const loadReader = async (client: CoreApiClient, workspaceMemberId: string | null | undefined): Promise<Reader> => {
  if (!workspaceMemberId) return NO_READER;

  try {
    const result = await client.query({
      workspaceMembers: {
        __args: { filter: { id: { eq: workspaceMemberId } }, first: 1 },
        edges: { node: { id: true, locale: true, timeZone: true } },
      },
    });

    return readerOf((result.workspaceMembers?.edges ?? [])[0]?.node ?? null);
  } catch {
    return NO_READER;
  }
};

/** «24 sept 2026, 14:15» o «Sep 24, 2026, 2:15 PM», en la zona de quien lee. */
export const when = (iso: string, reader: Reader): string =>
  new Intl.DateTimeFormat(reader.spanish ? 'es-ES' : 'en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: reader.timeZone }).format(
    new Date(iso),
  );

const subjectOf = (title: string | null | undefined, conversationId: string, reader: Reader): string =>
  title?.trim() || (reader.spanish ? `conversación ${conversationId.slice(0, 8)}` : `conversation ${conversationId.slice(0, 8)}`);

/** Vencido, o a punto: el título lo dice, y el cuerpo, cuándo vence o venció, en el tiempo que toca. */
export const slaNotice = (
  reader: Reader,
  { breached, title, conversationId, dueAt }: { breached: boolean; title: string | null | undefined; conversationId: string; dueAt: string | null },
): { title: string; body: string } => {
  const subject = subjectOf(title, conversationId, reader);

  if (reader.spanish) {
    return {
      title: breached ? `SLA vencido: ${subject}` : `SLA a punto de vencer: ${subject}`,
      body: dueAt ? (breached ? `El plazo de respuesta venció el ${when(dueAt, reader)}.` : `El plazo de respuesta vence el ${when(dueAt, reader)}.`) : '',
    };
  }

  return {
    title: breached ? `SLA breached: ${subject}` : `SLA due soon: ${subject}`,
    body: dueAt ? (breached ? `The reply was due ${when(dueAt, reader)}.` : `The reply is due ${when(dueAt, reader)}.`) : '',
  };
};

export const assignedNotice = (
  reader: Reader,
  { assigneeName, title }: { assigneeName: string; title: string | null | undefined },
): { title: string; body: string } => ({
  title: reader.spanish
    ? `Asignada a ${assigneeName}: ${title?.trim() || 'conversación'}`
    : `Assigned to ${assigneeName}: ${title?.trim() || 'conversation'}`,
  body: '',
});

/**
 * Un fichero de la pestaña «Adjuntos» que no llegó al cliente (2026-09-26): el
 * título dice cuál y dónde; el cuerpo, por qué y qué hacer. Se escribe para
 * quien lo soltó.
 */
export const attachmentNotice = (
  reader: Reader,
  { file, title, conversationId, reason, interrupted }: {
    file: string;
    title: string | null | undefined;
    conversationId: string;
    reason: string;
    /** Se cortó mientras se mandaba: pudo haber llegado. */
    interrupted: boolean;
  },
): { title: string; body: string } => {
  const subject = subjectOf(title, conversationId, reader);

  if (reader.spanish) {
    return {
      title: `No se envió «${file}»: ${subject}`,
      body: interrupted
        ? `Se cortó mientras se enviaba, así que pudo haber llegado. Mira el hilo antes de volver a soltarlo en «Adjuntos». (${reason})`
        : `${reason} Si hace falta, vuelve a soltarlo en «Adjuntos» cuando se pueda.`,
    };
  }

  return {
    title: `«${file}» was not sent: ${subject}`,
    body: interrupted
      ? `It was cut off while sending, so it may have arrived. Check the thread before dropping it again in «Attachments». (${reason})`
      : `${reason} If needed, drop it again in «Attachments» when it can go.`,
  };
};

