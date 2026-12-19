import { type CoreApiClient } from 'twenty-client-sdk/core';

// Crea avisos sin repetirlos.
//
// EL PROBLEMA QUE RESUELVE, Y NO ES MENOR
// El barrido de SLA corre cada cinco minutos sobre todo lo abierto. Sin control,
// una conversación vencida el lunes generaría 288 avisos al día, y el módulo de
// avisos —que existe para que alguien mire lo importante— se convertiría en lo
// primero que ese alguien aprende a ignorar.
//
// Así que un aviso es único por (conversación, tipo, destinatario) **mientras
// siga sin leer**. Si alguien lo marcó leído y la situación vuelve a darse, se
// crea otro: eso ya no es ruido, es que el problema reapareció.
//
// Por destinatario desde #222: era por (conversación, tipo), y el «asignada»
// sin leer de quien la tuvo antes le tapaba el suyo a quien la recibía.

export type NotificationKind =
  | 'ASSIGNED'
  | 'SLA_DUE_SOON'
  | 'SLA_BREACHED'
  | 'UNATTENDED'
  | 'WEBHOOKS_LOST'
  | 'INBOX_SILENT'
  | 'ATTACHMENT_NOT_SENT';

export const notifyOnce = async (
  client: CoreApiClient,
  {
    kind,
    conversationId,
    workspaceMemberId,
    title,
    body,
    occurredAt,
  }: {
    kind: NotificationKind;
    conversationId: string;
    workspaceMemberId?: string | null;
    title: string;
    body?: string;
    occurredAt?: string;
  },
): Promise<'creado' | 'ya existía'> => {
  const existing = await client.query({
    chatNotifications: {
      __args: {
        filter: {
          and: [
            { chatConversationId: { eq: conversationId } },
            { kind: { eq: kind } },
            { isRead: { eq: false } },
            workspaceMemberId ? { workspaceMemberId: { eq: workspaceMemberId } } : { workspaceMemberId: { is: 'NULL' as const } },
          ],
        },
        first: 1,
      },
      edges: { node: { id: true } },
    },
  });

  if ((existing.chatNotifications?.edges ?? []).length > 0) return 'ya existía';

  await client.mutation({
    createChatNotification: {
      __args: {
        data: {
          kind,
          title,
          body: body ?? '',
          isRead: false,
          occurredAt: occurredAt ?? new Date().toISOString(),
          chatConversationId: conversationId,
          ...(workspaceMemberId ? { workspaceMemberId } : {}),
        },
      },
      id: true,
    },
  });

  return 'creado';
};

/**
 * Los avisos de SLA de una conversación en la que ya nadie espera, dados por
 * leídos (#221): se contestó, se resolvió, se dejó en espera o ya no existe en
 * Chatwoot. Un «SLA vencido» sin leer sobre algo que ya no corre solo enseña a
 * no mirar los avisos. Uno a uno y sin borrar: quedan en el historial.
 */
export const settleSlaNotices = async (client: CoreApiClient, conversationId: string): Promise<number> => {
  const result = await client.query({
    chatNotifications: {
      __args: {
        filter: {
          and: [
            { chatConversationId: { eq: conversationId } },
            { kind: { in: ['SLA_DUE_SOON', 'SLA_BREACHED'] } },
            { isRead: { eq: false } },
          ],
        },
        first: 20,
      },
      edges: { node: { id: true } },
    },
  });
  const ids = ((result.chatNotifications?.edges ?? []) as { node: { id: string } }[]).map((edge) => edge.node.id);

  for (const id of ids) {
    await client.mutation({ updateChatNotification: { __args: { id, data: { isRead: true } }, id: true } });
  }

  return ids.length;
};

/**
 * Un aviso que no es de ninguna conversación (#28): que se perdieron webhooks, o
 * que una bandeja dejó de recibir. Sin destinatario, para quien lo vea, y con la
 * misma regla que `notifyOnce`: único por (tipo, título) mientras siga sin leer.
 */
export const notifyInfraOnce = async (
  client: CoreApiClient,
  {
    kind,
    title,
    body,
    occurredAt,
  }: {
    kind: Extract<NotificationKind, 'WEBHOOKS_LOST' | 'INBOX_SILENT'>;
    title: string;
    body?: string;
    occurredAt?: string;
  },
): Promise<'creado' | 'ya existía'> => {
  const existing = await client.query({
    chatNotifications: {
      __args: {
        filter: {
          and: [{ kind: { eq: kind } }, { title: { eq: title } }, { isRead: { eq: false } }],
        },
        first: 1,
      },
      edges: { node: { id: true } },
    },
  });

  if ((existing.chatNotifications?.edges ?? []).length > 0) return 'ya existía';

  await client.mutation({
    createChatNotification: {
      __args: {
        data: {
          kind,
          title,
          body: body ?? '',
          isRead: false,
          occurredAt: occurredAt ?? new Date().toISOString(),
        },
      },
      id: true,
    },
  });

  return 'creado';
};

/**
 * Los avisos pospuestos cuyo plazo ya pasó vuelven (#12), como hace Chatwoot en
 * `Notification::ReopenSnoozedNotificationsJob`: sin fecha de pospuesto, sin leer
 * y con la hora de ahora, para que salgan arriba en las vistas, que ordenan por
 * «Ocurrió». Devuelve cuántos volvieron.
 */
export const wakeSnoozedNotices = async (
  client: CoreApiClient,
  now: Date = new Date(),
): Promise<number> => {
  const result = await client.query({
    chatNotifications: {
      __args: { filter: { snoozedUntil: { lte: now.toISOString() } }, first: 200 },
      edges: { node: { id: true } },
    },
  });

  const ids = ((result.chatNotifications?.edges ?? []) as { node?: { id?: string } }[])
    .map((edge) => edge.node?.id)
    .filter((id): id is string => typeof id === 'string');

  for (const id of ids) {
    await client.mutation({
      updateChatNotification: {
        __args: {
          id,
          data: { snoozedUntil: null, isRead: false, occurredAt: now.toISOString() },
        },
        id: true,
      },
    });
  }

  return ids.length;
};
