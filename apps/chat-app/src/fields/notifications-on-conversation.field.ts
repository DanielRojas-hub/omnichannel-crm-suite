import { FieldType, RelationType, defineField } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_NOTIFICATION_OBJECT,
  NOTIFICATIONS_ON_CONVERSATION_FIELD,
  NOTIF_CONVERSATION_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatNotification → ChatConversation.
export default defineField({
  universalIdentifier: NOTIFICATIONS_ON_CONVERSATION_FIELD,
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  type: FieldType.RELATION,
  name: 'chatNotifications',
  label: 'Notices',
  description: 'Notices raised about this conversation',
  icon: 'IconBell',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: CHAT_NOTIFICATION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: NOTIF_CONVERSATION_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
