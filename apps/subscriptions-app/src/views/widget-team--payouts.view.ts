import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  PAYOUT_AMOUNT_FIELD,
  PAYOUT_BATCH_FIELD,
  PAYOUT_EMPLOYEE_FIELD,
  PAYOUT_NAME_FIELD,
  PAYOUT_OBJECT,
  PAYOUT_PAID_AT_FIELD,
  PAYOUT_TEAM_FIELD,
  VIEW_WIDGET_TEAM_PAYOUTS,
} from 'src/constants/universal-identifiers';

// The "Payouts" table on the team record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Payouts index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_TEAM_PAYOUTS,
  name: 'Payouts on team page',
  objectUniversalIdentifier: PAYOUT_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconCash',
  fields: [
    { universalIdentifier: 'ae546990-ee62-5a0f-a44f-72f71d331744', fieldMetadataUniversalIdentifier: PAYOUT_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'a0da5e85-6875-574f-96aa-5f3fa31176ff', fieldMetadataUniversalIdentifier: PAYOUT_AMOUNT_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: 'ca1440a6-dc80-54e0-9076-d1d776c6ec18', fieldMetadataUniversalIdentifier: PAYOUT_EMPLOYEE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '14b6c0b1-db8e-5a50-b806-dc844b78b247', fieldMetadataUniversalIdentifier: PAYOUT_PAID_AT_FIELD, position: 3, isVisible: true, size: 160 },
    { universalIdentifier: '49742575-27eb-5600-9f6f-412102c103e9', fieldMetadataUniversalIdentifier: PAYOUT_BATCH_FIELD, position: 4, isVisible: true, size: 200 },
  ],
  filters: [
    {
      universalIdentifier: '8fe2bedf-8111-5a24-ae3b-6e1a0605f088',
      fieldMetadataUniversalIdentifier: PAYOUT_TEAM_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
