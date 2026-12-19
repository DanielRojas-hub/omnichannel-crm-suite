import {
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CONVERSATIONS_ASSIGNED_ON_MEMBER_FIELD,
  CONV_ASSIGNEE_MEMBER_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatConversation → WorkspaceMember: «conversaciones que
// tengo asignadas». Distinto de `chatNotifications` (avisos dirigidos a este
// miembro): este lado es sobre a quién está asignada la conversación, no sobre
// a quién va dirigido un aviso.
export default defineField({
  universalIdentifier: CONVERSATIONS_ASSIGNED_ON_MEMBER_FIELD,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'assignedChatConversations',
  label: 'Assigned conversations',
  description: 'Chatwoot conversations assigned to this member',
  icon: 'IconMessageCircle',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier: CONV_ASSIGNEE_MEMBER_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
