import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_SEND_ATTACHMENTS_FN } from 'src/constants/universal-identifiers';
import {
  deliverConversationAttachments,
  sweepAttachments,
} from 'src/logic-functions/handlers/chatwoot/attachments';

// Manda al canal lo que el agente suelta en la pestaña «Adjuntos» de la
// conversación, y las notas de voz de la bandeja (2026-09-26). Sustituye a
// `chat-forward-attachments` y su campo «Adjuntar al canal».
//
// TRES PUERTAS
//   · El evento `attachment.created`: es quien lo manda, al momento. Salta con
//     cualquier adjunto del workspace; el que no es de una conversación, o no
//     lo soltó una persona, sale sin hacer nada.
//   · El cron de cada minuto: recoge lo que el evento no llegó a mandar —un
//     worker caído, dos adjuntos a la vez— y marca como fallido lo que se quedó
//     «Enviando». Deja el último minuto al evento.
//   · La ruta, con una conversación: para relanzarla a mano. Sin conversación,
//     el barrido.
//
// El detalle —el estado de cada adjunto, el orden, el reclamo, lo que se
// rechaza y la prueba en seco—, en `handlers/chatwoot/attachments.ts`.
type Payload = {
  body?: unknown;
  /** Solo en el evento de base de datos. */
  properties?: { after?: { targetChatConversationId?: string | null } | null } | null;
  workspaceMemberId?: string | null;
};

const handler = async (payload: unknown) => {
  const raw = (payload ?? {}) as Payload;

  if (raw.properties) {
    const chatConversationId = raw.properties.after?.targetChatConversationId;

    if (!chatConversationId) return { ok: true, skipped: 'not a conversation’s file' };
    if (!raw.workspaceMemberId) return { ok: true, skipped: 'not dropped by a person' };

    const result = await deliverConversationAttachments(chatConversationId);

    return { ok: result.failed === 0, ...result };
  }

  const body = ((raw.body ?? raw) ?? {}) as { chatConversationId?: unknown };

  if (typeof body.chatConversationId === 'string' && body.chatConversationId !== '') {
    const result = await deliverConversationAttachments(body.chatConversationId);

    return { ok: result.failed === 0, ...result };
  }

  const sweep = await sweepAttachments();

  return { ok: sweep.failed === 0, ...sweep };
};

export default defineLogicFunction({
  universalIdentifier: CHAT_SEND_ATTACHMENTS_FN,
  name: 'chat-send-attachments',
  description:
    'Sends to the conversation’s channel the files dropped in its «Attachments» tab and the inbox’s voice notes, one message each, in order, signed by whoever dropped them. Each file keeps how it went; a file is never sent twice. Refuses what would not arrive (the conversation gone from Chatwoot, the reply window closed, over 16 MB) and tells whoever dropped it. With CHAT_ATTACHMENTS_DRY_RUN=true it checks everything and sends nothing.',
  // Descargar de Twenty y subir a Chatwoot, fichero a fichero: el barrido puede
  // encadenar varias conversaciones.
  timeoutSeconds: 120,
  databaseEventTriggerSettings: { eventName: 'attachment.created' },
  cronTriggerSettings: { pattern: '* * * * *' },
  httpRouteTriggerSettings: {
    path: '/chat/send-attachments',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
