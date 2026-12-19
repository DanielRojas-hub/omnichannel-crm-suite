import { defineRole } from 'twenty-sdk/define';

import { OWNER, fieldPermissions, objectPermissions, permissionFlags, roleSwitches } from 'src/constants/role-matrix';
import { OWNER_ROLE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

// The business owner: everything the agent does, plus the catalog and its
// prices, employees, teams and commissions, members and their roles, the
// workflows and the dashboards. Installing apps, connecting channels and the
// workspace settings stay with Admin. The table is in
// src/constants/role-matrix.ts (and docs/layout-y-roles.md).
export default defineRole({
  universalIdentifier: OWNER_ROLE_UNIVERSAL_IDENTIFIER,
  label: 'Owner',
  description:
    'Runs the business: catalog and prices, employees, teams and commissions, members and roles, workflows and dashboards. Installing apps, channels and workspace settings stay with Admin.',
  icon: 'IconCrown',
  ...roleSwitches(OWNER),
  canUpdateAllSettings: false,
  canAccessAllTools: false,
  canBeAssignedToUsers: true,
  canBeAssignedToAgents: false,
  canBeAssignedToApiKeys: false,
  objectPermissions: objectPermissions(OWNER),
  fieldPermissions: fieldPermissions(OWNER),
  permissionFlagUniversalIdentifiers: permissionFlags(OWNER),
});
