import {
  AggregateOperations,
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  COMMISSION_AMOUNT_FIELD,
  COMMISSION_EARNED_AT_FIELD,
  COMMISSION_EMPLOYEE_FIELD,
  COMMISSION_NAME_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_PAYMENT_FIELD,
  COMMISSION_RATE_FIELD,
  COMMISSION_STATUS_FIELD,
  COMMISSION_TEAM_FIELD,
  VIEW_COMMISSIONS_PENDING,
} from 'src/constants/universal-identifiers';

// What the owner still owes, with the total in the footer. Group by team to see each pool.
export default defineView({
  universalIdentifier: VIEW_COMMISSIONS_PENDING,
  name: 'Pending',
  objectUniversalIdentifier: COMMISSION_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconCoin',
  position: 1,
  fields: [
    { universalIdentifier: '3f867bfc-9e07-5ace-a5a5-d71ea955750e', fieldMetadataUniversalIdentifier: COMMISSION_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '58e1669e-de3e-5c11-8a39-6a3e436aa760', fieldMetadataUniversalIdentifier: COMMISSION_TEAM_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: 'cb7af9cc-0d67-5e31-9cae-ff0e235a5013', fieldMetadataUniversalIdentifier: COMMISSION_EMPLOYEE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '58edc295-3993-57fd-abb3-3bdb79a07d1d', fieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD, position: 3, isVisible: true, size: 140, aggregateOperation: AggregateOperations.SUM },
    { universalIdentifier: '7b2e9d95-5912-5156-83bb-dfb057b39923', fieldMetadataUniversalIdentifier: COMMISSION_RATE_FIELD, position: 4, isVisible: true, size: 110 },
    { universalIdentifier: 'b15c080e-0aad-57fc-a1dc-d4efb78e7049', fieldMetadataUniversalIdentifier: COMMISSION_EARNED_AT_FIELD, position: 5, isVisible: true, size: 160 },
    { universalIdentifier: '6ffecfb5-e630-549c-97bd-8aee3ed38dcb', fieldMetadataUniversalIdentifier: COMMISSION_PAYMENT_FIELD, position: 6, isVisible: true, size: 180 },
  ],
  filters: [
    { universalIdentifier: '1c95d787-8954-52c0-a313-0c014ecfcf53', fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['PENDING'] },
  ],
  sorts: [
    { universalIdentifier: '52ee3148-b5d9-5984-9560-87ca352133f3', fieldMetadataUniversalIdentifier: COMMISSION_EARNED_AT_FIELD, direction: ViewSortDirection.DESC },
  ],
});
