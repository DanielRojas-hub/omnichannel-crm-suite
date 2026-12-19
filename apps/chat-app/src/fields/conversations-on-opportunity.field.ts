import {
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CONVERSATIONS_ON_OPPORTUNITY_FIELD,
  CONV_OPPORTUNITY_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatConversation → Opportunity.
//
// A diferencia de persona y empresa, esta relación no se deduce de nada: la
// escribe quien crea una oportunidad desde la bandeja. Adivinarla por contacto o
// por fecha daría una lista plausible y falsa.
export default defineField({
  universalIdentifier: CONVERSATIONS_ON_OPPORTUNITY_FIELD,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  type: FieldType.RELATION,
  name: 'chatConversations',
  label: 'Conversations',
  description: 'Conversations this opportunity came out of',
  icon: 'IconMessageCircle',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier: CONV_OPPORTUNITY_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
