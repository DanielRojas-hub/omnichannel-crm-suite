import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload, LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { CHAT_PUSH_CANNED_CREATED_FN } from 'src/constants/universal-identifiers';
import { pushCannedCreated } from 'src/logic-functions/handlers/chatwoot/canned';
import { isFailure } from 'src/logic-functions/handlers/chatwoot/client';
import { prepare } from 'src/logic-functions/handlers/chatwoot/operations';

// Una de las tres puertas por las que una respuesta rápida del CRM viaja a
// Chatwoot. Tres ficheros finos y un handler (`handlers/chatwoot/canned.ts`):
// la CLI busca una llamada directa a `defineLogicFunction` por fichero y un
// evento de base de datos admite un solo `eventName`.
export default defineLogicFunction({
  universalIdentifier: CHAT_PUSH_CANNED_CREATED_FN,
  name: 'chat-push-canned-response-created',
  description: 'Creates in Chatwoot a canned response created in the CRM.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'chatCannedResponse.created' },
  handler: async (payload: DatabaseEventPayload, context: LogicFunctionExecutionContext) => {
    const ctx = await prepare(context);

    if (isFailure(ctx)) return ctx;

    return pushCannedCreated(ctx, payload.recordId);
  },
});
