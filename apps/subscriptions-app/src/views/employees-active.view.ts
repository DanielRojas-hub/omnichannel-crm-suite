import {
  ViewFilterOperand,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  EMPLOYEE_IS_ACTIVE_FIELD,
  EMPLOYEE_JOINED_AT_FIELD,
  EMPLOYEE_MEMBER_FIELD,
  EMPLOYEE_NAME_FIELD,
  EMPLOYEE_OBJECT,
  EMPLOYEE_TEAM_FIELD,
  VIEW_EMPLOYEES_ACTIVE,
} from 'src/constants/universal-identifiers';

// Who takes part in the payout split.
export default defineView({
  universalIdentifier: VIEW_EMPLOYEES_ACTIVE,
  name: 'Active employees',
  objectUniversalIdentifier: EMPLOYEE_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconUserStar',
  position: 1,
  fields: [
    { universalIdentifier: 'a7edf261-f001-5e1e-a197-db8dbab82072', fieldMetadataUniversalIdentifier: EMPLOYEE_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'c1b80b61-8274-501a-956c-1fca8138daae', fieldMetadataUniversalIdentifier: EMPLOYEE_TEAM_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '49c8affc-a7d7-50c6-8d0c-f5b28bc798fa', fieldMetadataUniversalIdentifier: EMPLOYEE_MEMBER_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '482de004-e124-5300-999f-a58022124ed3', fieldMetadataUniversalIdentifier: EMPLOYEE_JOINED_AT_FIELD, position: 3, isVisible: true, size: 160 },
  ],
  filters: [
    { universalIdentifier: '4eff6780-1c01-5f32-af91-fd8df2ad8aad', fieldMetadataUniversalIdentifier: EMPLOYEE_IS_ACTIVE_FIELD, operand: ViewFilterOperand.IS, value: true },
  ],
});
