import { FieldType, RelationType, defineField } from 'twenty-sdk/define';

import {
  CHAT_INBOX_OBJECT,
  CHAT_WHATSAPP_TEMPLATE_OBJECT,
  TEMPLATES_ON_INBOX_FIELD,
  TEMPLATE_INBOX_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de `chatWhatsappTemplate.chatInbox`: las plantillas de una bandeja.
export default defineField({
  universalIdentifier: TEMPLATES_ON_INBOX_FIELD,
  objectUniversalIdentifier: CHAT_INBOX_OBJECT,
  type: FieldType.RELATION,
  name: 'whatsappTemplates',
  label: 'WhatsApp templates',
  icon: 'IconTemplate',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: CHAT_WHATSAPP_TEMPLATE_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: TEMPLATE_INBOX_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
