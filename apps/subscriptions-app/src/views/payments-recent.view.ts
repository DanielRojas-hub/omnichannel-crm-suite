import {
  AggregateOperations,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_APPLIED_AT_FIELD,
  PAYMENT_EMPLOYEE_FIELD,
  PAYMENT_METHOD_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_STATUS_FIELD,
  PAYMENT_SUBSCRIPTION_FIELD,
  VIEW_PAYMENTS_RECENT,
} from 'src/constants/universal-identifiers';

// Latest money in, with the running total in the footer.
export default defineView({
  universalIdentifier: VIEW_PAYMENTS_RECENT,
  name: 'Recent',
  objectUniversalIdentifier: PAYMENT_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconReceipt',
  position: 1,
  fields: [
    { universalIdentifier: 'ee6e98ed-64b8-5b62-b7bd-03a54fcc6b75', fieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '776f1d90-9bc0-5bc8-b787-fd54a2e6f894', fieldMetadataUniversalIdentifier: PAYMENT_SUBSCRIPTION_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: 'b77b1c5a-81d2-5764-a3ae-9a4b69ae7b67', fieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD, position: 2, isVisible: true, size: 140, aggregateOperation: AggregateOperations.SUM },
    { universalIdentifier: '0614a859-29c9-5709-86cb-73f38a4e9e84', fieldMetadataUniversalIdentifier: PAYMENT_METHOD_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: '358fb1f7-43e9-545d-a0b0-7482cf5514c7', fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, position: 4, isVisible: true, size: 140 },
    { universalIdentifier: '03dc7a3a-97e4-5361-b53e-98abba46e705', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, position: 5, isVisible: true, size: 160 },
    { universalIdentifier: '04513615-b980-59b1-a55f-ff75ee420754', fieldMetadataUniversalIdentifier: PAYMENT_EMPLOYEE_FIELD, position: 6, isVisible: true, size: 180 },
    { universalIdentifier: '7d2f9579-e51c-57fa-9629-d9ac354ad27f', fieldMetadataUniversalIdentifier: PAYMENT_APPLIED_AT_FIELD, position: 7, isVisible: true, size: 160 },
  ],
  sorts: [
    { universalIdentifier: 'fa7f1044-67a1-562d-8827-ed1b4aeac665', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, direction: ViewSortDirection.DESC },
  ],
});
