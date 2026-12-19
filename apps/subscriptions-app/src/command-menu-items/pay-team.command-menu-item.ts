import { defineCommandMenuItem, numberOfSelectedRecords, targetObjectWritePermissions } from 'twenty-sdk/define';

import { CMD_PAY_TEAM, FORM_PAY_TEAM_FRONT_COMPONENT, TEAM_OBJECT } from 'src/constants/universal-identifiers';

// «Pay the team», fixed on a team's page (#227): the owner's form, with the
// pool, the split and a summary at the end. It replaces the manual workflow,
// which showed none of that and needed the Workflows permission. Only for
// whoever can write payouts, the owner and the admin; the condition only hides
// the button, and the route checks the role anyway.
export default defineCommandMenuItem({
  universalIdentifier: CMD_PAY_TEAM,
  label: 'Pay the team',
  shortLabel: 'Pay the team',
  isPinned: true,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: TEAM_OBJECT,
  frontComponentUniversalIdentifier: FORM_PAY_TEAM_FRONT_COMPONENT,
  conditionalAvailabilityExpression: numberOfSelectedRecords === 1 && targetObjectWritePermissions.payout,
});
