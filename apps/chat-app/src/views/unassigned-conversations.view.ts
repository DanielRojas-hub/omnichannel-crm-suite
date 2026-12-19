import { ViewFilterOperand, ViewSortDirection, ViewType, defineView } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_ASSIGNEE_MEMBER_FIELD,
  CONV_CHANNEL_FIELD,
  CONV_INBOX_FIELD,
  CONV_IS_LIVE_FIELD,
  CONV_LAST_MESSAGE_AT_FIELD,
  CONV_PERSON_FIELD,
  CONV_SLA_STATE_FIELD,
  CONV_STATUS_SELECT_FIELD,
  LIVE_FILTER_IDS,
  STATUS_VIEW_ITEM_IDS,
  UNASSIGNED_CONVERSATIONS_VIEW_ITEM_IDS,
  VIEW_UNASSIGNED_CONVERSATIONS,
} from 'src/constants/universal-identifiers';

// Las abiertas sin miembro asignado, la que más espera primero: la cola de la
// que alguien tiene que hacerse cargo.
//
// «Sin miembro» y no «sin nombre en Chatwoot»: una conversación asignada allí a
// un agente que no es miembro de Twenty sale aquí también. Para Twenty está sin
// asignar de verdad: su tarjeta nace sin dueño y sus avisos, sin destinatario.
// Se arregla dando de alta al agente como miembro.
export default defineView({
  universalIdentifier: VIEW_UNASSIGNED_CONVERSATIONS,
  name: 'Unassigned',
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.TABLE,
  icon: 'IconUserOff',
  position: 3,
  fields: [
    { universalIdentifier: UNASSIGNED_CONVERSATIONS_VIEW_ITEM_IDS[0], fieldMetadataUniversalIdentifier: CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER, position: 0, isVisible: true, size: 220 },
    // The inbox, next, says the channel in words; the raw class hides (#243).
    { universalIdentifier: UNASSIGNED_CONVERSATIONS_VIEW_ITEM_IDS[1], fieldMetadataUniversalIdentifier: CONV_CHANNEL_FIELD, position: 1, isVisible: false, size: 130 },
    { universalIdentifier: UNASSIGNED_CONVERSATIONS_VIEW_ITEM_IDS[2], fieldMetadataUniversalIdentifier: CONV_INBOX_FIELD, position: 2, isVisible: true, size: 160 },
    { universalIdentifier: UNASSIGNED_CONVERSATIONS_VIEW_ITEM_IDS[3], fieldMetadataUniversalIdentifier: CONV_PERSON_FIELD, position: 3, isVisible: true, size: 180 },
    { universalIdentifier: UNASSIGNED_CONVERSATIONS_VIEW_ITEM_IDS[4], fieldMetadataUniversalIdentifier: CONV_SLA_STATE_FIELD, position: 4, isVisible: true, size: 130 },
    { universalIdentifier: UNASSIGNED_CONVERSATIONS_VIEW_ITEM_IDS[5], fieldMetadataUniversalIdentifier: CONV_LAST_MESSAGE_AT_FIELD, position: 5, isVisible: true, size: 160 },
  ],
  filters: [
    // Only what is still in Chatwoot (#243): a conversation that is gone stays readable, but not in the lists.
    { universalIdentifier: LIVE_FILTER_IDS.unassigned, fieldMetadataUniversalIdentifier: CONV_IS_LIVE_FIELD, operand: ViewFilterOperand.IS, value: true },
    { universalIdentifier: UNASSIGNED_CONVERSATIONS_VIEW_ITEM_IDS[6], fieldMetadataUniversalIdentifier: CONV_ASSIGNEE_MEMBER_FIELD, operand: ViewFilterOperand.IS_EMPTY, value: '' },
    // IS desde que el estado es SELECT (#72).
    { universalIdentifier: STATUS_VIEW_ITEM_IDS.unassignedFilter, fieldMetadataUniversalIdentifier: CONV_STATUS_SELECT_FIELD, operand: ViewFilterOperand.IS, value: ['OPEN'] },
  ],
  sorts: [
    { universalIdentifier: UNASSIGNED_CONVERSATIONS_VIEW_ITEM_IDS[8], fieldMetadataUniversalIdentifier: CONV_LAST_MESSAGE_AT_FIELD, direction: ViewSortDirection.ASC },
  ],
});
