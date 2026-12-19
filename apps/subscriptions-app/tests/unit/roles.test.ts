import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { SystemPermissionFlag } from 'twenty-sdk/define';

import {
  AGENT,
  AGENT_ACTION_WRITES,
  OWNER,
  ROLE_OBJECTS,
  type RoleObject,
  type RoleSpec,
  fieldPermissions,
  objectPermissions,
  permissionFlags,
} from 'src/constants/role-matrix';
import {
  CHAT_CONVERSATION_OBJECT,
  PAYMENT_BUSINESS_AMOUNT_FIELD,
  PAYMENT_COMMISSION_AMOUNT_FIELD,
  PAYMENT_COMMISSION_ISSUE_FIELD,
  PERSON_BUSINESS_TOTAL_FIELD,
  PERSON_COMMISSION_TOTAL_FIELD,
  PERSON_REVENUE_TOTAL_FIELD,
  PLATFORM_COMMISSION_METHODS_FIELD,
  PLATFORM_COMMISSION_RATE_FIELD,
} from 'src/constants/universal-identifiers';
import defaultRole from 'src/default-role';
import agentRole from 'src/roles/agent.role';
import ownerRole from 'src/roles/owner.role';

// Who sees what (docs/layout-y-roles.md). These are the lines that must not
// move without a decision behind them.

const access = (spec: RoleSpec, object: RoleObject) => spec.objects[object] ?? spec.everything;

const ALL_OBJECTS = Object.keys(ROLE_OBJECTS) as RoleObject[];

