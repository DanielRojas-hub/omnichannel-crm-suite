import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_ASSIGNEE_FIELD,
  CONV_ASSIGNEE_MEMBER_FIELD,
  CONV_CHANNEL_FIELD,
  CONV_INBOX_FIELD,
  CONV_IS_LIVE_FIELD,
  CONV_LAST_MESSAGE_AT_FIELD,
  CONV_PERSON_FIELD,
  CONV_STATUS_SELECT_FIELD,
  STATUS_VIEW_ITEM_IDS,
  OPEN_CONVERSATIONS_MEMBER_VIEW_FIELD_ID,
  INBOX_COLUMN_IDS,
  LIVE_FILTER_IDS,
  VIEW_FIELD_IDS,
  VIEW_OPEN_CONVERSATIONS,
} from 'src/constants/universal-identifiers';

// «Qué hay abierto y de quién es.» Es la vista que responde la pregunta que un
// jefe de equipo hace todos los días, y la que convierte el espejo en algo
// consultable desde el CRM en vez de solo mirable desde la bandeja.
//
// «De quién» es el miembro de Twenty (`assigneeMember`) y no el nombre que manda
// Chatwoot (`assigneeName`, oculto): el miembro se abre, se filtra por «yo» y es
// el mismo de «My conversations» y «Unassigned». Un agente de Chatwoot sin
// miembro en Twenty sale en blanco; su nombre sigue en la columna oculta.
export default defineView({
  universalIdentifier: VIEW_OPEN_CONVERSATIONS,
  name: 'Open',
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.TABLE,
  icon: 'IconMessageCircle',
  position: 0,
  fields: [
    { universalIdentifier: VIEW_FIELD_IDS[0], fieldMetadataUniversalIdentifier: CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER, position: 0, isVisible: true, size: 220 },
    // The inbox and not the raw channel class, «Channel::TwilioSms» for a WhatsApp (#243).
    { universalIdentifier: INBOX_COLUMN_IDS.open, fieldMetadataUniversalIdentifier: CONV_INBOX_FIELD, position: 1, isVisible: true, size: 160 },
    { universalIdentifier: VIEW_FIELD_IDS[1], fieldMetadataUniversalIdentifier: CONV_CHANNEL_FIELD, position: 6, isVisible: false, size: 130 },
    { universalIdentifier: OPEN_CONVERSATIONS_MEMBER_VIEW_FIELD_ID, fieldMetadataUniversalIdentifier: CONV_ASSIGNEE_MEMBER_FIELD, position: 2, isVisible: true, size: 160 },
    { universalIdentifier: VIEW_FIELD_IDS[3], fieldMetadataUniversalIdentifier: CONV_PERSON_FIELD, position: 3, isVisible: true, size: 180 },
    { universalIdentifier: VIEW_FIELD_IDS[4], fieldMetadataUniversalIdentifier: CONV_LAST_MESSAGE_AT_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: VIEW_FIELD_IDS[2], fieldMetadataUniversalIdentifier: CONV_ASSIGNEE_FIELD, position: 5, isVisible: false, size: 150 },
  ],
  filters: [
    // Only what is still in Chatwoot (#243): a conversation that is gone stays readable, but not in the lists.
    { universalIdentifier: LIVE_FILTER_IDS.open, fieldMetadataUniversalIdentifier: CONV_IS_LIVE_FIELD, operand: ViewFilterOperand.IS, value: true },
    {
      universalIdentifier: STATUS_VIEW_ITEM_IDS.openFilter,
      fieldMetadataUniversalIdentifier: CONV_STATUS_SELECT_FIELD,
      // IS desde que el estado es SELECT (#72); antes era CONTAINS sobre texto.
      operand: ViewFilterOperand.IS,
      value: ['OPEN'],
    },
  ],
});
