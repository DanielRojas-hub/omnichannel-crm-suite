import { FieldType, RelationType, defineField } from 'twenty-sdk/define';

import {
  ATTACHMENTS_ON_MESSAGE_FIELD,
  ATT_MESSAGE_FIELD,
  CHAT_ATTACHMENT_OBJECT,
  CHAT_MESSAGE_OBJECT,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatAttachment → ChatMessage. Un mensaje puede traer varios
// adjuntos: WhatsApp y Telegram mandan el texto y el fichero por separado, pero
// email y el widget web sí agrupan.
export default defineField({
  universalIdentifier: ATTACHMENTS_ON_MESSAGE_FIELD,
  objectUniversalIdentifier: CHAT_MESSAGE_OBJECT,
  type: FieldType.RELATION,
  name: 'chatAttachments',
  label: 'Attachments',
  description: 'Files that travel with this message',
  icon: 'IconPaperclip',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: CHAT_ATTACHMENT_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: ATT_MESSAGE_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
