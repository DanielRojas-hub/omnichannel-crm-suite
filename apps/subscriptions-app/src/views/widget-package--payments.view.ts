import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PACKAGE_FIELD,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_STATUS_FIELD,
  VIEW_WIDGET_PACKAGE_PAYMENTS,
} from 'src/constants/universal-identifiers';

// The "Payments" table on the package record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Payments index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_PACKAGE_PAYMENTS,
  name: 'Payments on package page',
  objectUniversalIdentifier: PAYMENT_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconReceipt',
  fields: [
    { universalIdentifier: 'b0bcd5f5-a5d7-5280-8cf3-f7854c4f7bb3', fieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '7902c244-e558-51ef-8fb2-ba86cc6ab4bd', fieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: '3a213f95-6671-5771-a7c1-c1d8169aee4a', fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, position: 2, isVisible: true, size: 140 },
    { universalIdentifier: '17bccab6-0b67-5ada-8fc0-fe792db55d77', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, position: 3, isVisible: true, size: 160 },
  ],
  filters: [
    {
      universalIdentifier: '2c35288f-7f4b-56a1-b095-26c9dfe3b032',
      fieldMetadataUniversalIdentifier: PAYMENT_PACKAGE_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
