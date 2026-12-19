import { defineIndex } from 'twenty-sdk/define';

import {
  EMPLOYEE_MEMBER_FIELD,
  EMPLOYEE_OBJECT,
  EMPLOYEE_TEAM_FIELD,
  IDX_EMPLOYEE_MEMBER_TEAM,
  IDX_EMPLOYEE_MEMBER_TEAM_MEMBER_FIELD,
  IDX_EMPLOYEE_MEMBER_TEAM_TEAM_FIELD,
} from 'src/constants/universal-identifiers';

// One employee row per member and team. A member who sells for two platforms is
// in a team of each, with a row per team, and each team splits its own pool; the
// sale picks the row of the subscription's platform (accrue-commission.ts).
export default defineIndex({
  universalIdentifier: IDX_EMPLOYEE_MEMBER_TEAM,
  objectUniversalIdentifier: EMPLOYEE_OBJECT,
  isUnique: true,
  fields: [
    { universalIdentifier: IDX_EMPLOYEE_MEMBER_TEAM_MEMBER_FIELD, fieldUniversalIdentifier: EMPLOYEE_MEMBER_FIELD },
    { universalIdentifier: IDX_EMPLOYEE_MEMBER_TEAM_TEAM_FIELD, fieldUniversalIdentifier: EMPLOYEE_TEAM_FIELD },
  ],
});
