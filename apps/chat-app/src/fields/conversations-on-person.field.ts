import {
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CONVERSATIONS_ON_PERSON_FIELD,
  CONV_PERSON_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de la relación ChatConversation → Person. Sin esto, la relación
// existe solo en una dirección y la ficha del cliente no puede listar sus
// conversaciones.
export default defineField({
  universalIdentifier: CONVERSATIONS_ON_PERSON_FIELD,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.RELATION,
  name: 'chatConversations',
  label: 'Conversations',
  description: 'Chatwoot conversations linked to this person',
  icon: 'IconMessageCircle',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier: CONV_PERSON_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
