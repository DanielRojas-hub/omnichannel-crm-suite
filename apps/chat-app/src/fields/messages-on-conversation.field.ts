import { FieldType, RelationType, defineField } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_MESSAGE_OBJECT,
  MESSAGES_ON_CONVERSATION_FIELD,
  MSG_CONVERSATION_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatMessage → ChatConversation.
export default defineField({
  universalIdentifier: MESSAGES_ON_CONVERSATION_FIELD,
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  type: FieldType.RELATION,
  name: 'chatMessages',
  label: 'Messages',
  description: 'Mirrored messages of this conversation',
  icon: 'IconMessage',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: CHAT_MESSAGE_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: MSG_CONVERSATION_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
