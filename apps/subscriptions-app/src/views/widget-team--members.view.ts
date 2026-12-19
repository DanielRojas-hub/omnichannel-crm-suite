import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  EMPLOYEE_IS_ACTIVE_FIELD,
  EMPLOYEE_JOINED_AT_FIELD,
  EMPLOYEE_MEMBER_FIELD,
  EMPLOYEE_NAME_FIELD,
  EMPLOYEE_OBJECT,
  EMPLOYEE_TEAM_FIELD,
  VIEW_WIDGET_TEAM_MEMBERS,
} from 'src/constants/universal-identifiers';

// The "Members" table on the team record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Employees index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_TEAM_MEMBERS,
  name: 'Members on team page',
  objectUniversalIdentifier: EMPLOYEE_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconUserStar',
  fields: [
    { universalIdentifier: '7359dbdb-fba5-55b5-a280-dd6e9f10afe9', fieldMetadataUniversalIdentifier: EMPLOYEE_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '3a1bc8a5-4c51-5367-bedd-729f319bdbf4', fieldMetadataUniversalIdentifier: EMPLOYEE_IS_ACTIVE_FIELD, position: 1, isVisible: true, size: 100 },
    { universalIdentifier: '2ba746b3-5435-5fcb-849a-6573f309fd0e', fieldMetadataUniversalIdentifier: EMPLOYEE_MEMBER_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '7fe7b27c-04bc-52a0-a464-b1d820bf1775', fieldMetadataUniversalIdentifier: EMPLOYEE_JOINED_AT_FIELD, position: 3, isVisible: true, size: 160 },
  ],
  filters: [
    {
      universalIdentifier: 'ecdf6abc-51dc-534a-8ce5-f61cb3d6c63d',
      fieldMetadataUniversalIdentifier: EMPLOYEE_TEAM_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
