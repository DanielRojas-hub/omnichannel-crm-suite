import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload, ObjectRecordDeleteEvent } from 'twenty-sdk/logic-function';

import { CHAT_MEMBER_TRASHED_FN } from 'src/constants/universal-identifiers';
import { offboardChatMember } from 'src/logic-functions/handlers/chatwoot/member-removed';

// La otra puerta: un `deleteOne` de `workspaceMember` por la API manda al
// miembro a la papelera y, en el mismo paso, le quita el acceso al workspace
// (`workspace-member-delete-one.post-query.hook`). Sus relaciones no se vacían,
// así que sus conversaciones siguen apuntándole: `member-removed.ts` las limpia
// también por eso.
export default defineLogicFunction({
  universalIdentifier: CHAT_MEMBER_TRASHED_FN,
  name: 'chat-member-trashed',
  description:
    'Same as chat-member-removed, for a member sent to the trash over the API: takes their Chatwoot user out of the account, clears their mirrored conversations and forgets their token.',
  timeoutSeconds: 60,
  databaseEventTriggerSettings: { eventName: 'workspaceMember.deleted' },
  handler: async (payload: DatabaseEventPayload<ObjectRecordDeleteEvent<{ userEmail?: string | null }>>) =>
    offboardChatMember({ id: payload.recordId, userEmail: payload.properties?.before?.userEmail ?? null }),
});
