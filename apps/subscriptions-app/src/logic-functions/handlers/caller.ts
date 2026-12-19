import { MetadataApiClient } from 'twenty-client-sdk/metadata';

import { type RoleRow, canManageMoneyByRoles } from 'src/logic-functions/handlers/permissions';

// Who is calling, and what may they do?
//
// Two decisions, both checked on the server and not by hiding a button: a
// manual workflow is reachable by anyone who can see the record, and the HTTP
// route by anyone with a session.
//
//   · Move money (pay a team, see This month): the Owner role and workspace
//     admins, by role (permissions.ts). It used to be "whoever may write
//     payouts", which Twenty's default Member role also passes — it can update
//     every object — so a member who had just accepted an invitation saw the
//     money and could pay a team (#216). Before that it was APPLICATIONS, which
//     also opens Settings → Apps: an owner would have had to be able to install
//     and uninstall apps to pay a team.
//   · Install or reinstall the automations, load the sample price lists: the
//     native APPLICATIONS flag, i.e. the people who installed this app.
//
// `currentUser` resolves to the real caller — a run started by a person
// carries a token delegated to that person — and reports that person's own
// roles and flags, not the app's. Its `workspaceMember.roles` needs no ROLES
// permission: Twenty resolves it for whoever is asking about themselves.

export type Caller = {
  workspaceMemberId: string | null;
  canManageMoney: boolean;
  canInstall: boolean;
};

const INSTALL_FLAG = 'APPLICATIONS';

export const resolveCaller = async (fallbackMemberId: string | null): Promise<Caller> => {
  try {
    const { currentUser } = await new MetadataApiClient().query({
      currentUser: {
        workspaceMember: { id: true, roles: { universalIdentifier: true, canUpdateAllSettings: true } },
        currentUserWorkspace: { permissionFlags: true },
      },
    });

    const flags = (currentUser?.currentUserWorkspace?.permissionFlags ?? []) as string[];
    const roles = (currentUser?.workspaceMember?.roles ?? []) as RoleRow[];

    return {
      workspaceMemberId: currentUser?.workspaceMember?.id ?? fallbackMemberId,
      canManageMoney: canManageMoneyByRoles(roles),
      canInstall: flags.includes(INSTALL_FLAG),
    };
  } catch {
    // No person behind the token (cron, API key, app role): nobody to trust.
    return { workspaceMemberId: fallbackMemberId, canManageMoney: false, canInstall: false };
  }
};
