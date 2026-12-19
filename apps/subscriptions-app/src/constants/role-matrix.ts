import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, SystemPermissionFlag } from 'twenty-sdk/define';

import {
  COMMISSION_OBJECT,
  EMPLOYEE_OBJECT,
  PAYMENT_BUSINESS_AMOUNT_FIELD,
  PAYMENT_COMMISSION_AMOUNT_FIELD,
  PAYMENT_COMMISSION_ISSUE_FIELD,
  PAYMENT_OBJECT,
  PAYOUT_OBJECT,
  PERSON_BUSINESS_TOTAL_FIELD,
  PERSON_COMMISSION_TOTAL_FIELD,
  PERSON_REVENUE_TOTAL_FIELD,
  PLATFORM_COMMISSION_METHODS_FIELD,
  PLATFORM_COMMISSION_RATE_FIELD,
  PLATFORM_OBJECT,
  PRICE_PACKAGE_OBJECT,
  SERVICE_OBJECT,
  SERVICE_PLAN_OBJECT,
  SUBSCRIPTION_ACCESS_OBJECT,
  SUBSCRIPTION_OBJECT,
  TEAM_OBJECT,
} from 'src/constants/universal-identifiers';

// Who sees and does what: the app's two human roles as data. The role files
// (src/roles/) are built from it and the tests read it, so the table in
// docs/layout-y-roles.md, the roles and their tests cannot drift apart.
//
// HOW TWENTY READS A ROLE (v2.39.1)
// Four switches for every object — read, update, delete to the trash,
// destroy — plus one exception per object that wins over them in both
// directions: it can grant what a switch denies, or deny what it grants
// (workspace-roles-permissions-cache.service.ts). A denied object gets all four
// set, because Settings rejects "write without read".
//
// Chat's objects are never named here: they take the role-wide switches. The
// app does depend on Chat since 2026-09-26, but only for what it hangs on the
// conversation's "Customer" tab (constants, CHAT_CONVERSATION_*): the roles need no more.
// Workflow records ignore all of this and follow the WORKFLOWS flag.
//
// Admin is Twenty's native role and is not described here.

export type Access = { read: boolean; update: boolean; softDelete: boolean; destroy: boolean };

const NONE: Access = { read: false, update: false, softDelete: false, destroy: false };
const READ: Access = { read: true, update: false, softDelete: false, destroy: false };
const WRITE: Access = { read: true, update: true, softDelete: false, destroy: false };
const WRITE_AND_DELETE: Access = { read: true, update: true, softDelete: true, destroy: false };

export const ROLE_OBJECTS = {
  person: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  opportunity: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  task: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.task.universalIdentifier,
  note: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.note.universalIdentifier,
  dashboard: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.dashboard.universalIdentifier,
  subscription: SUBSCRIPTION_OBJECT,
  subscriptionAccess: SUBSCRIPTION_ACCESS_OBJECT,
  payment: PAYMENT_OBJECT,
  platform: PLATFORM_OBJECT,
  service: SERVICE_OBJECT,
  servicePlan: SERVICE_PLAN_OBJECT,
  pricePackage: PRICE_PACKAGE_OBJECT,
  employee: EMPLOYEE_OBJECT,
  team: TEAM_OBJECT,
  commission: COMMISSION_OBJECT,
  payout: PAYOUT_OBJECT,
} as const;

export type RoleObject = keyof typeof ROLE_OBJECTS;

export type Flag = keyof typeof SystemPermissionFlag;

export type RoleSpec = {
  /** Every object not listed in `objects` — Chat's included. */
  everything: Access;
  objects: Partial<Record<RoleObject, Access>>;
  /** Fields the role can neither read nor write. */
  hiddenFields: { object: RoleObject; field: string }[];
  /** Fields the role reads and cannot write: the app fills them. */
  readOnlyFields: { object: RoleObject; field: string }[];
  flags: Flag[];
};

/**
 * What an agent's day writes through the forms and the routes behind them.
 * Those routes run as the caller's role intersected with the app's, so the
 * Agent role has to be able to write every one of these.
 */
export const AGENT_ACTION_WRITES: RoleObject[] = ['person', 'opportunity', 'task', 'subscription', 'subscriptionAccess', 'payment'];

