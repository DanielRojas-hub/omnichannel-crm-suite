import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  PAYOUT_AMOUNT_FIELD,
  PAYOUT_BATCH_FIELD,
  PAYOUT_EMPLOYEE_FIELD,
  PAYOUT_METHOD_FIELD,
  PAYOUT_NAME_FIELD,
  PAYOUT_OBJECT,
  PAYOUT_PAID_AT_FIELD,
  VIEW_WIDGET_EMPLOYEE_PAYOUTS,
} from 'src/constants/universal-identifiers';

// The "Payouts" table on the employee record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Payouts index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_EMPLOYEE_PAYOUTS,
  name: 'Payouts on employee page',
  objectUniversalIdentifier: PAYOUT_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconCash',
  fields: [
    { universalIdentifier: 'b775b299-028d-5b5d-99bb-805dd12973a9', fieldMetadataUniversalIdentifier: PAYOUT_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '7a4f3ee7-b5fb-539a-ae45-007a9f1bf38e', fieldMetadataUniversalIdentifier: PAYOUT_AMOUNT_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: '79e9caa5-18fd-54f7-b7dc-2225ac3ea0ca', fieldMetadataUniversalIdentifier: PAYOUT_PAID_AT_FIELD, position: 2, isVisible: true, size: 160 },
    { universalIdentifier: '214d8272-5968-5801-9bc0-c78d66aaa4de', fieldMetadataUniversalIdentifier: PAYOUT_BATCH_FIELD, position: 3, isVisible: true, size: 200 },
    { universalIdentifier: '910c13c6-ab55-52bd-a1d3-98ab6bdbb989', fieldMetadataUniversalIdentifier: PAYOUT_METHOD_FIELD, position: 4, isVisible: true, size: 140 },
  ],
  filters: [
    {
      universalIdentifier: '1333a8c6-b39a-5a97-a6e5-a6b42c9b1d25',
      fieldMetadataUniversalIdentifier: PAYOUT_EMPLOYEE_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
