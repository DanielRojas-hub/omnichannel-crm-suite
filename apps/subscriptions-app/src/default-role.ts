import { defineApplicationRole } from 'twenty-sdk/define';

import {
  APP_DISPLAY_NAME,
  DEFAULT_ROLE_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// The role the app's logic functions run as.
//
// Read and update everything, never destroy: a bug in an action must not be
// able to erase data. Soft delete is allowed so the seeder can undo itself.
export default defineApplicationRole({
  universalIdentifier: DEFAULT_ROLE_UNIVERSAL_IDENTIFIER,
  label: `${APP_DISPLAY_NAME} default function role`,
  description:
    'Role the Subscriptions logic functions execute with. Reads and writes records, installs the recommended workflows, never destroys anything.',
  canReadAllObjectRecords: true,
  canUpdateAllObjectRecords: true,
  canSoftDeleteAllObjectRecords: true,
  canDestroyAllObjectRecords: false,
  // Only the app runs as this role. Left out, the three switches default to
  // true on the server, and the role showed up in the member role picker
  // with read, write and delete on every record.
  canBeAssignedToUsers: false,
  canBeAssignedToAgents: false,
  canBeAssignedToApiKeys: false,
  // Two system flags, each with its reason below. WORKFLOWS: the
  // "Install automations" button creates the recommended workflows through
  // `createWorkflow` / `createWorkflowVersionStep` / `activateWorkflowVersion`,
  // which check this flag on the role behind the token. It was measured in
  // docs/pendientes.md (2026-09-06): without it the very first mutation is
  // refused. The identifiers are stable and live in
  // `packages/twenty-shared/src/constants/SystemPermissionFlag.ts`; they are
  // not imported so the app does not drag `twenty-shared` into its bundle.
  permissionFlagUniversalIdentifiers: [
    // WORKFLOWS: installs the recommended workflows.
    '6189e7bd-4051-5752-b6b1-5f31358fbaf1',
    // VIEWS: Arrange pages, Install and the owner's «Create the views» write
    // views the app did not create — the fields of the standard record pages,
    // the customer lists per platform. Since Twenty 2.42 that asks the VIEWS
    // flag of whoever writes, and when the app writes it is this role
    // (`ViewAccessService.hasViewsPermission` with the `applicationId`):
    // without it, «You do not have permission to modify this view».
    'c68354c4-535d-53a9-848a-e3a6774b5fb8',
  ],
});
