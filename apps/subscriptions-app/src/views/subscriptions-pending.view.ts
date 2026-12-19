import {
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  SUBSCRIPTION_OBJECT,
  SUB_CREATED_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_PERSON_FIELD,
  SUB_PLAN_FIELD,
  SUB_PLATFORM_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STATUS_FIELD,
  VIEW_SUBSCRIPTIONS_PENDING,
} from 'src/constants/universal-identifiers';

// Subscriptions waiting for their first payment, the oldest first: the ones to
// chase. They are born without a start date (handlers/onboard.ts), so the order
// is the creation date.
export default defineView({
  universalIdentifier: VIEW_SUBSCRIPTIONS_PENDING,
  name: 'Pending',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconClock',
  position: 6,
  fields: [
    { universalIdentifier: '3364ccd2-9f4a-5216-8706-a782b37627c1', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '5eca92cc-15fa-5d12-b3ac-69c8580f19e3', fieldMetadataUniversalIdentifier: SUB_PERSON_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: 'f6b5553e-8307-53d7-91a5-5428e2907f20', fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD, position: 1.5, isVisible: true, size: 140 },
    { universalIdentifier: '176edfda-c1e6-51e2-9921-98909a334a75', fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '60dc7efb-903a-5fb2-b075-b242665b06a5', fieldMetadataUniversalIdentifier: SUB_PLAN_FIELD, position: 3, isVisible: true, size: 180 },
    { universalIdentifier: 'd0e8e6e4-29a8-5808-ad99-abde8eb3316c', fieldMetadataUniversalIdentifier: SUB_CREATED_AT_FIELD, position: 4, isVisible: true, size: 160 },
  ],
  filters: [
    { universalIdentifier: '961bc5bd-02fa-52b5-bc81-7913c5ae71c7', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['PENDING'] },
  ],
  sorts: [
    { universalIdentifier: '6e2a0c8b-bf6a-5ba4-9fb9-f053be222b52', fieldMetadataUniversalIdentifier: SUB_CREATED_AT_FIELD, direction: ViewSortDirection.ASC },
  ],
});
