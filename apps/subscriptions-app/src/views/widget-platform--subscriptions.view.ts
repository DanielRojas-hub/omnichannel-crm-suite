import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  SUBSCRIPTION_OBJECT,
  SUB_EXPIRES_AT_FIELD,
  SUB_LAST_PAYMENT_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_PLAN_FIELD,
  SUB_PLATFORM_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STATUS_FIELD,
  VIEW_WIDGET_PLATFORM_SUBSCRIPTIONS,
} from 'src/constants/universal-identifiers';

// The "Subscriptions" table on the platform record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Subscriptions index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_PLATFORM_SUBSCRIPTIONS,
  name: 'Subscriptions on platform page',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconRepeat',
  fields: [
    { universalIdentifier: '0f17a7b1-ba7a-5508-967c-3b280680f043', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '98439ef6-f6ef-54ac-acc6-e95742e96594', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, position: 1, isVisible: true, size: 120 },
    { universalIdentifier: '93c06edc-e8f9-50c3-9073-b8ea9f31505b', fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD, position: 2, isVisible: true, size: 150 },
    { universalIdentifier: '00fab759-8c96-531c-a7c8-23c0ca5245c5', fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD, position: 3, isVisible: true, size: 160 },
    { universalIdentifier: 'e32af2fe-d837-548d-bac3-3d7a37d18899', fieldMetadataUniversalIdentifier: SUB_PLAN_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: 'a8e29bfc-1160-5774-9494-9579dae6c7f3', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 5, isVisible: true, size: 160 },
    { universalIdentifier: '35da02d1-6dd0-557c-946f-63b4fc9ffd7e', fieldMetadataUniversalIdentifier: SUB_LAST_PAYMENT_AT_FIELD, position: 6, isVisible: true, size: 160 },
  ],
  filters: [
    {
      universalIdentifier: 'eceb3c79-3d44-583a-b0c3-04a02b9e946d',
      fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