// The agent sells and serves customers:
//   · customers, subscriptions and payments — read and write, never to the
//     trash: one click in ⌘K sent a customer there without asking, and left
//     their live subscription and payments hanging from a deleted person
//     (#234). Removing one is the owner's, or the admin's
//   · a subscription's access (login and password, #292) — the same: the
//     agent reads it to hand it to the customer and fixes it, never trashes it
//   · the funnel's old cards, tasks, notes — read, write, delete to the trash
//   · the price list, and the employees (who registered a payment) — read only
//   · commissions, payouts, teams, dashboards — not visible: an agent sees
//     what they charge, not what the business earns
//   · the platform's commission rate and methods — hidden, for the same reason
//   · why a payment earned no commission — read only: the app fills it (#226)
//   · Chat's objects — read and write, never deleted: the mirror does not
//     bring back what the CRM deletes (ESQUEMA.md §5)
export const AGENT: RoleSpec = {
  everything: WRITE,
  objects: {
    person: WRITE,
    opportunity: WRITE_AND_DELETE,
    task: WRITE_AND_DELETE,
    note: WRITE_AND_DELETE,
    subscription: WRITE,
    subscriptionAccess: WRITE,
    payment: WRITE,
    platform: READ,
    service: READ,
    servicePlan: READ,
    pricePackage: READ,
    employee: READ,
    commission: NONE,
    payout: NONE,
    team: NONE,
    dashboard: NONE,
  },
  hiddenFields: [
    { object: 'platform', field: PLATFORM_COMMISSION_RATE_FIELD },
    // Which methods earn a commission is the owner's business, not the agent's.
    { object: 'platform', field: PLATFORM_COMMISSION_METHODS_FIELD },
    // What each payment left as commission and what the business keeps: the
    // totals are for the owner and the admin (2026-09-23).
    { object: 'payment', field: PAYMENT_COMMISSION_AMOUNT_FIELD },
    { object: 'payment', field: PAYMENT_BUSINESS_AMOUNT_FIELD },
    // And the same, added up per customer.
    { object: 'person', field: PERSON_REVENUE_TOTAL_FIELD },
    { object: 'person', field: PERSON_COMMISSION_TOTAL_FIELD },
    { object: 'person', field: PERSON_BUSINESS_TOTAL_FIELD },
  ],
  // Why a sale of theirs did not count, without being able to make it go away:
  // emptying it is the owner's way of saying "no commission for this one".
  readOnlyFields: [{ object: 'payment', field: PAYMENT_COMMISSION_ISSUE_FIELD }],
  // No EXPORT_CSV (#234): exporting the subscriptions took every customer's
  // access user and password with it, and the customer list is the business.
  // They live in «Access» since #292, and the rule stands: the list of
  // customers and their logins is the business.
  flags: ['AI', 'UPLOAD_FILE', 'DOWNLOAD_FILE', 'PROFILE_INFORMATION'],
};

// The owner runs the business: what the agent does, plus the catalog and its
// prices, employees and teams, commissions and payouts, dashboards, members
// and their roles. Not the workflows (#227, #234): paying the team is a form of
// the app now, and WORKFLOWS also let them edit and delete the automations —
// the customer notices taken out on purpose in production included. Deletes to
// the trash everything but commissions, payouts and Chat's mirror, which only
// an admin removes (a commission is cancelled with its VOID status). Never
// destroys.
//
// Not a security boundary: whoever manages members can invite someone as
// Admin, and ROLES can build a role for somebody else. The owner is trusted.
export const OWNER: RoleSpec = {
  everything: WRITE,
  objects: {
    person: WRITE_AND_DELETE,
    opportunity: WRITE_AND_DELETE,
    task: WRITE_AND_DELETE,
    note: WRITE_AND_DELETE,
    subscription: WRITE_AND_DELETE,
    subscriptionAccess: WRITE_AND_DELETE,
    payment: WRITE_AND_DELETE,
    platform: WRITE_AND_DELETE,
    service: WRITE_AND_DELETE,
    servicePlan: WRITE_AND_DELETE,
    pricePackage: WRITE_AND_DELETE,
    employee: WRITE_AND_DELETE,
    team: WRITE_AND_DELETE,
    dashboard: WRITE_AND_DELETE,
  },
  hiddenFields: [],
  readOnlyFields: [],
  flags: [
    'WORKSPACE_MEMBERS',
    'ROLES',
    'VIEWS',
    'IMPORT_CSV',
    'EXPORT_CSV',
    'AI',
    'UPLOAD_FILE',
    'DOWNLOAD_FILE',
    'PROFILE_INFORMATION',
  ],
};

// ── Into what `defineRole` takes ────────────────────────────────────────────

export const roleSwitches = (spec: RoleSpec) => ({
  canReadAllObjectRecords: spec.everything.read,
  canUpdateAllObjectRecords: spec.everything.update,
  canSoftDeleteAllObjectRecords: spec.everything.softDelete,
  canDestroyAllObjectRecords: spec.everything.destroy,
});

export const objectPermissions = (spec: RoleSpec) =>
  (Object.entries(spec.objects) as [RoleObject, Access][]).map(([object, access]) => ({
    objectUniversalIdentifier: ROLE_OBJECTS[object],
    canReadObjectRecords: access.read,
    canUpdateObjectRecords: access.update,
    canSoftDeleteObjectRecords: access.softDelete,
    canDestroyObjectRecords: access.destroy,
  }));

export const fieldPermissions = (spec: RoleSpec) => [
  ...spec.hiddenFields.map(({ object, field }) => ({
    objectUniversalIdentifier: ROLE_OBJECTS[object],
    fieldUniversalIdentifier: field,
    canReadFieldValue: false,
    canUpdateFieldValue: false,
  })),
  ...spec.readOnlyFields.map(({ object, field }) => ({
    objectUniversalIdentifier: ROLE_OBJECTS[object],
    fieldUniversalIdentifier: field,
    canReadFieldValue: true,
    canUpdateFieldValue: false,
  })),
];

export const permissionFlags = (spec: RoleSpec): string[] => spec.flags.map((flag) => SystemPermissionFlag[flag]);
