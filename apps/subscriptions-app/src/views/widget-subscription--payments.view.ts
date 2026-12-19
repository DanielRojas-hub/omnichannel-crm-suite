import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_EMPLOYEE_FIELD,
  PAYMENT_EXTENDED_UNTIL_FIELD,
  PAYMENT_METHOD_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_STATUS_FIELD,
  PAYMENT_SUBSCRIPTION_FIELD,
  VIEW_WIDGET_SUBSCRIPTION_PAYMENTS,
} from 'src/constants/universal-identifiers';

// The "Payments" table on the subscription record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Payments index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_SUBSCRIPTION_PAYMENTS,
  name: 'Payments on subscription page',
  objectUniversalIdentifier: PAYMENT_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconReceipt',
  fields: [
    { universalIdentifier: 'd345940f-06fc-521d-aab7-5428ed94e648', fieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'a3c2c919-193b-578b-bdac-04e17faf4f55', fieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: '9b65c83a-33d2-55ae-b511-1eaf3285dc5d', fieldMetadataUniversalIdentifier: PAYMENT_METHOD_FIELD, position: 2, isVisible: true, size: 140 },
    { universalIdentifier: '8a0b3623-d178-5b66-b17d-9639cbf2b5f9', fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: '9168f613-b2a4-5368-8ac8-f1c5b675774c', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: 'd6a14cd5-432f-52d9-a1ea-4aa713f0064f', fieldMetadataUniversalIdentifier: PAYMENT_EXTENDED_UNTIL_FIELD, position: 5, isVisible: true, size: 160 },
    { universalIdentifier: 'ab89af96-ece3-58cf-aabe-ebf4f174147a', fieldMetadataUniversalIdentifier: PAYMENT_EMPLOYEE_FIELD, position: 6, isVisible: true, size: 180 },
  ],
  filters: [
    {
      universalIdentifier: 'b839a35d-e2ac-5fd4-a6fa-172194af7e04',
      fieldMetadataUniversalIdentifier: PAYMENT_SUBSCRIPTION_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
