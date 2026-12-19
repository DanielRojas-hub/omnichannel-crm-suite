import { defineLogicFunction } from 'twenty-sdk/define';
import type {
  DatabaseEventPayload,
  LogicFunctionExecutionContext,
  ObjectRecordUpdateEvent,
} from 'twenty-sdk/logic-function';

import { CHAT_PUSH_CANNED_UPDATED_FN } from 'src/constants/universal-identifiers';
import { pushCannedUpdated } from 'src/logic-functions/handlers/chatwoot/canned';
import { isFailure } from 'src/logic-functions/handlers/chatwoot/client';
import { prepare } from 'src/logic-functions/handlers/chatwoot/operations';

// Una de las tres puertas por las que una respuesta rápida del CRM viaja a
// Chatwoot. Tres ficheros finos y un handler (`handlers/chatwoot/canned.ts`):
// la CLI busca una llamada directa a `defineLogicFunction` por fichero y un
// evento de base de datos admite un solo `eventName`.
export default defineLogicFunction({
  universalIdentifier: CHAT_PUSH_CANNED_UPDATED_FN,
  name: 'chat-push-canned-response-updated',
  description: 'Pushes to Chatwoot a shortcut or text change made in the CRM.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'chatCannedResponse.updated', updatedFields: ['shortCode', 'content'] },
  handler: async (
    payload: DatabaseEventPayload<ObjectRecordUpdateEvent<{ id: string }>>,
    context: LogicFunctionExecutionContext,
  ) => {
    const ctx = await prepare(context);

    if (isFailure(ctx)) return ctx;

    return pushCannedUpdated(ctx, payload.recordId, payload.properties?.updatedFields ?? []);
  },
});
