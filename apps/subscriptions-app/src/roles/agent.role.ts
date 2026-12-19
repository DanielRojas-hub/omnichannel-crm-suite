import { defineRole } from 'twenty-sdk/define';

import { AGENT, fieldPermissions, objectPermissions, permissionFlags, roleSwitches } from 'src/constants/role-matrix';
import { AGENT_ROLE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

// The everyday role: sells and serves customers. What it sees and does is the
// table in src/constants/role-matrix.ts (and docs/layout-y-roles.md).
//
// Same identifier as the old "Subscriptions Agent": the rename keeps whoever
// had that role.
export default defineRole({
  universalIdentifier: AGENT_ROLE_UNIVERSAL_IDENTIFIER,
  label: 'Agent',
  description:
    'Sells and serves customers: the inbox, customers, the funnel, subscriptions and payments. Reads the price list; never sees commissions, payouts or dashboards.',
  icon: 'IconUserStar',
  ...roleSwitches(AGENT),
  canUpdateAllSettings: false,
  canAccessAllTools: false,
  canBeAssignedToUsers: true,
  canBeAssignedToAgents: false,
  canBeAssignedToApiKeys: false,
  objectPermissions: objectPermissions(AGENT),
  fieldPermissions: fieldPermissions(AGENT),
  permissionFlagUniversalIdentifiers: permissionFlags(AGENT),
});
