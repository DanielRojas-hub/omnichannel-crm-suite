import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type {
  DatabaseEventPayload,
  LogicFunctionExecutionContext,
  ObjectRecordDeleteEvent,
} from 'twenty-sdk/logic-function';

import { CHAT_PUSH_CANNED_DELETED_FN } from 'src/constants/universal-identifiers';
import { pushCannedDeleted } from 'src/logic-functions/handlers/chatwoot/canned';
import { isFailure } from 'src/logic-functions/handlers/chatwoot/client';
import { prepare } from 'src/logic-functions/handlers/chatwoot/operations';

// Una de las tres puertas por las que una respuesta rápida del CRM viaja a
// Chatwoot. Tres ficheros finos y un handler (`handlers/chatwoot/canned.ts`):
// la CLI busca una llamada directa a `defineLogicFunction` por fichero y un
// evento de base de datos admite un solo `eventName`.
//
// Además del evento, una ruta para relanzarlo a mano con `{ recordId }`: un
// evento de borrado que se pierde deja la respuesta viva en Chatwoot sin que
// nada lo diga, y poder repetirlo es la única forma de comprobarlo.
type Payload = DatabaseEventPayload<ObjectRecordDeleteEvent<{ chatwootCannedResponseId?: number | null }>> & {
  body?: { recordId?: string };
};

export default defineLogicFunction({
  universalIdentifier: CHAT_PUSH_CANNED_DELETED_FN,
  name: 'chat-push-canned-response-deleted',
  description: 'Deletes in Chatwoot a canned response deleted in the CRM.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'chatCannedResponse.deleted' },
  httpRouteTriggerSettings: {
    path: '/chat/push-canned-response-deleted',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler: async (payload: Payload, context: LogicFunctionExecutionContext) => {
    const ctx = await prepare(context);

    if (isFailure(ctx)) return ctx;

    const recordId = payload.body?.recordId ?? payload.recordId;

    if (!recordId) return { ok: false, error: 'recordId is required' };

    return pushCannedDeleted(ctx, { recordId, before: payload.properties?.before });
  },
});
