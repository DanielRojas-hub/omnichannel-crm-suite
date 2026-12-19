import {
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  SUBSCRIPTION_OBJECT,
  SUB_PERSON_FIELD,
  SUB_PLATFORM_FIELD,
  SUB_EXPIRES_AT_FIELD,
  SUB_LAST_PAYMENT_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STATUS_FIELD,
  VIEW_SUBSCRIPTIONS_EXPIRED,
} from 'src/constants/universal-identifiers';

// Lapsed subscriptions, most recent first: the win-back list.
export default defineView({
  universalIdentifier: VIEW_SUBSCRIPTIONS_EXPIRED,
  name: 'Expired',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconCalendarOff',
  position: 3,
  fields: [
    { universalIdentifier: '359a41c4-9a82-51e4-b403-0980631bbf88', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'b031eb17-1248-5f94-824e-3ba17cce483c', fieldMetadataUniversalIdentifier: SUB_PERSON_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '2dd9b2a7-d0ae-5df0-978d-026580fc1f7a', fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD, position: 1.5, isVisible: true, size: 140 },
    { universalIdentifier: 'd1c6e6f9-7278-5b90-93cb-68036711a378', fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '25606b13-3c36-572a-b9d1-572952091797', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 3, isVisible: true, size: 160 },
    { universalIdentifier: '63c30c84-ad18-513a-b7c5-9e40a4e1cc9b', fieldMetadataUniversalIdentifier: SUB_LAST_PAYMENT_AT_FIELD, position: 4, isVisible: true, size: 160 },
  ],
  filters: [
    { universalIdentifier: 'cefaa78c-148e-5371-89fb-003cfc0d7b7d', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['EXPIRED'] },
  ],
  sorts: [
    { universalIdentifier: '0ab95dbc-e436-59fa-ac5a-ddcb236d21dd', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, direction: ViewSortDirection.DESC },
  ],
});
