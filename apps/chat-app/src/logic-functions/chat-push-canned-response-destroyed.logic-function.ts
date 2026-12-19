import { defineLogicFunction } from 'twenty-sdk/define';
import type {
  DatabaseEventPayload,
  LogicFunctionExecutionContext,
  ObjectRecordDestroyEvent,
} from 'twenty-sdk/logic-function';

import { CHAT_PUSH_CANNED_DESTROYED_FN } from 'src/constants/universal-identifiers';
import { pushCannedDeleted } from 'src/logic-functions/handlers/chatwoot/canned';
import { isFailure } from 'src/logic-functions/handlers/chatwoot/client';
import { prepare } from 'src/logic-functions/handlers/chatwoot/operations';

// La cuarta puerta. Borrar desde la interfaz es un borrado en suave y emite
// `deleted`; un `DELETE` por la API REST **destruye** la fila y emite
// `destroyed`, y solo entonces (medido: la fila desaparece incluso del filtro
// que incluye las borradas). Sin esto, lo borrado por API seguía vivo en
// Chatwoot y volvía al CRM en la siguiente reconciliación.
export default defineLogicFunction({
  universalIdentifier: CHAT_PUSH_CANNED_DESTROYED_FN,
  name: 'chat-push-canned-response-destroyed',
  description: 'Deletes in Chatwoot a canned response destroyed in the CRM (deleted over the API).',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'chatCannedResponse.destroyed' },
  handler: async (
    payload: DatabaseEventPayload<ObjectRecordDestroyEvent<{ chatwootCannedResponseId?: number | null }>>,
    context: LogicFunctionExecutionContext,
  ) => {
    const ctx = await prepare(context);

    if (isFailure(ctx)) return ctx;

    return pushCannedDeleted(ctx, { recordId: payload.recordId, before: payload.properties?.before });
  },
});
