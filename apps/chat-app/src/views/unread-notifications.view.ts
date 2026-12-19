import { ViewFilterOperand, ViewSortDirection, ViewType, defineView } from 'twenty-sdk/define';

import {
  CHAT_NOTIFICATIONS_VIEW,
  CHAT_NOTIFICATION_OBJECT,
  NOTIF_CONVERSATION_FIELD,
  NOTIF_IS_READ_FIELD,
  NOTIF_KIND_FIELD,
  NOTIF_MEMBER_FIELD,
  NOTIF_OCCURRED_AT_FIELD,
  NOTIF_SNOOZED_UNTIL_FIELD,
  NOTIF_TITLE_FIELD,
  NOTIF_VIEW_FIELD_IDS,
  TEAM_NOTIFICATIONS_SNOOZE_FILTER,
  TEAM_NOTIFICATIONS_SORT_ID,
} from 'src/constants/universal-identifiers';

// El módulo *Inbox* de Chatwoot, que aquí es una vista y no una pantalla.
//
// Chatwoot dibuja un centro de notificaciones entero: lista, badge, filtros de
// leídas y pospuestas, ordenación. Aquí la mitad de eso lo da Twenty gratis en
// cualquier vista —filtrar, ordenar, seleccionar en bloque, marcar leído
// editando el campo— así que lo único que hay que aportar es el objeto y esta
// vista.
//
// Esta es la del equipo: todos los avisos sin leer, con la columna «For». La
// barra lateral abre «My notices», los de quien mira; aquí están además los que
// no tienen destinatario (conversación sin asignar), que son de quien los tome.
// Se llamaba «Sin leer».
//
// Lo que se pierde frente a Chatwoot: el badge con el número de no leídos en la
// navegación. Twenty no cuenta registros en el ítem de menú, y no hay forma de
// pedírselo desde una app.
export default defineView({
  universalIdentifier: CHAT_NOTIFICATIONS_VIEW,
  name: 'Team notices',
  objectUniversalIdentifier: CHAT_NOTIFICATION_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconUsersGroup',
  position: 1,
  fields: [
    {
      universalIdentifier: NOTIF_VIEW_FIELD_IDS[0],
      fieldMetadataUniversalIdentifier: NOTIF_TITLE_FIELD,
      position: 0,
      isVisible: true,
      size: 280,
    },
    {
      universalIdentifier: NOTIF_VIEW_FIELD_IDS[1],
      fieldMetadataUniversalIdentifier: NOTIF_KIND_FIELD,
      position: 1,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: NOTIF_VIEW_FIELD_IDS[2],
      fieldMetadataUniversalIdentifier: NOTIF_CONVERSATION_FIELD,
      position: 2,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: NOTIF_VIEW_FIELD_IDS[3],
      fieldMetadataUniversalIdentifier: NOTIF_MEMBER_FIELD,
      position: 3,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: NOTIF_VIEW_FIELD_IDS[4],
      fieldMetadataUniversalIdentifier: NOTIF_OCCURRED_AT_FIELD,
      position: 4,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: NOTIF_VIEW_FIELD_IDS[5],
      fieldMetadataUniversalIdentifier: NOTIF_IS_READ_FIELD,
      operand: ViewFilterOperand.IS,
      value: false,
    },
    // Los pospuestos, fuera hasta que el barrido de SLA los despierte (#12).
    {
      universalIdentifier: TEAM_NOTIFICATIONS_SNOOZE_FILTER,
      fieldMetadataUniversalIdentifier: NOTIF_SNOOZED_UNTIL_FIELD,
      operand: ViewFilterOperand.IS_EMPTY,
      value: '',
    },
  ],
  sorts: [
    {
      universalIdentifier: TEAM_NOTIFICATIONS_SORT_ID,
      fieldMetadataUniversalIdentifier: NOTIF_OCCURRED_AT_FIELD,
      direction: ViewSortDirection.DESC,
    },
  ],
});
