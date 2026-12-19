import {
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import {
  CHAT_NOTIFICATIONS_ON_MEMBER_FIELD,
  CHAT_NOTIFICATION_OBJECT,
  NOTIF_MEMBER_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatNotification → WorkspaceMember: «mis avisos de chat».
//
// Es lo que hace posible la vista personal del módulo Inbox sin filtros a mano:
// la vista filtra por el miembro actual contra este lado.
export default defineField({
  universalIdentifier: CHAT_NOTIFICATIONS_ON_MEMBER_FIELD,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'chatNotifications',
  label: 'Chat notices',
  description: 'Support notices addressed to this member',
  icon: 'IconBell',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: CHAT_NOTIFICATION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: NOTIF_MEMBER_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
