import { ViewFilterOperand, ViewSortDirection, ViewType, defineView } from 'twenty-sdk/define';

import {
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_EXTENDED_UNTIL_FIELD,
  PAYMENT_METHOD_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_PERSON_FIELD,
  PAYMENT_STATUS_FIELD,
  PAYMENT_SUBSCRIPTION_FIELD,
  VIEW_WIDGET_PERSON_PAYMENTS,
} from 'src/constants/universal-identifiers';

// The "Payments" table of a customer: on the person page ("Customer" tab) and
// on Chat's conversation page, where the widget goes conversation → person →
// payments. Either way the current record is the person, so the filter is on
// `payment.person`, the customer the app copies from each subscription
// (handlers/payment-net.ts).
//
// The name already reads "package · amount · date", so status and method come
// next: in the ~400 px side panel little more shows. The newest on top. Never
// the commission or what the business keeps: the Agent cannot read them, and a
// query that names them fails whole (campos-ocultos-fuera-de-la-interfaz.test.ts).
export default defineView({
  universalIdentifier: VIEW_WIDGET_PERSON_PAYMENTS,
  name: 'Payments on person page',
  objectUniversalIdentifier: PAYMENT_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconReceipt',
  fields: [
    { universalIdentifier: '634bbe2d-fc49-5eac-baa8-b551c880d8ad', fieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '2d48f175-af31-5946-a4b3-307f2cb7f407', fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, position: 1, isVisible: true, size: 110 },
    { universalIdentifier: 'fa2e3c10-ad26-5aaa-be1f-a0c0884ba54f', fieldMetadataUniversalIdentifier: PAYMENT_METHOD_FIELD, position: 2, isVisible: true, size: 120 },
    { universalIdentifier: '0c845637-748d-5a29-a0fd-7890acb31010', fieldMetadataUniversalIdentifier: PAYMENT_SUBSCRIPTION_FIELD, position: 3, isVisible: true, size: 180 },
    { universalIdentifier: '466571fe-987c-553f-8021-3b03db6e97d3', fieldMetadataUniversalIdentifier: PAYMENT_EXTENDED_UNTIL_FIELD, position: 4, isVisible: true, size: 140 },
    { universalIdentifier: 'e70044d7-740a-505f-be70-8b45256161fd', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, position: 5, isVisible: true, size: 140 },
    { universalIdentifier: '0d179751-417e-5c30-a7f9-aec274c938a1', fieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD, position: 6, isVisible: true, size: 110 },
  ],
  filters: [
    {
      universalIdentifier: '31cef9ae-a019-5f4e-b880-647ac9596408',
      fieldMetadataUniversalIdentifier: PAYMENT_PERSON_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
  sorts: [
    {
      universalIdentifier: 'be814573-8cd1-5754-a285-9a63cb42bd37',
      fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD,
      direction: ViewSortDirection.DESC,
    },
  ],
});
