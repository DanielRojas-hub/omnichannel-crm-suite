import { defineLogicFunction } from 'twenty-sdk/define';
import type {
  DatabaseEventPayload,
  LogicFunctionExecutionContext,
  ObjectRecordUpdateEvent,
} from 'twenty-sdk/logic-function';

import { CHAT_PUSH_CONVERSATION_EDIT_FN } from 'src/constants/universal-identifiers';
import { isFailure } from 'src/logic-functions/handlers/chatwoot/client';
import {
  type ConversationSnapshot,
  planConversationPush,
  pushConversationEdit,
} from 'src/logic-functions/handlers/chatwoot/conversation-push';
import { prepare } from 'src/logic-functions/handlers/chatwoot/operations';

// Lleva a Chatwoot lo que un agente cambia en la ficha de la conversación:
// estado, prioridad, agente, etiquetas y la fecha de «Pospuesto hasta». El porqué
// y cómo no se muerde la cola, en `handlers/chatwoot/conversation-push.ts`.
export default defineLogicFunction({
  universalIdentifier: CHAT_PUSH_CONVERSATION_EDIT_FN,
  name: 'chat-push-conversation-edit',
  description:
    'Pushes to Chatwoot the status, priority, agent, labels or snooze date somebody changed on the conversation record, signed by that person. A future date snoozes it until then; emptying the date of a snoozed one reopens it. If Chatwoot rejects it, or the date is past or the conversation resolved, it puts the previous value back.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: {
    eventName: 'chatConversation.updated',
    updatedFields: ['status', 'priority', 'labels', 'assigneeMember', 'snoozedUntil'],
  },
  handler: async (
    payload: DatabaseEventPayload<ObjectRecordUpdateEvent<ConversationSnapshot>>,
    context: LogicFunctionExecutionContext,
  ) => {
    // Sin miembro, lo escribió la app —el webhook, la reconciliación, esta misma
    // función al revertir—: eso ya viene de Chatwoot o vuelve a él.
    if (!payload.workspaceMemberId) return { ok: true, skipped: 'written by the app' };

    const before = payload.properties?.before ?? {};
    const after = payload.properties?.after ?? {};
    const steps = planConversationPush(payload.properties?.updatedFields ?? [], before, after);

    if (steps.length === 0) return { ok: true, skipped: 'nothing to push' };

    // Firmado por quien cambió la ficha, no por el token compartido: en Chatwoot
    // la asignación y la prioridad salen a su nombre.
    const ctx = await prepare({ ...context, workspaceMemberId: payload.workspaceMemberId });

    if (isFailure(ctx)) return ctx;

    return pushConversationEdit(ctx, payload.recordId, steps, before, after.displayId);
  },
});
