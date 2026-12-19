import {
  AggregateOperations,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  PAYOUT_AMOUNT_FIELD,
  PAYOUT_BATCH_FIELD,
  PAYOUT_EMPLOYEE_FIELD,
  PAYOUT_METHOD_FIELD,
  PAYOUT_NAME_FIELD,
  PAYOUT_OBJECT,
  PAYOUT_PAID_AT_FIELD,
  PAYOUT_PAID_BY_FIELD,
  PAYOUT_TEAM_FIELD,
  VIEW_PAYOUTS_RECENT,
} from 'src/constants/universal-identifiers';

// Latest payouts first.
export default defineView({
  universalIdentifier: VIEW_PAYOUTS_RECENT,
  name: 'Recent',
  objectUniversalIdentifier: PAYOUT_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconCash',
  position: 1,
  fields: [
    { universalIdentifier: '704c5049-1eba-5933-9ebd-460c163ac4e5', fieldMetadataUniversalIdentifier: PAYOUT_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'caace839-be02-5d65-964e-a64c4e6f7f59', fieldMetadataUniversalIdentifier: PAYOUT_TEAM_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '365a750d-1842-502e-8f09-9efb2fee0fd5', fieldMetadataUniversalIdentifier: PAYOUT_EMPLOYEE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '6e26c1ab-4897-551f-9dba-0e05d482edc2', fieldMetadataUniversalIdentifier: PAYOUT_AMOUNT_FIELD, position: 3, isVisible: true, size: 140, aggregateOperation: AggregateOperations.SUM },
    { universalIdentifier: 'e0487246-5696-565d-a75a-79387d5b6210', fieldMetadataUniversalIdentifier: PAYOUT_PAID_AT_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: '8f3a4bea-b60a-569b-8df0-ada75c889d8d', fieldMetadataUniversalIdentifier: PAYOUT_PAID_BY_FIELD, position: 5, isVisible: true, size: 180 },
    { universalIdentifier: '9c4a79ec-6efc-58ce-98bb-06b00979c3fc', fieldMetadataUniversalIdentifier: PAYOUT_BATCH_FIELD, position: 6, isVisible: true, size: 200 },
    { universalIdentifier: 'd10a5fdf-1c64-5494-9026-ea1379905d02', fieldMetadataUniversalIdentifier: PAYOUT_METHOD_FIELD, position: 7, isVisible: true, size: 140 },
  ],
  sorts: [
    { universalIdentifier: '543416fe-8090-5e10-ae10-2c7a7a9a5fd4', fieldMetadataUniversalIdentifier: PAYOUT_PAID_AT_FIELD, direction: ViewSortDirection.DESC },
  ],
});