describe('role matrix', () => {
  test('nobody destroys, the app included', () => {
    for (const spec of [AGENT, OWNER]) {
      for (const object of ALL_OBJECTS) assert.equal(access(spec, object).destroy, false, object);
      assert.equal(spec.everything.destroy, false);
    }

    assert.equal(defaultRole.config.canDestroyAllObjectRecords, false);
  });

  test('the agent sees what they charge, not what the business earns', () => {
    for (const object of ['commission', 'payout', 'team', 'dashboard'] as const) {
      assert.deepEqual(access(AGENT, object), { read: false, update: false, softDelete: false, destroy: false }, object);
    }

    // Ni la tasa ni qué métodos comisionan: el agente no ve la regla; ni lo que
    // cada pago dejó de comisión ni lo que se lleva el negocio (2026-09-23).
    assert.deepEqual(AGENT.hiddenFields, [
      { object: 'platform', field: PLATFORM_COMMISSION_RATE_FIELD },
      { object: 'platform', field: PLATFORM_COMMISSION_METHODS_FIELD },
      { object: 'payment', field: PAYMENT_COMMISSION_AMOUNT_FIELD },
      { object: 'payment', field: PAYMENT_BUSINESS_AMOUNT_FIELD },
      { object: 'person', field: PERSON_REVENUE_TOTAL_FIELD },
      { object: 'person', field: PERSON_COMMISSION_TOTAL_FIELD },
      { object: 'person', field: PERSON_BUSINESS_TOTAL_FIELD },
    ]);
    assert.deepEqual(OWNER.hiddenFields, [], 'the owner sees all the money');
  });

  // #226: an agent sees why a sale of theirs did not count; emptying it is the
  // owner's way of saying "no commission for this one".
  test('why a sale earned no commission: read by the agent, written by the app and the owner', () => {
    assert.deepEqual(AGENT.readOnlyFields, [{ object: 'payment', field: PAYMENT_COMMISSION_ISSUE_FIELD }]);
    assert.deepEqual(OWNER.readOnlyFields, []);
    assert.deepEqual(
      fieldPermissions(AGENT).filter((row) => row.fieldUniversalIdentifier === PAYMENT_COMMISSION_ISSUE_FIELD),
      [{ objectUniversalIdentifier: ROLE_OBJECTS.payment, fieldUniversalIdentifier: PAYMENT_COMMISSION_ISSUE_FIELD, canReadFieldValue: true, canUpdateFieldValue: false }],
    );
  });

  // #234: «Delete Person» in ⌘K sent a customer to the trash in one click, with
  // their live subscription and payments hanging from a deleted person.
  test("the agent deletes to the trash only notes, tasks and the old cards: never a customer, a subscription, a payment nor Chat's mirror", () => {
    const deletable = ALL_OBJECTS.filter((object) => access(AGENT, object).softDelete).sort();

    assert.deepEqual(deletable, ['note', 'opportunity', 'task']);
    assert.equal(AGENT.everything.softDelete, false);
  });

  // #292: the login and password live in their own record. The agent reads it
  // to hand it to the customer and fixes it, like the subscription; never
  // trashes it.
  test('the access of a subscription: the agent reads and writes it, the owner also trashes it', () => {
    assert.deepEqual(access(AGENT, 'subscriptionAccess'), { read: true, update: true, softDelete: false, destroy: false });
    assert.deepEqual(access(OWNER, 'subscriptionAccess'), { read: true, update: true, softDelete: true, destroy: false });
  });

  test("everything an agent's own actions write, the agent may write", () => {
    for (const object of AGENT_ACTION_WRITES) assert.equal(access(AGENT, object).update, true, object);
  });

  test('the price list and the employees are read-only for the agent', () => {
    for (const object of ['platform', 'service', 'servicePlan', 'pricePackage', 'employee'] as const) {
      assert.deepEqual(access(AGENT, object), { read: true, update: false, softDelete: false, destroy: false }, object);
    }
  });

  test('flags: the agent manages no settings, shared views or workflows, and exports nothing (#234); installing apps stays with Admin', () => {
    assert.deepEqual([...AGENT.flags].sort(), ['AI', 'DOWNLOAD_FILE', 'PROFILE_INFORMATION', 'UPLOAD_FILE']);
    assert.deepEqual([...OWNER.flags].sort(), [
      'AI',
      'DOWNLOAD_FILE',
      'EXPORT_CSV',
      'IMPORT_CSV',
      'PROFILE_INFORMATION',
      'ROLES',
      'UPLOAD_FILE',
      'VIEWS',
      'WORKSPACE_MEMBERS',
    ]);
  });

  test("the owner does not delete commissions, payouts or Chat's mirror", () => {
    assert.equal(OWNER.everything.softDelete, false);
    assert.equal(access(OWNER, 'commission').softDelete, false);
    assert.equal(access(OWNER, 'payout').softDelete, false);
  });

  test("no role names one of Chat's objects: they take the role-wide switches", () => {
    assert.equal((Object.values(ROLE_OBJECTS) as string[]).includes(CHAT_CONVERSATION_OBJECT), false);
  });
});

describe('role definitions', () => {
  test('are built from the matrix', () => {
    for (const [role, spec] of [
      [agentRole, AGENT],
      [ownerRole, OWNER],
    ] as const) {
      assert.deepEqual(role.config.objectPermissions, objectPermissions(spec));
      assert.deepEqual(role.config.fieldPermissions, fieldPermissions(spec));
      assert.deepEqual(role.config.permissionFlagUniversalIdentifiers, permissionFlags(spec));
      assert.equal(role.config.canBeAssignedToUsers, true);
      assert.equal(role.config.canBeAssignedToAgents, false);
      assert.equal(role.config.canBeAssignedToApiKeys, false);
    }
  });

  test('the function role cannot be given to anybody', () => {
    assert.equal(defaultRole.config.canBeAssignedToUsers, false);
    assert.equal(defaultRole.config.canBeAssignedToAgents, false);
    assert.equal(defaultRole.config.canBeAssignedToApiKeys, false);
  });

  // Since Twenty 2.42, writing a view the app did not create asks the VIEWS
  // flag of the app itself: without it, Arrange pages, Install and «Create the
  // views» fail with «You do not have permission to modify this view». Seen in
  // production on the day of the upgrade.
  test('the function role may install workflows and arrange views, and nothing else', () => {
    assert.deepEqual([...(defaultRole.config.permissionFlagUniversalIdentifiers ?? [])].sort(), [SystemPermissionFlag.VIEWS, SystemPermissionFlag.WORKFLOWS].sort());
  });
});
