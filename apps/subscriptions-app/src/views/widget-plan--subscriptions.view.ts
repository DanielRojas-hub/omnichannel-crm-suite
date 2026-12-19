import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  SUBSCRIPTION_OBJECT,
  SUB_EXPIRES_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_PLAN_FIELD,
  SUB_STATUS_FIELD,
  VIEW_WIDGET_PLAN_SUBSCRIPTIONS,
} from 'src/constants/universal-identifiers';

// The "Subscriptions" table on the plan record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Subscriptions index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_PLAN_SUBSCRIPTIONS,
  name: 'Subscriptions on plan page',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconRepeat',
  fields: [
    { universalIdentifier: '619155d1-8ce1-5bea-9aeb-fc2f18ed2f0a', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'a2121b0e-7c8d-52e5-b62f-0c7f289072cb', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: '9f44ca52-eb03-5a29-bbd4-7abe10859a40', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 2, isVisible: true, size: 160 },
  ],
  filters: [
    {
      universalIdentifier: 'f4ed9082-405f-5eb6-9f1f-4aaab543c3e8',
      fieldMetadataUniversalIdentifier: SUB_PLAN_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
