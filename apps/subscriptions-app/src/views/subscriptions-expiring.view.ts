import {
  ViewFilterGroupLogicalOperator,
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  SUBSCRIPTION_OBJECT,
  SUB_PERSON_FIELD,
  SUB_PLATFORM_FIELD,
  SUB_EXPIRES_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_REMINDER_SENT_AT_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STATUS_FIELD,
  VIEW_SUBSCRIPTIONS_EXPIRING,
} from 'src/constants/universal-identifiers';

// What an agent should be chasing this week. `NEXT_7_DAY` is the stringified relative filter Twenty parses in `relativeDateFilterStringifiedSchema`.
//
// TODAY TOO (#252)
// `NEXT_7_DAY` starts **tomorrow** at midnight (`resolveRelativeDateFilter`, case
// NEXT: the start of the next period), so what ended tonight at 23:30 was in no
// list. Today goes in with an OR group: loose filters are ANDed with the
// outermost group (`computeRecordGqlOperationFilter`), so this reads «active,
// and today or in the next seven days».
export default defineView({
  universalIdentifier: VIEW_SUBSCRIPTIONS_EXPIRING,
  name: 'Expiring in 7 days',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconAlarm',
  position: 2,
  fields: [
    { universalIdentifier: '84841a13-2c5b-5f4f-9f45-c05d3760e28e', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '288b3ba5-df1d-575b-a1b8-24b98b63a2d4', fieldMetadataUniversalIdentifier: SUB_PERSON_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '72e8017a-7c84-596e-82f2-9de5fc7a6c10', fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD, position: 1.5, isVisible: true, size: 140 },
    { universalIdentifier: 'e07cb7ce-0298-50df-83ce-127374fd34d0', fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '84ce4e36-e7f0-57eb-9f9d-fb9ae0679b7f', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 3, isVisible: true, size: 160 },
    { universalIdentifier: '072e5b44-e850-5359-8047-0f9c4806b646', fieldMetadataUniversalIdentifier: SUB_REMINDER_SENT_AT_FIELD, position: 4, isVisible: true, size: 160 },
  ],
  filterGroups: [
    { universalIdentifier: 'fefd62c5-dad3-5edc-b3cf-5d14eb73f187', logicalOperator: ViewFilterGroupLogicalOperator.OR },
  ],
  filters: [
    { universalIdentifier: '22fc3ea5-5831-5c17-8b10-523f1e7e87d9', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['ACTIVE'] },
    { universalIdentifier: '053f1d12-85d2-5bf3-88cf-595662f78059', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, operand: ViewFilterOperand.IS_TODAY, value: '', viewFilterGroupUniversalIdentifier: 'fefd62c5-dad3-5edc-b3cf-5d14eb73f187', positionInViewFilterGroup: 0 },
    { universalIdentifier: 'f41b7110-901e-5768-bd49-83131a89f21b', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, operand: ViewFilterOperand.IS_RELATIVE, value: 'NEXT_7_DAY', viewFilterGroupUniversalIdentifier: 'fefd62c5-dad3-5edc-b3cf-5d14eb73f187', positionInViewFilterGroup: 1 },
  ],
  sorts: [
    { universalIdentifier: '28453809-73a8-595a-8790-d6d8b190590c', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, direction: ViewSortDirection.ASC },
  ],
});
