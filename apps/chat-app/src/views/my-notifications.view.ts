import { ViewFilterOperand, ViewSortDirection, ViewType, defineView } from 'twenty-sdk/define';

import {
  CHAT_NOTIFICATION_OBJECT,
  MY_NOTIFICATIONS_SNOOZE_FILTER,
  MY_NOTIFICATIONS_VIEW_ITEM_IDS,
  NOTIF_CONVERSATION_FIELD,
  NOTIF_IS_READ_FIELD,
  NOTIF_KIND_FIELD,
  NOTIF_MEMBER_FIELD,
  NOTIF_OCCURRED_AT_FIELD,
  NOTIF_SNOOZED_UNTIL_FIELD,
  NOTIF_TITLE_FIELD,
  VIEW_MY_NOTIFICATIONS,
} from 'src/constants/universal-identifiers';

// Los avisos sin leer de quien abre la vista, el más reciente primero. «Yo» lo
// resuelve Twenty para cada miembro; sin `selectedRecordIds` descarta el filtro
// sin avisar.
//
// Un aviso sin destinatario (conversación sin asignar, o asignada en Chatwoot a
// alguien que no es miembro de Twenty) no sale aquí sino en «Notices del
// equipo», como promete `chat-sla-sweep`.
//
// Un aviso pospuesto tampoco sale hasta que el barrido de SLA lo despierte (#12).
export default defineView({
  universalIdentifier: VIEW_MY_NOTIFICATIONS,
  name: 'My notices',
  objectUniversalIdentifier: CHAT_NOTIFICATION_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconBell',
  position: 0,
  fields: [
    { universalIdentifier: MY_NOTIFICATIONS_VIEW_ITEM_IDS[0], fieldMetadataUniversalIdentifier: NOTIF_TITLE_FIELD, position: 0, isVisible: true, size: 300 },
    { universalIdentifier: MY_NOTIFICATIONS_VIEW_ITEM_IDS[1], fieldMetadataUniversalIdentifier: NOTIF_KIND_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: MY_NOTIFICATIONS_VIEW_ITEM_IDS[2], fieldMetadataUniversalIdentifier: NOTIF_CONVERSATION_FIELD, position: 2, isVisible: true, size: 200 },
    { universalIdentifier: MY_NOTIFICATIONS_VIEW_ITEM_IDS[3], fieldMetadataUniversalIdentifier: NOTIF_OCCURRED_AT_FIELD, position: 3, isVisible: true, size: 160 },
  ],
  filters: [
    { universalIdentifier: MY_NOTIFICATIONS_VIEW_ITEM_IDS[4], fieldMetadataUniversalIdentifier: NOTIF_MEMBER_FIELD, operand: ViewFilterOperand.IS, value: { isCurrentWorkspaceMemberSelected: true, selectedRecordIds: [] } },
    { universalIdentifier: MY_NOTIFICATIONS_VIEW_ITEM_IDS[5], fieldMetadataUniversalIdentifier: NOTIF_IS_READ_FIELD, operand: ViewFilterOperand.IS, value: false },
    { universalIdentifier: MY_NOTIFICATIONS_SNOOZE_FILTER, fieldMetadataUniversalIdentifier: NOTIF_SNOOZED_UNTIL_FIELD, operand: ViewFilterOperand.IS_EMPTY, value: '' },
  ],
  sorts: [
    { universalIdentifier: MY_NOTIFICATIONS_VIEW_ITEM_IDS[6], fieldMetadataUniversalIdentifier: NOTIF_OCCURRED_AT_FIELD, direction: ViewSortDirection.DESC },
  ],
});
