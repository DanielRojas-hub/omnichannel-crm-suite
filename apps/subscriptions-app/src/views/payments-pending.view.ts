import {
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_EMPLOYEE_FIELD,
  PAYMENT_METHOD_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_REFERENCE_FIELD,
  PAYMENT_STATUS_FIELD,
  PAYMENT_SUBSCRIPTION_FIELD,
  VIEW_PAYMENTS_PENDING,
} from 'src/constants/universal-identifiers';

// Payments announced but not yet confirmed. Confirming one triggers the "Payment received" workflow.
export default defineView({
  universalIdentifier: VIEW_PAYMENTS_PENDING,
  name: 'Pending',
  objectUniversalIdentifier: PAYMENT_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconClock',
  position: 2,
  fields: [
    { universalIdentifier: '7a8b0684-0e93-5c3a-8395-f9014b5769a1', fieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '1f7e218c-9419-59dc-92d9-9d4a3d6bb359', fieldMetadataUniversalIdentifier: PAYMENT_SUBSCRIPTION_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: 'b423a1e0-412d-5d55-9def-95194becbf6b', fieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD, position: 2, isVisible: true, size: 140 },
    { universalIdentifier: '83d9cb8b-3f45-51b7-b403-04af6aebe687', fieldMetadataUniversalIdentifier: PAYMENT_METHOD_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: '529b2008-83ce-5f22-b1fc-e15fb8d8aa3b', fieldMetadataUniversalIdentifier: PAYMENT_REFERENCE_FIELD, position: 4, isVisible: true, size: 200 },
    { universalIdentifier: '8f499cd9-6192-5d00-96d8-8ca173f47e1e', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, position: 5, isVisible: true, size: 160 },
    { universalIdentifier: '7f67cfae-d563-50dc-a2f7-17ccf941f9b4', fieldMetadataUniversalIdentifier: PAYMENT_EMPLOYEE_FIELD, position: 6, isVisible: true, size: 180 },
  ],
  filters: [
    { universalIdentifier: 'f2ebcfe1-8471-5bbe-8c83-5214360064ad', fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['PENDING'] },
  ],
  sorts: [
    { universalIdentifier: 'f97ebee4-3c21-58f4-b146-7217dc457d80', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, direction: ViewSortDirection.ASC },
  ],
});
