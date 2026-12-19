import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_ACTIVITY_BACKFILL_FN } from 'src/constants/universal-identifiers';
import { backfillMessagesOf } from 'src/logic-functions/handlers/chatwoot/backfill';
import { isFailure, openSession } from 'src/logic-functions/handlers/chatwoot/client';

// LAS LÍNEAS DE ACTIVIDAD, POCO DESPUÉS DEL CAMBIO (#238)
//
// «Reabierta», «prioridad urgente», «se la asignó a sí mismo»: Chatwoot las crea
// en un trabajo aparte (`Conversations::ActivityMessageJob`) y **no las manda por
// webhook** (`webhook_sendable?` solo deja entrantes, salientes y plantillas).
// Llegaban con el barrido de los quince minutos, todas juntas.
//
// El webhook del cambio encola esto unos segundos después, cuando el trabajo de
// Chatwoot ya las escribió: trae la última página de mensajes y repone lo que le
// falte al espejo, con el mismo `backfillMessagesOf` que el barrido. Sin ruta:
// solo lo encola el webhook.

const handler = async (payload: unknown) => {
  const conversationId = Number((payload as { conversationId?: unknown } | null)?.conversationId);

  if (!Number.isInteger(conversationId) || conversationId <= 0) {
    return { ok: false, error: 'invalid conversationId' };
  }

  const session = await openSession();

  if (isFailure(session)) return session;

  const client = new CoreApiClient();
  const found = await client.query({
    chatConversations: {
      __args: { filter: { chatwootConversationId: { eq: conversationId } }, first: 1 },
      edges: { node: { id: true } },
    },
  });
  const chatConversationId = (found as { chatConversations?: { edges?: { node: { id: string } }[] } }).chatConversations?.edges?.[0]
    ?.node.id;

  if (!chatConversationId) return { ok: true, skipped: 'la conversación no está en el espejo' };

  const created = await backfillMessagesOf(
    { session, token: session.token, perMember: false, workspaceMemberId: null },
    client,
    conversationId,
    chatConversationId,
    { pages: 1 },
  );

  return { ok: true, created };
};

export default defineLogicFunction({
  universalIdentifier: CHAT_ACTIVITY_BACKFILL_FN,
  name: 'chat-activity-backfill',
  description:
    'Brings a conversation’s activity lines (reopened, priority, assignee…) a few seconds after the change: Chatwoot never sends them by webhook. Queued by the webhook.',
  timeoutSeconds: 30,
  handler,
});
