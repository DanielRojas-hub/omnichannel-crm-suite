import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { reevaluateCommission } from 'src/logic-functions/handlers/reevaluate-commission';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { NOW, payment, paymentNodes } from './fixtures';

// Cuando cambia el método de un pago ya aplicado, se decide otra vez su comisión.
// Solo desde ahora: lo pagado no se toca nunca y lo anulado se restaura a mano.

const employee = { id: 'emp-1', name: 'Luis', teamId: 'team-1', isActive: true, workspaceMemberId: 'member-1', team: { id: 'team-1', name: 'Ventas' } };
const options = { paymentId: 'pay-1', defaultRate: 10, currencyCode: 'USD', now: NOW };
const applied = { appliedAt: NOW };

const commission = (patch: Record<string, unknown> = {}) =>
  connection([
    {
      id: 'com-1',
      name: '10% · $8.50 · MV PLAY',
      status: 'PENDING',
      paymentMethod: 'CARD',
      employeeId: 'emp-1',
      teamId: 'team-1',
      amount: { amountMicros: '8500000', currencyCode: 'USD' },
      ...patch,
    },
  ]);

const dataOf = (client: FakeCoreApiClient, name: string) => client.mutationsNamed(name).map((entry) => entry.args.data as Record<string, unknown>);

describe('reevaluateCommission', () => {
  test('a payment the workflow has not applied yet is left to the workflow', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ method: 'CARD' })), employees: connection([employee]) });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'none');
    assert.match(result.reason, /not applied yet/);
    assert.equal(client.mutations.length, 0);
  });

  test('the method arrives after the workflow ran (a row filled cell by cell): the commission is born now', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ ...applied, method: 'CARD' })), employees: connection([employee]) });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'accrued');
    assert.equal(dataOf(client, 'createCommission')[0].paymentMethod, 'CARD');
    assert.equal(dataOf(client, 'createCommission')[0].employeeId, 'emp-1', 'the seller is the payment creator, not whoever fixed the method');
  });

  test('a method that earns nothing, and no commission: nothing happens', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ ...applied, method: 'CASH' })), employees: connection([employee]) });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'none');
    assert.match(result.reason, /CASH earns no commission/);
    assert.equal(client.mutations.length, 0);
  });

  test('a pending commission whose payment moves to a method that earns nothing is voided', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ ...applied, method: 'ZELLE' })), commissions: commission() });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'voided');
    assert.deepEqual(dataOf(client, 'updateCommission'), [{ status: 'VOID', paymentMethod: 'ZELLE' }]);
  });

  test('from card to PayPal it still earns: only the copied method follows', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ ...applied, method: 'PAYPAL' })), commissions: commission() });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'followed');
    assert.deepEqual(dataOf(client, 'updateCommission'), [{ paymentMethod: 'PAYPAL' }]);
  });

  test('a paid commission is never touched, whatever the method', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ ...applied, method: 'CASH' })), commissions: commission({ status: 'PAID' }) });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'none');
    assert.match(result.reason, /PAID/);
    assert.equal(client.mutations.length, 0);
  });

  test('a cleared method leaves the commission as it was', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ ...applied, method: null })), commissions: commission() });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'none');
    assert.match(result.reason, /cleared/);
    assert.equal(client.mutations.length, 0);
  });

  test("the platform's own list is the one that decides", async () => {
    const client = new FakeCoreApiClient({
      ...paymentNodes(payment({ ...applied, method: 'CARD' })),
      commissions: commission({ paymentMethod: 'ZELLE' }),
      platforms: connection([{ id: 'plat-1', commissionRate: null, commissionMethods: ['ZELLE'] }]),
    });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'voided');
    assert.match(result.reason, /only ZELLE/);
  });

  test('a free trial stays out', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ ...applied, method: 'CARD', amount: { amountMicros: 0, currencyCode: 'USD' } })) });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'none');
    assert.equal(client.mutations.length, 0);
  });

  // #226: "Registered by" set on a sale that got no commission registers it
  // again, in that employee's name — never in the name of whoever edits it.
  test('a seller set on a sale without commission earns it', async () => {
    const ana = { id: 'emp-9', name: 'Ana', teamId: 'team-9', isActive: true, workspaceMemberId: 'member-9', team: null };
    const row = payment({ ...applied, method: 'CARD', employeeId: 'emp-9', employee: ana, createdByMemberId: 'owner-1' });
    const client = new FakeCoreApiClient({ ...paymentNodes(row), teams: connection([{ id: 'team-9', name: 'Norte', platformId: null }]) });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'accrued');
    assert.equal(dataOf(client, 'createCommission')[0].employeeId, 'emp-9');
    assert.equal(dataOf(client, 'createCommission')[0].teamId, 'team-9');
    assert.equal(client.queries.some((query) => query.name === 'employees'), false, 'nobody else is looked up: not whoever created the payment, not whoever edited it');
  });

  test('a new seller on a registered commission moves nothing', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ ...applied, method: 'CARD', employeeId: 'emp-2' })), commissions: commission() });

    const result = await reevaluateCommission(client.asClient(), options);

    assert.equal(result.action, 'none');
    assert.match(result.reason, /keeps its seller/);
    assert.equal(client.mutations.length, 0);
  });
});
