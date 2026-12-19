import {
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CONVERSATIONS_ON_COMPANY_FIELD,
  CONV_COMPANY_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatConversation → Company.
//
// Es la mitad del contexto que faltaba para un CRM B2B: hasta ahora la
// conversación se enlazaba a la persona pero nunca a su empresa, así que desde
// la ficha de una cuenta no se veía nada de lo que había pasado en soporte.
export default defineField({
  universalIdentifier: CONVERSATIONS_ON_COMPANY_FIELD,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.RELATION,
  name: 'chatConversations',
  label: 'Conversations',
  description: 'This company\'s support conversations',
  icon: 'IconMessageCircle',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier: CONV_COMPANY_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
