import {
  AggregateOperations,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  COMMISSION_AMOUNT_FIELD,
  COMMISSION_EARNED_AT_FIELD,
  COMMISSION_EMPLOYEE_FIELD,
  COMMISSION_NAME_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_STATUS_FIELD,
  COMMISSION_TEAM_FIELD,
  VIEW_COMMISSIONS_BY_STATUS,
} from 'src/constants/universal-identifiers';

// Each column shows its total: pending is what the teams are owed.
export default defineView({
  universalIdentifier: VIEW_COMMISSIONS_BY_STATUS,
  name: 'By status',
  objectUniversalIdentifier: COMMISSION_OBJECT,
  type: ViewType.KANBAN,
  icon: 'IconLayoutKanban',
  position: 2,
  mainGroupByFieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD,
  kanbanAggregateOperation: AggregateOperations.SUM,
  kanbanAggregateOperationFieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD,
  fields: [
    { universalIdentifier: '5cc1fe96-a6bf-579a-adf3-616e3b4cb2a4', fieldMetadataUniversalIdentifier: COMMISSION_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '37585d80-2bd1-5985-84bb-db2b4fdd0a71', fieldMetadataUniversalIdentifier: COMMISSION_TEAM_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: 'fd72a9ca-6d8b-5eca-87ea-b478e249666f', fieldMetadataUniversalIdentifier: COMMISSION_EMPLOYEE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: 'b8c32205-0bc0-5847-bc7a-347ef2c9c1da', fieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: 'e9315ec6-6242-5cb7-8d8c-83f1507698d4', fieldMetadataUniversalIdentifier: COMMISSION_EARNED_AT_FIELD, position: 4, isVisible: true, size: 160 },
  ],
  groups: [
    { universalIdentifier: '570a3d6d-bd05-513e-a889-09d060f3080c', fieldValue: 'PENDING', position: 0, isVisible: true },
    { universalIdentifier: '6efdf882-9bf8-5aaa-9df0-dbc697800709', fieldValue: 'PAID', position: 1, isVisible: true },
    { universalIdentifier: '0dd85dac-c2b3-5dac-adf6-040423887af9', fieldValue: 'VOID', position: 2, isVisible: true },
  ],
});
