// What a caller's roles allow, without the network: kept apart from
// `caller.ts` so it can be tested without loading the API client.

import { OWNER_ROLE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/** A role as `currentUser.workspaceMember.roles` returns it. */
export type RoleRow = {
  universalIdentifier?: string | null;
  canUpdateAllSettings?: boolean | null;
};

/**
 * May someone with these roles see and move the business's money (This month,
 * commissions, paying a team)? Only the Owner role, or a workspace admin.
 *
 * By role and not by "may write payouts" (#216): Twenty's default role,
 * Member, can update every object, payouts included, so whoever had just
 * accepted an invitation saw the money and passed the lock on paying a team.
 * Admin is recognised the way Twenty itself does — `canUpdateAllSettings` —
 * and the Owner by the universal identifier this app gives it. A new role
 * that should handle money has to be added here on purpose.
 */
export const canManageMoneyByRoles = (roles: readonly RoleRow[]): boolean =>
  roles.some(
    (role) => role.universalIdentifier === OWNER_ROLE_UNIVERSAL_IDENTIFIER || role.canUpdateAllSettings === true,
  );
