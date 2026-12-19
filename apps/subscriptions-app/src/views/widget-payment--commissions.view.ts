import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  COMMISSION_AMOUNT_FIELD,
  COMMISSION_EMPLOYEE_FIELD,
  COMMISSION_NAME_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_PAYMENT_FIELD,
  COMMISSION_RATE_FIELD,
  COMMISSION_STATUS_FIELD,
  COMMISSION_TEAM_FIELD,
  VIEW_WIDGET_PAYMENT_COMMISSIONS,
} from 'src/constants/universal-identifiers';

// The "Commissions" table on the payment record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Commissions index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_PAYMENT_COMMISSIONS,
  name: 'Commissions on payment page',
  objectUniversalIdentifier: COMMISSION_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconCoin',
  fields: [
    { universalIdentifier: '359ce2b2-1115-53e6-ad46-a1024d3b521f', fieldMetadataUniversalIdentifier: COMMISSION_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '750c4c1f-1c4d-5df3-8723-4b99dde40137', fieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: 'd1a5a445-bd0d-54d5-afdb-e861389baec4', fieldMetadataUniversalIdentifier: COMMISSION_RATE_FIELD, position: 2, isVisible: true, size: 110 },
    { universalIdentifier: '01a87084-8f47-57ae-bf00-a48727527367', fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: '03f05fdc-7d69-59cf-92cb-8053605645aa', fieldMetadataUniversalIdentifier: COMMISSION_TEAM_FIELD, position: 4, isVisible: true, size: 180 },
    { universalIdentifier: 'efedb365-4ae4-5357-8634-930f61197c4d', fieldMetadataUniversalIdentifier: COMMISSION_EMPLOYEE_FIELD, position: 5, isVisible: true, size: 180 },
  ],
  filters: [
    {
      universalIdentifier: 'ce464307-dfec-56b7-9b19-eaaabb0ce55d',
      fieldMetadataUniversalIdentifier: COMMISSION_PAYMENT_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
