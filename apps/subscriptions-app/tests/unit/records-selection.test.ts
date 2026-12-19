import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  findEmployeesOfMember,
  findOpenSubscription,
  listActivePlatforms,
  loadPayment,
  loadPlatform,
  loadPlatformCommissionRule,
  loadSubscription,
} from 'src/logic-functions/handlers/records';
import { syncPaymentName, syncSubscriptionName } from 'src/logic-functions/handlers/sync-names';
import { AGENT } from 'src/constants/role-matrix';

import { FakeCoreApiClient } from './fake-core-api-client';
import { payment, paymentNodes } from './fixtures';

// The Agent role hides `platform.commissionRate` and `platform.commissionMethods`,
// and Twenty rejects a whole query that selects a field the caller may not read.
// Every loader behind an agent's action has to leave them out; only
// `loadPlatformCommissionRule` asks for them.

const selects = (selection: unknown, field: string): boolean =>
  typeof selection === 'object' &&
  selection !== null &&
  Object.entries(selection).some(([key, value]) => key === field || (key !== '__args' && selects(value, field)));

// The fields the Agent role cannot read, by name. The count is checked against
// the role matrix: hiding one more field there without naming it here fails.
const HIDDEN = ['commissionRate', 'commissionMethods', 'commissionAmount', 'businessAmount', 'revenueTotal', 'commissionTotal', 'businessTotal'];

describe('the fields hidden from the agent', () => {
  test('are the ones the role matrix hides', () => {
    assert.equal(AGENT.hiddenFields.length, HIDDEN.length);
  });

  test("no loader behind an agent's action selects it", async () => {
    const client = new FakeCoreApiClient(paymentNodes(payment()));

    await loadPayment(client.asClient(), 'pay-1');
    await loadSubscription(client.asClient(), 'sub-1');
    await findOpenSubscription(client.asClient(), { personId: 'person-1', serviceId: 'svc-1' });
    await loadPlatform(client.asClient(), 'plat-1');
    // The chat gives a lead its platform on events an agent sets off (funnel.ts).
    await listActivePlatforms(client.asClient());
    await syncSubscriptionName(client.asClient(), 'sub-1');
    await syncPaymentName(client.asClient(), 'pay-1');

    const offenders = client.selections.filter((entry) => HIDDEN.some((field) => selects(entry.selection, field)));

    assert.ok(client.selections.length >= 6, 'the loaders did run');
    assert.deepEqual(offenders.map((entry) => entry.name), []);
  });

  test('has a query of its own, and the check above does catch it', async () => {
    const client = new FakeCoreApiClient();

    assert.deepEqual(await loadPlatformCommissionRule(client.asClient(), 'plat-1'), { rate: null, methods: null });
    assert.equal(selects(client.selections[0].selection, 'commissionRate'), true);
    assert.equal(selects(client.selections[0].selection, 'commissionMethods'), true);
  });
});

// Nor an object the Agent role cannot read: Twenty refuses a query that reaches
// one, whole, as it refuses a hidden field. A payment an agent registered has
// an employee with a team, and the Agent role does not read teams (S3b).
const UNREADABLE = Object.entries(AGENT.objects)
  .filter(([, access]) => access && !access.read)
  .map(([object]) => object);

const reaches = (selection: unknown, objects: string[]): boolean =>
  typeof selection === 'object' &&
  selection !== null &&
  Object.entries(selection).some(
    ([key, value]) => key !== '__args' && (objects.some((object) => key === object || key === `${object}s`) || reaches(value, objects)),
  );

describe('the objects the agent cannot read', () => {
  test('are teams, commissions, payouts and dashboards', () => {
    assert.deepEqual(UNREADABLE.sort(), ['commission', 'dashboard', 'payout', 'team']);
  });

  test("no loader behind an agent's action reaches one, even for a payment with an employee in a team", async () => {
    const withEmployee = payment({ employeeId: 'emp-1', employee: { id: 'emp-1', name: 'Luis', teamId: 'team-1', isActive: true, workspaceMemberId: 'member-1', team: null } });
    const client = new FakeCoreApiClient(paymentNodes(withEmployee));

    await loadPayment(client.asClient(), 'pay-1');
    await loadSubscription(client.asClient(), 'sub-1');
    await findEmployeesOfMember(client.asClient(), 'member-1');
    await syncPaymentName(client.asClient(), 'pay-1');

    const offenders = client.selections.filter((entry) => UNREADABLE.some((object) => entry.name === object || entry.name === `${object}s`) || reaches(entry.selection, UNREADABLE));

    assert.ok(client.selections.length >= 4, 'the loaders did run');
    assert.deepEqual(offenders.map((entry) => entry.name), []);
  });
});
