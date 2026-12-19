import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { accrueCommission } from 'src/logic-functions/handlers/accrue-commission';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { NOW, payment as unapplied, paymentNodes, subscription, usd } from './fixtures';

/** "Payment received" applies the payment before this step runs: here they come applied, unless a test says otherwise. */
const payment = (patch: Parameters<typeof unapplied>[0] = {}) => unapplied({ appliedAt: NOW, ...patch });

/** The payment's node as the app reads it, saying already why it has no commission. */
const saying = (issue: string, nodes: ReturnType<typeof paymentNodes>) => ({
  ...nodes,
  payments: connection(nodes.payments.edges.map((edge) => ({ ...edge.node, commissionIssue: issue }))),
});

/** Every write, as [mutation, data]. */
const writes = (client: FakeCoreApiClient) => client.mutations.map((entry) => [entry.name, entry.args.data]);

const employee = { id: 'emp-1', name: 'Luis', teamId: 'team-1', isActive: true, workspaceMemberId: 'member-1', team: { id: 'team-1', name: 'Ventas' } };

const options = { workspaceMemberId: null, defaultRate: 10, currencyCode: 'USD', now: NOW };

describe('accrueCommission', () => {
  test('10 % of the payment for the employee who registered it, found through the record creator', async () => {
    const client = new FakeCoreApiClient({
      ...paymentNodes(payment()),
      employees: connection([employee]),
    });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, true);
    assert.deepEqual(result.amount, usd(8.5));
    assert.equal(result.rate, 10);
    assert.equal(result.teamId, 'team-1');

    const [created] = client.mutationsNamed('createCommission');
    const data = created.args.data as Record<string, unknown>;

    assert.equal(data.paymentId, 'pay-1');
    assert.equal(data.employeeId, 'emp-1');
    assert.equal(data.teamId, 'team-1');
    assert.equal(data.status, 'PENDING');
    assert.equal(data.name, '10% · 8.50 USD · MV PLAY');

    // and the payment now says who sold
    assert.equal((client.mutationsNamed('updatePayment')[0].args.data as Record<string, unknown>).employeeId, 'emp-1');
  });

  test('a free trial earns no commission at all, and needs no employee to say so', async () => {
    const row = payment({ amount: { amountMicros: 0, currencyCode: 'USD' } });
    const client = new FakeCoreApiClient({ ...paymentNodes(row) });
    const result = await accrueCommission(client.asClient(), { paymentId: 'pay-1', workspaceMemberId: null, defaultRate: 10, currencyCode: 'USD', now: NOW });

    assert.equal(result.ok, true);
    assert.match(result.skipped ?? '', /free trial/);
    assert.equal(client.mutationsNamed('createCommission').length, 0);
    assert.equal(client.queries.some((query) => query.name === 'employees'), false, 'nobody is looked up for a trial');
  });

  test("the platform's own rate wins over the default, read on its own query", async () => {
    const client = new FakeCoreApiClient({
      ...paymentNodes(payment({ subscription: subscription() })),
      employees: connection([employee]),
      platforms: connection([{ id: 'plat-1', commissionRate: 15 }]),
    });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.deepEqual(result.amount, usd(12.75));
    assert.equal(result.rate, 15);
    assert.deepEqual(client.queries.find((query) => query.name === 'platforms')?.args.filter, { id: { eq: 'plat-1' } });
  });

  test('one commission per payment: the second call returns the first', async () => {
    const client = new FakeCoreApiClient({
      ...paymentNodes(payment()),
      commissions: connection([{ id: 'com-1', name: 'x', status: 'PENDING', employeeId: 'emp-1', teamId: 'team-1', amount: { amountMicros: '8500000', currencyCode: 'USD' } }]),
    });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.alreadyRegistered, true);
    assert.equal(result.commissionId, 'com-1');
    assert.equal(client.mutations.length, 0);
  });

  test('fails when nobody can be held as the seller, and the payment says so', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ createdByMemberId: null })) });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, false);
    assert.match(result.error ?? '', /Registered by/);
    assert.equal(result.issue, 'NO_EMPLOYEE');
    // #226: the only trace used to be a red step inside a green run.
    assert.deepEqual(writes(client), [['updatePayment', { commissionIssue: 'NO_EMPLOYEE' }]]);
  });

  test('a payment that says it already is not written again', async () => {
    const client = new FakeCoreApiClient(saying('NO_EMPLOYEE', paymentNodes(payment({ createdByMemberId: null }))));

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, false);
    assert.deepEqual(writes(client), [], 'a write that brings nothing new would only bring its own event back');
  });

  test('a sale that turns out to earn nothing stops saying it has an issue', async () => {
    const client = new FakeCoreApiClient(saying('NO_EMPLOYEE', paymentNodes(payment({ method: 'ZELLE' }))));

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.match(result.skipped ?? '', /ZELLE earns no commission/);
    assert.deepEqual(writes(client), [['updatePayment', { commissionIssue: null }]]);
  });

  test('a commission registered leaves the issue to its own event (payment-net.ts)', async () => {
    const client = new FakeCoreApiClient({ ...saying('NO_EMPLOYEE', paymentNodes(payment())), employees: connection([employee]) });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, true);
    assert.equal(result.issue, undefined);
    assert.equal(client.mutationsNamed('updatePayment').some((entry) => 'commissionIssue' in (entry.args.data as object)), false);
  });

  test('a seller without an Employee record leaves the owner a task to create one, once', async () => {
    const members = (selection: Record<string, unknown>) => {
      const filter = (selection.__args as { filter?: Record<string, unknown> } | undefined)?.filter ?? {};

      if ('id' in filter) return connection([{ id: 'member-1', userEmail: 'luis@example.com', name: { firstName: 'Luis', lastName: 'Pérez' } }]);
      if ('userEmail' in filter) return connection([{ id: 'owner-1', userEmail: 'owner@example.com', name: { firstName: 'Olga', lastName: null } }]);

      return connection([]);
    };
    const client = new FakeCoreApiClient({ ...paymentNodes(payment()), workspaceMembers: members });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1', ownerEmail: 'owner@example.com' });

    assert.equal(result.ok, false);
    assert.match(result.error ?? '', /Registered by/);
    assert.equal(result.issue, 'NO_EMPLOYEE');
    assert.match(result.warning ?? '', /create an Employee for Luis Pérez/);
    assert.equal(client.mutationsNamed('createCommission').length, 0);

    const task = client.mutationsNamed('createTask')[0].args.data as Record<string, unknown>;

    assert.equal(task.title, 'Crear empleado para Luis Pérez');
    assert.equal(task.assigneeId, 'owner-1');
    assert.equal(task.dueAt, NOW, 'dated, so it shows in the owner’s Home that day (#229)');
  });

  // Each platform is a company with its own pool: a member who sells for two is
  // in a team of each, and the sale goes to the team of the subscription's platform.
  test('a member in two teams earns for the team of the subscription’s platform', async () => {
    const enlinea = { ...employee, id: 'emp-enl', teamId: 'team-enl', team: { id: 'team-enl', name: 'ENLINEA', platformId: 'plat-enlinea' } };
    const streambox = { ...employee, id: 'emp-mvp', teamId: 'team-mvp', team: { id: 'team-mvp', name: 'MV PLAY', platformId: 'plat-1' } };
    const client = new FakeCoreApiClient({ ...paymentNodes(payment()), employees: connection([enlinea, streambox]) });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, true);
    assert.equal(result.teamId, 'team-mvp', 'the subscription is on plat-1, MV PLAY');
    assert.equal(result.teamName, 'MV PLAY');
    assert.equal((client.mutationsNamed('createCommission')[0].args.data as Record<string, unknown>).employeeId, 'emp-mvp');
    assert.equal((client.mutationsNamed('updatePayment')[0].args.data as Record<string, unknown>).employeeId, 'emp-mvp');
  });

  test('two teams and none of this platform: it asks for "Registered by" instead of guessing, and bothers nobody', async () => {
    const a = { ...employee, id: 'emp-a', teamId: 'team-a', team: { id: 'team-a', name: 'A', platformId: 'plat-a' } };
    const b = { ...employee, id: 'emp-b', teamId: 'team-b', team: { id: 'team-b', name: 'B', platformId: 'plat-b' } };
    const client = new FakeCoreApiClient({ ...paymentNodes(payment()), employees: connection([a, b]) });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, false);
    assert.match(result.error ?? '', /several teams/);
    assert.deepEqual(writes(client), [['updatePayment', { commissionIssue: 'SEVERAL_TEAMS' }]], 'no commission and no task for the owner: only the payment says why');
  });

  test('the payment’s own employee counts first, and its team is read apart', async () => {
    const registered = payment({ employeeId: 'emp-9', employee: { id: 'emp-9', name: 'Ana', teamId: 'team-9', isActive: true, workspaceMemberId: 'member-9', team: null } });
    const client = new FakeCoreApiClient({ ...paymentNodes(registered), teams: connection([{ id: 'team-9', name: 'Norte', platformId: null }]) });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.employeeId, 'emp-9');
    assert.equal(result.teamName, 'Norte');
    assert.equal(client.queries.some((query) => query.name === 'employees'), false, 'nobody else is looked up');
  });

  test('warns when the employee has no team', async () => {
    const loner = { ...employee, teamId: null, team: null };
    const client = new FakeCoreApiClient({ ...paymentNodes(payment()), employees: connection([loner]) });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, true);
    assert.match(result.warning ?? '', /no team/);
  });

  test('the commission keeps the method it was earned with', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ method: 'PAYPAL' })), employees: connection([employee]) });

    await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal((client.mutationsNamed('createCommission')[0].args.data as Record<string, unknown>).paymentMethod, 'PAYPAL');
  });

  // Solo tarjeta y PayPal comisionan (el cliente, 2026-09-23): lo demás se lo
  // queda el negocio. No es un error: el paso del workflow sigue en verde.
  test('a method that earns no commission is skipped, before anyone is looked up', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ method: 'ZELLE' })), employees: connection([employee]) });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, true);
    assert.match(result.skipped ?? '', /ZELLE earns no commission \(only CARD, PAYPAL\)/);
    assert.equal(client.mutationsNamed('createCommission').length, 0);
    assert.equal(client.queries.some((query) => query.name === 'employees'), false, 'no "Create employee" task for a sale that earns nothing');
  });

  test('a payment nobody gave a method yet waits: the change of method decides later', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ method: null })), employees: connection([employee]) });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, true);
    assert.match(result.skipped ?? '', /no method yet/);
    assert.equal(client.mutationsNamed('createCommission').length, 0);
  });

  test("the platform's own list wins over the default, both ways", async () => {
    const onlyZelle = { platforms: connection([{ id: 'plat-1', commissionRate: null, commissionMethods: ['ZELLE'] }]) };
    const zelle = new FakeCoreApiClient({ ...paymentNodes(payment({ method: 'ZELLE' })), employees: connection([employee]), ...onlyZelle });
    const card = new FakeCoreApiClient({ ...paymentNodes(payment({ method: 'CARD' })), employees: connection([employee]), ...onlyZelle });

    const earned = await accrueCommission(zelle.asClient(), { ...options, paymentId: 'pay-1' });
    const skipped = await accrueCommission(card.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(earned.commissionId, 'createCommission-id');
    assert.match(skipped.skipped ?? '', /CARD earns no commission \(only ZELLE\)/);
  });

  test('the default comes from COMMISSION_METHODS when the platform says nothing', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ method: 'CASH' })), employees: connection([employee]) });

    const result = await accrueCommission(client.asClient(), { ...options, defaultMethods: ['CASH'], paymentId: 'pay-1' });

    assert.equal(result.ok, true);
    assert.equal(result.commissionId, 'createCommission-id');
  });

  test('a platform with rate 0 pays no commission, not a $0 one', async () => {
    const client = new FakeCoreApiClient({
      ...paymentNodes(payment()),
      employees: connection([employee]),
      platforms: connection([{ id: 'plat-1', commissionRate: 0, commissionMethods: null }]),
    });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.match(result.skipped ?? '', /rate of this platform is 0/);
    assert.equal(client.mutationsNamed('createCommission').length, 0);
  });

  test('a refunded payment earns nothing', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ status: 'REFUNDED' })) });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, true);
    assert.match(result.skipped ?? '', /REFUNDED/);
  });

  // #224: the step comes after "Apply payment" with no filter in between, and
  // a payment on a cancelled subscription or of a blocked customer — which
  // the apply refuses — used to earn its commission all the same.
  test('a payment the apply refused or skipped earns nothing, and nobody is looked up for it', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ appliedAt: null })), employees: connection([employee]) });

    const result = await accrueCommission(client.asClient(), { ...options, paymentId: 'pay-1' });

    assert.equal(result.ok, true);
    assert.match(result.skipped ?? '', /not applied/);
    assert.equal(result.issue, null, 'it owes nobody a commission');
    assert.equal(client.mutationsNamed('createCommission').length, 0);
    assert.equal(client.queries.some((query) => query.name === 'employees'), false);
  });
});
