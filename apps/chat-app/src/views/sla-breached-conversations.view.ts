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
  CONV_SLA_DUE_AT_FIELD,
  CONV_SLA_STATE_FIELD,
  CONV_STATUS_SELECT_FIELD,
  INBOX_COLUMN_IDS,
  LIVE_FILTER_IDS,
  STATUS_VIEW_ITEM_IDS,
  SLA_BREACHED_VIEW_ITEM_IDS,
  VIEW_SLA_BREACHED_CONVERSATIONS,
} from 'src/constants/universal-identifiers';

// Las abiertas con el SLA breached, la más atrasada primero, y quién las lleva:
// lo que el dueño mira para saber a quién ayudar. El estado lo recalcula el
// barrido de `chat-sla-sweep`.
export default defineView({
  universalIdentifier: VIEW_SLA_BREACHED_CONVERSATIONS,
  name: 'SLA breached',
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.TABLE,
  icon: 'IconAlarm',
  position: 4,
  fields: [
    { universalIdentifier: SLA_BREACHED_VIEW_ITEM_IDS[0], fieldMetadataUniversalIdentifier: CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER, position: 0, isVisible: true, size: 220 },
    // The inbox and not the raw channel class (#243).
    { universalIdentifier: INBOX_COLUMN_IDS.slaBreached, fieldMetadataUniversalIdentifier: CONV_INBOX_FIELD, position: 1, isVisible: true, size: 160 },
    { universalIdentifier: SLA_BREACHED_VIEW_ITEM_IDS[1], fieldMetadataUniversalIdentifier: CONV_CHANNEL_FIELD, position: 6, isVisible: false, size: 130 },
    { universalIdentifier: SLA_BREACHED_VIEW_ITEM_IDS[2], fieldMetadataUniversalIdentifier: CONV_ASSIGNEE_MEMBER_FIELD, position: 2, isVisible: true, size: 160 },
    { universalIdentifier: SLA_BREACHED_VIEW_ITEM_IDS[3], fieldMetadataUniversalIdentifier: CONV_PERSON_FIELD, position: 3, isVisible: true, size: 180 },
    { universalIdentifier: SLA_BREACHED_VIEW_ITEM_IDS[4], fieldMetadataUniversalIdentifier: CONV_SLA_DUE_AT_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: SLA_BREACHED_VIEW_ITEM_IDS[5], fieldMetadataUniversalIdentifier: CONV_LAST_MESSAGE_AT_FIELD, position: 5, isVisible: true, size: 160 },
  ],
  filters: [
    // Only what is still in Chatwoot (#243): a conversation that is gone stays readable, but not in the lists.
    { universalIdentifier: LIVE_FILTER_IDS.slaBreached, fieldMetadataUniversalIdentifier: CONV_IS_LIVE_FIELD, operand: ViewFilterOperand.IS, value: true },
    { universalIdentifier: SLA_BREACHED_VIEW_ITEM_IDS[6], fieldMetadataUniversalIdentifier: CONV_SLA_STATE_FIELD, operand: ViewFilterOperand.IS, value: ['BREACHED'] },
    // IS desde que el estado es SELECT (#72).
    { universalIdentifier: STATUS_VIEW_ITEM_IDS.slaBreachedFilter, fieldMetadataUniversalIdentifier: CONV_STATUS_SELECT_FIELD, operand: ViewFilterOperand.IS, value: ['OPEN'] },
  ],
  sorts: [
    { universalIdentifier: SLA_BREACHED_VIEW_ITEM_IDS[8], fieldMetadataUniversalIdentifier: CONV_SLA_DUE_AT_FIELD, direction: ViewSortDirection.ASC },
  ],
});
