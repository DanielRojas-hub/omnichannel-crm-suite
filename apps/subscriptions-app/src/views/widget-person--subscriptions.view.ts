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
  SUB_PERSON_FIELD,
  VIEW_WIDGET_PERSON_SUBSCRIPTIONS,
} from 'src/constants/universal-identifiers';

// The "Subscriptions" table on the person record page: the whole commercial picture, one tab away.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Subscriptions index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_PERSON_SUBSCRIPTIONS,
  name: 'Subscriptions on person page',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconRepeat',
  fields: [
    { universalIdentifier: '29d75790-02f0-54db-8b48-dcae8b4d1dc6', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'a80603c3-6ab2-579c-9f32-78d62d6a9b07', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, position: 1, isVisible: true, size: 120 },
    { universalIdentifier: '9884c98a-7477-5eba-8461-4b4ed6f20fbb', fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD, position: 2, isVisible: true, size: 150 },
    { universalIdentifier: '814ec994-3c30-52ae-9859-212380dfb244', fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD, position: 3, isVisible: true, size: 160 },
    { universalIdentifier: '552a66cf-6dcd-5f0d-9b1f-7f5720aa987f', fieldMetadataUniversalIdentifier: SUB_PLAN_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: 'dc30415b-7479-536e-b63b-e60a6af6fe31', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 5, isVisible: true, size: 160 },
    { universalIdentifier: '4e924434-62f7-59ae-9738-86dbab5376ad', fieldMetadataUniversalIdentifier: SUB_LAST_PAYMENT_AT_FIELD, position: 6, isVisible: true, size: 160 },
  ],
  filters: [
    {
      universalIdentifier: '22faa192-e1c7-5449-859e-a226ecc29764',
      fieldMetadataUniversalIdentifier: SUB_PERSON_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
