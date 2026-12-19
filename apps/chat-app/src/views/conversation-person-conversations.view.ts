import { ViewFilterOperand, ViewSortDirection, ViewType, defineView } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_ASSIGNEE_MEMBER_FIELD,
  CONV_INBOX_FIELD,
  CONV_IS_LIVE_FIELD,
  CONV_LAST_MESSAGE_AT_FIELD,
  CONV_PERSON_FIELD,
  CONV_STATUS_SELECT_FIELD,
  PERSON_CONVERSATIONS_VIEW_IDS,
  VIEW_CONVERSATION_PERSON_CONVERSATIONS,
} from 'src/constants/universal-identifiers';

// Las conversaciones de la persona, al final de la pestaña «Cliente» de una
// conversación: qué más ha hablado este cliente, por qué canal y cómo quedó.
//
// La pinta un widget FIELD en modo TABLE que salta dos relaciones —conversación
// → persona → sus conversaciones— y le da a esta vista la persona como «registro
// actual». Por eso el filtro es sobre `person` y no sobre la conversación: el
// widget no sabe de ella, y la que está abierta sale también en la lista.
//
// TABLE_WIDGET y no TABLE, para que no aparezca entre las vistas del objeto.
// Solo las que siguen en Chatwoot (#243), la última primero.
export default defineView({
  universalIdentifier: VIEW_CONVERSATION_PERSON_CONVERSATIONS,
  name: 'Conversation — conversations of the person',
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconMessageCircle',
  fields: [
    { universalIdentifier: PERSON_CONVERSATIONS_VIEW_IDS.title, fieldMetadataUniversalIdentifier: CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER, position: 0, isVisible: true, size: 200 },
    { universalIdentifier: PERSON_CONVERSATIONS_VIEW_IDS.status, fieldMetadataUniversalIdentifier: CONV_STATUS_SELECT_FIELD, position: 1, isVisible: true, size: 110 },
    { universalIdentifier: PERSON_CONVERSATIONS_VIEW_IDS.lastMessageAt, fieldMetadataUniversalIdentifier: CONV_LAST_MESSAGE_AT_FIELD, position: 2, isVisible: true, size: 150 },
    { universalIdentifier: PERSON_CONVERSATIONS_VIEW_IDS.assigneeMember, fieldMetadataUniversalIdentifier: CONV_ASSIGNEE_MEMBER_FIELD, position: 3, isVisible: true, size: 160 },
    { universalIdentifier: PERSON_CONVERSATIONS_VIEW_IDS.chatInbox, fieldMetadataUniversalIdentifier: CONV_INBOX_FIELD, position: 4, isVisible: true, size: 160 },
  ],
  filters: [
    {
      universalIdentifier: PERSON_CONVERSATIONS_VIEW_IDS.personFilter,
      fieldMetadataUniversalIdentifier: CONV_PERSON_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
    { universalIdentifier: PERSON_CONVERSATIONS_VIEW_IDS.liveFilter, fieldMetadataUniversalIdentifier: CONV_IS_LIVE_FIELD, operand: ViewFilterOperand.IS, value: true },
  ],
  sorts: [
    {
      universalIdentifier: PERSON_CONVERSATIONS_VIEW_IDS.lastMessageAtSort,
      fieldMetadataUniversalIdentifier: CONV_LAST_MESSAGE_AT_FIELD,
      direction: ViewSortDirection.DESC,
    },
  ],
});
