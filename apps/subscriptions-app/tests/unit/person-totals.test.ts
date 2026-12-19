import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { eventMovesTotals, recomputePersonTotals, totalsChanges, totalsOf } from 'src/logic-functions/handlers/person-totals';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { usd } from './fixtures';

// Los totales del cliente (lo que pagó, lo que dejó de comisión y lo que se quedó
// el negocio): la suma de sus pagos confirmados. Solo para dueño y admin.

const money = (amount: number) => ({ amountMicros: String(amount * 1_000_000), currencyCode: 'USD' });

describe('totalsOf', () => {
  test('adds up the three amounts of the confirmed payments', () => {
    const totals = totalsOf(
      [
        { amount: usd(20), commissionAmount: usd(2), businessAmount: usd(18) },
        { amount: usd(30), commissionAmount: usd(0), businessAmount: usd(30) },
      ],
      'USD',
    );

    assert.deepEqual(totals, { revenueTotal: usd(50), commissionTotal: usd(2), businessTotal: usd(48) });
  });

  test('a payment whose net is not computed yet adds its amount and nothing else', () => {
    assert.deepEqual(totalsOf([{ amount: usd(20), commissionAmount: null, businessAmount: null }], 'USD'), {
      revenueTotal: usd(20),
      commissionTotal: usd(0),
      businessTotal: usd(0),
    });
  });

  // #230: a field holds one amount, and 14 EUR added to dollars was neither.
  test('never adds two currencies: the business’s, when the customer paid in it', () => {
    const eur = (amount: number) => ({ amountMicros: amount * 1_000_000, currencyCode: 'EUR' });

    assert.deepEqual(
      totalsOf(
        [
          { amount: eur(14), commissionAmount: eur(0), businessAmount: eur(14) },
          { amount: usd(20), commissionAmount: usd(2), businessAmount: usd(18) },
        ],
        'USD',
      ),
      { revenueTotal: usd(20), commissionTotal: usd(2), businessTotal: usd(18) },
    );
    assert.deepEqual(totalsOf([{ amount: eur(14), commissionAmount: eur(0), businessAmount: eur(14) }], 'USD').revenueTotal, eur(14), 'else their own');
  });

  test('no payment, no totals: empty, not $0', () => {
    assert.deepEqual(totalsOf([], 'USD'), { revenueTotal: null, commissionTotal: null, businessTotal: null });
  });
});

describe('totalsChanges', () => {
  test('only what changed', () => {
    const current = { revenueTotal: usd(20), commissionTotal: usd(2), businessTotal: usd(18) };

    assert.deepEqual(totalsChanges(current, current), {});
    assert.deepEqual(totalsChanges(current, { ...current, businessTotal: usd(20) }), { businessTotal: usd(20) });
  });

  // Twenty ignores a plain null on a currency field and keeps the old amount:
  // a customer whose only payment was refunded would keep their totals.
  test('totals that go back to empty are written emptied, not as null', () => {
    const current = { revenueTotal: usd(20), commissionTotal: usd(2), businessTotal: usd(18) };
    const emptied = { amountMicros: null, currencyCode: 'USD' };

    assert.deepEqual(totalsChanges(current, { revenueTotal: null, commissionTotal: null, businessTotal: null }), {
      revenueTotal: emptied,
      commissionTotal: emptied,
      businessTotal: emptied,
    });
  });

  test('an emptied total read back is empty: nothing to write again', () => {
    const empty = { revenueTotal: null, commissionTotal: null, businessTotal: null };

    assert.deepEqual(totalsChanges(empty, empty), {});
  });
});

