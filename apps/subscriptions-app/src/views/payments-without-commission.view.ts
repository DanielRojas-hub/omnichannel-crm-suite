import {
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_COMMISSION_ISSUE_FIELD,
  PAYMENT_EMPLOYEE_FIELD,
  PAYMENT_METHOD_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_PLATFORM_FIELD,
  PAYMENT_SUBSCRIPTION_FIELD,
  VIEW_PAYMENTS_WITHOUT_COMMISSION,
} from 'src/constants/universal-identifiers';

// Sales that should have left a commission and did not, or left one no team
// payout will include (#226): the owner's list to go through, linked from
// "This month" on Home. The issue and "Registered by" side by side, because
// setting the second is what fixes the first (commission-issue.ts).
export default defineView({
  universalIdentifier: VIEW_PAYMENTS_WITHOUT_COMMISSION,
  name: 'Sales without commission',
  objectUniversalIdentifier: PAYMENT_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconAlertTriangle',
  position: 3,
  fields: [
    { universalIdentifier: '7f26bf01-659f-5a02-81a1-4db68a035e51', fieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'cf7fcb5f-5078-5b9a-b83c-c6505a6ca0a0', fieldMetadataUniversalIdentifier: PAYMENT_COMMISSION_ISSUE_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '7b5f9a84-f7b0-5841-a092-f16ed55bb3aa', fieldMetadataUniversalIdentifier: PAYMENT_EMPLOYEE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: 'a28bc79d-43b4-57da-a0b3-ed2d0fe410f8', fieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD, position: 3, isVisible: true, size: 130 },
    { universalIdentifier: '6a0b42ca-785c-58f1-b425-32ef3e5168ec', fieldMetadataUniversalIdentifier: PAYMENT_METHOD_FIELD, position: 4, isVisible: true, size: 130 },
    { universalIdentifier: '765eca9c-fc0b-51fb-a636-133cc5a1a6ac', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, position: 5, isVisible: true, size: 160 },
    { universalIdentifier: 'ba1f20ab-2da3-5ced-ad13-abb708eccbab', fieldMetadataUniversalIdentifier: PAYMENT_PLATFORM_FIELD, position: 6, isVisible: true, size: 150 },
    { universalIdentifier: '76a193c2-363c-56ec-9af7-722b8b9e6a4f', fieldMetadataUniversalIdentifier: PAYMENT_SUBSCRIPTION_FIELD, position: 7, isVisible: true, size: 180 },
  ],
  filters: [
    { universalIdentifier: '73601734-324c-5a5e-b5a9-ca6df31942e5', fieldMetadataUniversalIdentifier: PAYMENT_COMMISSION_ISSUE_FIELD, operand: ViewFilterOperand.IS_NOT_EMPTY, value: '' },
  ],
  sorts: [
    { universalIdentifier: 'ed2ccada-1e3f-5ed6-871b-73abd22e610f', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, direction: ViewSortDirection.DESC },
  ],
});
