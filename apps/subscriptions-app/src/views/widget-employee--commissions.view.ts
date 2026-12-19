import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  COMMISSION_AMOUNT_FIELD,
  COMMISSION_EARNED_AT_FIELD,
  COMMISSION_EMPLOYEE_FIELD,
  COMMISSION_NAME_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_PAYOUT_BATCH_FIELD,
  COMMISSION_STATUS_FIELD,
  VIEW_WIDGET_EMPLOYEE_COMMISSIONS,
} from 'src/constants/universal-identifiers';

// The "Commissions" table on the employee record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Commissions index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_EMPLOYEE_COMMISSIONS,
  name: 'Commissions on employee page',
  objectUniversalIdentifier: COMMISSION_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconCoin',
  fields: [
    { universalIdentifier: 'fe3edf10-b92d-5617-b112-1285f4bd037f', fieldMetadataUniversalIdentifier: COMMISSION_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'dca61c6f-7c8b-519d-a071-4c8f657d4288', fieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: '136185e9-e696-5d2a-8e24-d26c6cbd6dcf', fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, position: 2, isVisible: true, size: 140 },
    { universalIdentifier: '3877d770-4e19-5189-a70f-e2f7df338fcc', fieldMetadataUniversalIdentifier: COMMISSION_EARNED_AT_FIELD, position: 3, isVisible: true, size: 160 },
    { universalIdentifier: 'abf3db1a-5c02-54d3-9323-8bc7535cd7ef', fieldMetadataUniversalIdentifier: COMMISSION_PAYOUT_BATCH_FIELD, position: 4, isVisible: true, size: 200 },
  ],
  filters: [
    {
      universalIdentifier: '23b5ebdc-3a65-5a7b-b9d7-03eeab402491',
      fieldMetadataUniversalIdentifier: COMMISSION_EMPLOYEE_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