describe('eventMovesTotals', () => {
  test('an update moves them only through the money, the status or the subscription', () => {
    assert.equal(eventMovesTotals('payment.updated', ['amount']), true);
    assert.equal(eventMovesTotals('payment.updated', ['status', 'updatedAt']), true);
    assert.equal(eventMovesTotals('payment.updated', ['businessAmount']), true);
    assert.equal(eventMovesTotals('payment.updated', ['subscriptionId']), true);
    assert.equal(eventMovesTotals('payment.updated', ['notes', 'name']), false);
    assert.equal(eventMovesTotals('payment.updated', ['method']), false);
  });

  // Twenty puts `updatedFields: ['deletedAt']` on a deletion and a restore too:
  // judged like an update, a deleted payment would stay in the totals.
  test('a birth, a deletion, a restore and a destruction always move them', () => {
    assert.equal(eventMovesTotals('payment.created', undefined), true);
    assert.equal(eventMovesTotals('payment.deleted', ['deletedAt']), true);
    assert.equal(eventMovesTotals('payment.restored', ['deletedAt']), true);
    assert.equal(eventMovesTotals('payment.destroyed', undefined), true);
  });
});

describe('recomputePersonTotals', () => {
  test('reads their subscriptions and confirmed payments, and writes the difference', async () => {
    const client = new FakeCoreApiClient({
      people: connection([{ id: 'person-1', revenueTotal: null, commissionTotal: null, businessTotal: null }]),
      subscriptions: connection([{ id: 'sub-1' }, { id: 'sub-2' }]),
      payments: connection([
        { id: 'pay-1', amount: money(20), commissionAmount: money(2), businessAmount: money(18) },
        { id: 'pay-2', amount: money(30), commissionAmount: money(3), businessAmount: money(27) },
      ]),
    });

    const result = await recomputePersonTotals(client.asClient(), 'person-1');

    assert.deepEqual(result.changed.sort(), ['businessTotal', 'commissionTotal', 'revenueTotal']);
    assert.deepEqual(client.mutationsNamed('updatePerson')[0].args.data, {
      revenueTotal: usd(50),
      commissionTotal: usd(5),
      businessTotal: usd(45),
    });

    const paymentsQuery = client.queries.find((query) => query.name === 'payments');

    assert.deepEqual(paymentsQuery?.args.filter, { and: [{ subscriptionId: { in: ['sub-1', 'sub-2'] } }, { status: { eq: 'CONFIRMED' } }] });
  });

  test('a customer whose last confirmed payment is gone gets their totals emptied', async () => {
    const client = new FakeCoreApiClient({
      people: connection([{ id: 'person-1', revenueTotal: money(20), commissionTotal: money(2), businessTotal: money(18) }]),
      subscriptions: connection([{ id: 'sub-1' }]),
      payments: connection([]),
    });

    const result = await recomputePersonTotals(client.asClient(), 'person-1');
    const emptied = { amountMicros: null, currencyCode: 'USD' };

    assert.deepEqual(result.changed.sort(), ['businessTotal', 'commissionTotal', 'revenueTotal']);
    assert.deepEqual(client.mutationsNamed('updatePerson')[0].args.data, {
      revenueTotal: emptied,
      commissionTotal: emptied,
      businessTotal: emptied,
    });
  });

  test('an emptied total comes back as an amount of null, and counts as empty', async () => {
    const emptied = { amountMicros: null, currencyCode: 'USD' };
    const client = new FakeCoreApiClient({
      people: connection([{ id: 'person-1', revenueTotal: emptied, commissionTotal: emptied, businessTotal: emptied }]),
      subscriptions: connection([{ id: 'sub-1' }]),
      payments: connection([]),
    });

    const result = await recomputePersonTotals(client.asClient(), 'person-1');

    assert.deepEqual(result.changed, []);
    assert.equal(client.mutations.length, 0);
  });

  test('a lead with no subscription keeps its totals empty and nothing is written', async () => {
    const client = new FakeCoreApiClient({
      people: connection([{ id: 'person-1', revenueTotal: null, commissionTotal: null, businessTotal: null }]),
    });

    const result = await recomputePersonTotals(client.asClient(), 'person-1');

    assert.deepEqual(result.changed, []);
    assert.equal(client.mutations.length, 0);
    assert.equal(client.queries.some((query) => query.name === 'payments'), false);
  });
});
