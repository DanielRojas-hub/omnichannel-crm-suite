import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_EMPLOYEE_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_STATUS_FIELD,
  VIEW_WIDGET_EMPLOYEE_PAYMENTS_REGISTERED,
} from 'src/constants/universal-identifiers';

// The "Payments registered" table on the employee record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Payments index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_EMPLOYEE_PAYMENTS_REGISTERED,
  name: 'Payments registered on employee page',
  objectUniversalIdentifier: PAYMENT_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconReceipt',
  fields: [
    { universalIdentifier: '1c47d95d-eab4-5561-a275-bb0b39e9dba4', fieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '9363d102-84e0-58b9-9826-fe7ec624b080', fieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: '7cb1b4f0-de9b-573a-9448-3825c4bf34e1', fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, position: 2, isVisible: true, size: 140 },
    { universalIdentifier: '3f26b41f-264b-51b3-a00c-9e5d108b0af9', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, position: 3, isVisible: true, size: 160 },
  ],
  filters: [
    {
      universalIdentifier: 'e19993e4-c0bd-5a2a-bd8b-00c835310085',
      fieldMetadataUniversalIdentifier: PAYMENT_EMPLOYEE_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
