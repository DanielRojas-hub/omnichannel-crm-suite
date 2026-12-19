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
  SUB_PLAN_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STATUS_FIELD,
  VIEW_SUBSCRIPTIONS_ACTIVE,
} from 'src/constants/universal-identifiers';

// The subscriptions that are paid up, soonest expiry first.
export default defineView({
  universalIdentifier: VIEW_SUBSCRIPTIONS_ACTIVE,
  name: 'Active subscriptions',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconRepeat',
  position: 1,
  fields: [
    { universalIdentifier: '40471a6d-057f-594e-a1f1-b2833de791b8', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '9a571b78-c50c-5994-97f6-61c09f6be7bb', fieldMetadataUniversalIdentifier: SUB_PERSON_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '1d2bb9fc-a907-5711-bef4-734ad08eef6f', fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD, position: 1.5, isVisible: true, size: 140 },
    { universalIdentifier: 'c012fafc-612d-5f57-a801-b0f1947d046f', fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '5b23f1b1-20bb-5dca-8f3e-4c0285904abd', fieldMetadataUniversalIdentifier: SUB_PLAN_FIELD, position: 3, isVisible: true, size: 180 },
    { universalIdentifier: '719f2f4c-d0cd-5e1c-81b8-bc3a41db1633', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: 'e5f842e1-2d7d-55b1-967f-8747f2527484', fieldMetadataUniversalIdentifier: SUB_LAST_PAYMENT_AT_FIELD, position: 5, isVisible: true, size: 160 },
  ],
  filters: [
    { universalIdentifier: 'ccfd408e-56a8-54cd-b183-f1d1e3bce148', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['ACTIVE'] },
  ],
  sorts: [
    { universalIdentifier: 'e922ba90-de90-5299-a32e-1ea93649ff7a', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, direction: ViewSortDirection.ASC },
  ],
});
