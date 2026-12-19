import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { backfillCommissionMethods, backfillMoney } from 'src/logic-functions/handlers/backfill';

import { FakeCoreApiClient, connection } from './fake-core-api-client';

// Mantenimiento: las comisiones anteriores a `paymentMethod` reciben el método de
// su pago. Solo ese campo: la regla es desde ahora y aquí no se anula nada.
describe('backfillCommissionMethods', () => {
  test('copies the method of each payment, and counts the payments that have none', async () => {
    const client = new FakeCoreApiClient({
      commissions: {
        ...connection([
          { id: 'com-1', paymentId: 'pay-1' },
          { id: 'com-2', paymentId: 'pay-2' },
          { id: 'com-3', paymentId: 'pay-3' },
        ]),
        totalCount: 3,
      },
      payments: connection([
        { id: 'pay-1', method: 'CASH' },
        { id: 'pay-2', method: 'card' },
        { id: 'pay-3', method: null },
      ]),
    });

    const result = await backfillCommissionMethods(client.asClient());

    assert.deepEqual(result, { ok: true, updated: 2, withoutMethod: 1, remaining: 0 });
    assert.deepEqual(
      client.mutationsNamed('updateCommission').map((entry) => entry.args),
      [
        { id: 'com-1', data: { paymentMethod: 'CASH' } },
        { id: 'com-2', data: { paymentMethod: 'CARD' } },
      ],
    );
  });

  test('never touches a status', async () => {
    const client = new FakeCoreApiClient({
      commissions: connection([{ id: 'com-1', paymentId: 'pay-1' }]),
      payments: connection([{ id: 'pay-1', method: 'ZELLE' }]),
    });

    await backfillCommissionMethods(client.asClient());

    for (const entry of client.mutations) {
      assert.equal('status' in (entry.args.data as Record<string, unknown>), false);
    }
  });

  test('asks only for the commissions still without a method and with a payment', async () => {
    const client = new FakeCoreApiClient();

    const result = await backfillCommissionMethods(client.asClient());

    assert.deepEqual(result, { ok: true, updated: 0, withoutMethod: 0, remaining: 0 });
    assert.deepEqual(client.queries[0].args.filter, { and: [{ paymentMethod: { is: 'NULL' } }, { paymentId: { is: 'NOT_NULL' } }] });
  });
});

describe('backfillMoney', () => {
  test('recomputes every payment and gives the commissions the platform of their payment', async () => {
    const client = new FakeCoreApiClient({
      payments: (selection: Record<string, unknown>) => {
        const args = (selection.__args ?? {}) as { filter?: { id?: { eq?: string } } };

        // The page of ids, and then one payment at a time for the recompute.
        if (!args.filter) return connection([{ id: 'pay-1' }]);

        return connection([
          { id: 'pay-1', status: 'CONFIRMED', amount: { amountMicros: '20000000', currencyCode: 'USD' }, commissionAmount: null, businessAmount: null, platformId: null, subscriptionId: 'sub-1' },
        ]);
      },
      subscriptions: connection([{ platformId: 'plat-1' }]),
      commissions: (selection: Record<string, unknown>) => {
        const filter = JSON.stringify((selection.__args as { filter?: unknown } | undefined)?.filter ?? {});

        return filter.includes('platformId')
          ? connection([{ id: 'com-1', payment: { platformId: 'plat-1' } }])
          : connection([{ status: 'PENDING', teamId: 'team-1', amount: { amountMicros: '2000000', currencyCode: 'USD' } }]);
      },
    });

    const result = await backfillMoney(client.asClient());

    assert.deepEqual(result, { ok: true, payments: 1, commissions: 1, customers: 0, seen: 1 });
    assert.deepEqual(client.mutationsNamed('updatePayment')[0].args.data, {
      commissionAmount: { amountMicros: 2000000, currencyCode: 'USD' },
      businessAmount: { amountMicros: 18000000, currencyCode: 'USD' },
      platformId: 'plat-1',
    });
    assert.deepEqual(client.mutationsNamed('updateCommission')[0].args, { id: 'com-1', data: { platformId: 'plat-1' } });
  });

  // payment.person (2026-09-26): the same press gives the older payments their
  // customer, which is what the "Payments" tables of a customer list.
  test('an older payment also gets the customer of its subscription', async () => {
    const client = new FakeCoreApiClient({
      payments: (selection: Record<string, unknown>) => {
        const args = (selection.__args ?? {}) as { filter?: { id?: { eq?: string } } };

        if (!args.filter) return connection([{ id: 'pay-1' }]);

        return connection([
          {
            id: 'pay-1',
            status: 'CONFIRMED',
            amount: { amountMicros: '20000000', currencyCode: 'USD' },
            commissionAmount: { amountMicros: '0', currencyCode: 'USD' },
            businessAmount: { amountMicros: '20000000', currencyCode: 'USD' },
            platformId: 'plat-1',
            personId: null,
            subscriptionId: 'sub-1',
          },
        ]);
      },
      subscriptions: connection([{ platformId: 'plat-1', personId: 'person-1' }]),
    });

    const result = await backfillMoney(client.asClient());

    assert.equal(result.payments, 1);
    assert.deepEqual(client.mutationsNamed('updatePayment')[0].args, { id: 'pay-1', data: { personId: 'person-1' } });
  });
});
