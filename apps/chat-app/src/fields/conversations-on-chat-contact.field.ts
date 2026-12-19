import { FieldType, RelationType, defineField } from 'twenty-sdk/define';

import {
  CHAT_CONTACT_OBJECT,
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CONVERSATIONS_ON_CONTACT_FIELD,
  CONV_CONTACT_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatConversation → ChatContact. Es lo que alimenta
// «conversaciones anteriores» sin volver a preguntarle a Chatwoot.
export default defineField({
  universalIdentifier: CONVERSATIONS_ON_CONTACT_FIELD,
  objectUniversalIdentifier: CHAT_CONTACT_OBJECT,
  type: FieldType.RELATION,
  name: 'chatConversations',
  label: 'Conversations',
  description: 'Everything this contact has talked about with support',
  icon: 'IconMessageCircle',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier: CONV_CONTACT_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
