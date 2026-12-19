import { FieldType, RelationType, defineField } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_INBOX_OBJECT,
  CONVERSATIONS_ON_INBOX_FIELD,
  CONV_INBOX_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatConversation → ChatInbox. Es lo que permite contar
// volumen por bandeja sin recorrer todas las conversaciones.
export default defineField({
  universalIdentifier: CONVERSATIONS_ON_INBOX_FIELD,
  objectUniversalIdentifier: CHAT_INBOX_OBJECT,
  type: FieldType.RELATION,
  name: 'chatConversations',
  label: 'Conversations',
  description: 'Conversations that came in through this inbox',
  icon: 'IconMessageCircle',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier: CONV_INBOX_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
