import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload, ObjectRecordDestroyEvent } from 'twenty-sdk/logic-function';

import { CHAT_MEMBER_REMOVED_FN } from 'src/constants/universal-identifiers';
import { offboardChatMember } from 'src/logic-functions/handlers/chatwoot/member-removed';

// «Quitar» en Ajustes → Miembros destruye al miembro (`workspaceMember.destroyed`,
// medido en el código de Twenty 2.41: `removeUserFromWorkspace…` hace un
// `delete` del repositorio). El porqué y lo que se hace, en
// `handlers/chatwoot/member-removed.ts`.
export default defineLogicFunction({
  universalIdentifier: CHAT_MEMBER_REMOVED_FN,
  name: 'chat-member-removed',
  description:
    'When a member is removed from the workspace, takes their Chatwoot user out of the account (which unassigns their conversations), clears their name from the mirrored conversations and forgets their token.',
  timeoutSeconds: 60,
  databaseEventTriggerSettings: { eventName: 'workspaceMember.destroyed' },
  handler: async (payload: DatabaseEventPayload<ObjectRecordDestroyEvent<{ userEmail?: string | null }>>) =>
    offboardChatMember({ id: payload.recordId, userEmail: payload.properties?.before?.userEmail ?? null }),
});
