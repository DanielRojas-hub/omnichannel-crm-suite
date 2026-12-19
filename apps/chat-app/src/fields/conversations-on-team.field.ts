import { FieldType, RelationType, defineField } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_TEAM_OBJECT,
  CONVERSATIONS_ON_TEAM_FIELD,
  CONV_TEAM_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatConversation → ChatTeam: la cola de trabajo del equipo.
export default defineField({
  universalIdentifier: CONVERSATIONS_ON_TEAM_FIELD,
  objectUniversalIdentifier: CHAT_TEAM_OBJECT,
  type: FieldType.RELATION,
  name: 'chatConversations',
  label: 'Conversations',
  description: 'Conversations assigned to this team',
  icon: 'IconMessageCircle',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier: CONV_TEAM_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
