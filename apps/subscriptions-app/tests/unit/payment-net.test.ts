import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { netChanges, netOf, recomputePaymentNet, recomputePaymentsOfSubscription } from 'src/logic-functions/handlers/payment-net';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { usd } from './fixtures';

// Lo que se lleva el negocio de cada pago: el monto menos su comisión. Se guarda
// en el pago porque un widget del dashboard suma un solo campo.

const confirmed = { status: 'CONFIRMED', amount: usd(20) };

describe('netOf', () => {
  test('a confirmed payment keeps its amount minus a pending or paid commission', () => {
    assert.deepEqual(netOf(confirmed, { status: 'PENDING', amount: usd(2) }), { commissionAmount: usd(2), businessAmount: usd(18) });
    assert.deepEqual(netOf(confirmed, { status: 'PAID', amount: usd(2) }), { commissionAmount: usd(2), businessAmount: usd(18) });
  });

  test('a void commission is a mistake: it counts as 0', () => {
    assert.deepEqual(netOf(confirmed, { status: 'VOID', amount: usd(2) }), { commissionAmount: usd(0), businessAmount: usd(20) });
  });

  test('a payment that earned no commission (cash, a trial) keeps it all', () => {
    assert.deepEqual(netOf(confirmed, null), { commissionAmount: usd(0), businessAmount: usd(20) });
  });

  test('a refunded or pending payment keeps nothing, and says nothing instead of a 0', () => {
    assert.equal(netOf({ status: 'REFUNDED', amount: usd(20) }, null).businessAmount, null);
    assert.equal(netOf({ status: 'PENDING', amount: usd(20) }, null).businessAmount, null);
  });

  test('without an amount there is nothing to say', () => {
    assert.deepEqual(netOf({ status: 'CONFIRMED', amount: null }, null), { commissionAmount: null, businessAmount: null });
  });
});

describe('netChanges', () => {
  const row = {
    id: 'pay-1',
    status: 'CONFIRMED',
    amount: usd(20),
    commissionAmount: usd(2),
    businessAmount: usd(18),
    platformId: 'plat-1',
    subscriptionId: 'sub-1',
  };

  test('nothing new, nothing written: the write would only bring its own event back', () => {
    assert.deepEqual(netChanges(row, { commissionAmount: usd(2), businessAmount: usd(18), platformId: 'plat-1' }), {});
  });

  test('only what changed', () => {
    assert.deepEqual(netChanges(row, { commissionAmount: usd(0), businessAmount: usd(20), platformId: 'plat-1' }), {
      commissionAmount: usd(0),
      businessAmount: usd(20),
    });
  });

  // Twenty ignores a plain null on a currency field and keeps the old amount: a
  // refunded payment would go on showing what the business kept.
  test('a net that goes back to empty is written emptied, not as null', () => {
    assert.deepEqual(netChanges(row, { ...netOf({ status: 'REFUNDED', amount: usd(20) }, { status: 'PENDING', amount: usd(2) }), platformId: 'plat-1' }), {
      businessAmount: { amountMicros: null, currencyCode: 'USD' },
    });
  });

  test('a platform unknown to the subscription does not erase the one the payment has', () => {
    assert.deepEqual(netChanges(row, { commissionAmount: usd(2), businessAmount: usd(18), platformId: null }), {});
  });
});

describe('recomputePaymentNet', () => {
  test('reads the payment, its commission and its subscription platform, and writes the difference', async () => {
    const client = new FakeCoreApiClient({
      payments: connection([
        { id: 'pay-1', status: 'CONFIRMED', amount: { amountMicros: '20000000', currencyCode: 'USD' }, commissionAmount: null, businessAmount: null, platformId: null, subscriptionId: 'sub-1' },
      ]),
      commissions: connection([{ status: 'PENDING', teamId: 'team-1', amount: { amountMicros: '2000000', currencyCode: 'USD' } }]),
      subscriptions: connection([{ platformId: 'plat-1' }]),
    });

    const result = await recomputePaymentNet(client.asClient(), 'pay-1');

    assert.deepEqual(result.changed.sort(), ['businessAmount', 'commissionAmount', 'platformId']);
    assert.deepEqual(client.mutationsNamed('updatePayment')[0].args.data, {
      commissionAmount: usd(2),
      businessAmount: usd(18),
      platformId: 'plat-1',
    });
  });

  test('a payment already up to date writes nothing', async () => {
    const client = new FakeCoreApiClient({
      payments: connection([
        {
          id: 'pay-1',
          status: 'CONFIRMED',
          amount: { amountMicros: '20000000', currencyCode: 'USD' },
          commissionAmount: { amountMicros: '0', currencyCode: 'USD' },
          businessAmount: { amountMicros: '20000000', currencyCode: 'USD' },
          platformId: 'plat-1',
          subscriptionId: 'sub-1',
        },
      ]),
      subscriptions: connection([{ platformId: 'plat-1' }]),
    });

    const result = await recomputePaymentNet(client.asClient(), 'pay-1');

    assert.deepEqual(result.changed, []);
    assert.equal(client.mutations.length, 0);
  });
});

// #226: what the payment's commission says about the sale. The accrual writes
// why there is none; a commission, whoever makes it, settles the question.
describe('recomputePaymentNet and the commission issue', () => {
  const settled = (patch: Record<string, unknown> = {}) => ({
    id: 'pay-1',
    status: 'CONFIRMED',
    amount: { amountMicros: '20000000', currencyCode: 'USD' },
    commissionAmount: { amountMicros: '2000000', currencyCode: 'USD' },
    businessAmount: { amountMicros: '18000000', currencyCode: 'USD' },
    platformId: 'plat-1',
    subscriptionId: 'sub-1',
    commissionIssue: null,
    ...patch,
  });
  const pending = (teamId: string | null) => connection([{ status: 'PENDING', teamId, amount: { amountMicros: '2000000', currencyCode: 'USD' } }]);
  const recompute = async (responses: Record<string, unknown>) => {
    const client = new FakeCoreApiClient({ subscriptions: connection([{ platformId: 'plat-1' }]), ...responses });
    const result = await recomputePaymentNet(client.asClient(), 'pay-1');

    return { result, written: client.mutationsNamed('updatePayment').map((entry) => entry.args.data) };
  };

  test('a pending commission with no team: no payout will include it, and the sale says so', async () => {
    const { written } = await recompute({ payments: connection([settled()]), commissions: pending(null) });

    assert.deepEqual(written, [{ commissionIssue: 'NO_TEAM' }]);
  });

  test('a commission born in a team clears what the accrual had written', async () => {
    const { written } = await recompute({ payments: connection([settled({ commissionIssue: 'NO_EMPLOYEE' })]), commissions: pending('team-1') });

    assert.deepEqual(written, [{ commissionIssue: null }]);
  });

  test('the team given by hand clears "no team"', async () => {
    const { written } = await recompute({ payments: connection([settled({ commissionIssue: 'NO_TEAM' })]), commissions: pending('team-1') });

    assert.deepEqual(written, [{ commissionIssue: null }]);
  });

  test('a voided commission is a decision: nothing left to fix', async () => {
    const voided = connection([{ status: 'VOID', teamId: null, amount: { amountMicros: '2000000', currencyCode: 'USD' } }]);
    const { written } = await recompute({
      payments: connection([settled({ commissionIssue: 'NO_TEAM', commissionAmount: { amountMicros: '0', currencyCode: 'USD' }, businessAmount: { amountMicros: '20000000', currencyCode: 'USD' } })]),
      commissions: voided,
    });

    assert.deepEqual(written, [{ commissionIssue: null }]);
  });

  test('no commission: why is the accrual\'s to say, and it stays', async () => {
    const { result } = await recompute({
      payments: connection([settled({ commissionIssue: 'NO_EMPLOYEE', commissionAmount: { amountMicros: '0', currencyCode: 'USD' }, businessAmount: { amountMicros: '20000000', currencyCode: 'USD' } })]),
    });

    assert.deepEqual(result.changed, []);
  });

  test('a refund owes nobody a commission', async () => {
    const { written } = await recompute({
      payments: connection([settled({ status: 'REFUNDED', commissionIssue: 'NO_EMPLOYEE', commissionAmount: { amountMicros: '0', currencyCode: 'USD' }, businessAmount: null })]),
    });

    assert.deepEqual(written, [{ commissionIssue: null }]);
  });
});

// EL CLIENTE DEL PAGO, COPIADO DE SU SUSCRIPCIÓN (2026-09-26)
// Existe para las listas: la ficha de una conversación llega a dos relaciones
// (conversación → persona → pagos), y por la suscripción serían tres. Lo escribe
// el mismo `recomputePaymentNet` que la plataforma, y solo si cambió.
describe('recomputePaymentNet and the customer (payment.person)', () => {
  const upToDate = (patch: Record<string, unknown> = {}) => ({
    id: 'pay-1',
    status: 'CONFIRMED',
    amount: { amountMicros: '20000000', currencyCode: 'USD' },
    commissionAmount: { amountMicros: '0', currencyCode: 'USD' },
    businessAmount: { amountMicros: '20000000', currencyCode: 'USD' },
    platformId: 'plat-1',
    subscriptionId: 'sub-1',
    ...patch,
  });
  const recompute = async (payment: Record<string, unknown>, subscriptions: unknown) => {
    const client = new FakeCoreApiClient({ payments: connection([payment]), subscriptions });
    const result = await recomputePaymentNet(client.asClient(), 'pay-1');

    return { result, written: client.mutationsNamed('updatePayment').map((entry) => entry.args.data) };
  };

  test('a payment takes the customer of its subscription', async () => {
    const { written } = await recompute(upToDate(), connection([{ platformId: 'plat-1', personId: 'person-1' }]));

    assert.deepEqual(written, [{ personId: 'person-1' }]);
  });

  test('a subscription that changed customer takes the payment along', async () => {
    const { written } = await recompute(upToDate({ personId: 'person-old' }), connection([{ platformId: 'plat-1', personId: 'person-new' }]));

    assert.deepEqual(written, [{ personId: 'person-new' }]);
  });

  test('the same customer writes nothing', async () => {
    const { result } = await recompute(upToDate({ personId: 'person-1' }), connection([{ platformId: 'plat-1', personId: 'person-1' }]));

    assert.deepEqual(result.changed, []);
  });

  test('a payment with no subscription has no customer', async () => {
    const { written } = await recompute(upToDate({ subscriptionId: null, personId: 'person-1' }), connection([]));

    assert.deepEqual(written, [{ personId: null }]);
  });

  test('a subscription that cannot be read leaves the customer, as it leaves the platform', async () => {
    const { result } = await recompute(upToDate({ personId: 'person-1' }), connection([]));

    assert.deepEqual(result.changed, []);
  });

  test('netChanges: undefined means leave it, and a missing customer counts as none', () => {
    const row = { id: 'pay-1', status: 'CONFIRMED', amount: usd(20), commissionAmount: usd(0), businessAmount: usd(20), platformId: 'plat-1', subscriptionId: 'sub-1' };
    const same = { commissionAmount: usd(0), businessAmount: usd(20), platformId: 'plat-1' };

    assert.deepEqual(netChanges({ ...row, personId: 'person-1' }, { ...same, personId: undefined }), {});
    assert.deepEqual(netChanges(row, { ...same, personId: null }), {});
    assert.deepEqual(netChanges(row, { ...same, personId: 'person-1' }), { personId: 'person-1' });
  });
});

describe('recomputePaymentsOfSubscription', () => {
  const payment = (id: string, personId: string | null) => ({
    id,
    status: 'CONFIRMED',
    amount: { amountMicros: '20000000', currencyCode: 'USD' },
    commissionAmount: { amountMicros: '0', currencyCode: 'USD' },
    businessAmount: { amountMicros: '20000000', currencyCode: 'USD' },
    platformId: 'plat-1',
    personId,
    subscriptionId: 'sub-1',
  });

  test('recomputes every payment of the subscription, one by one', async () => {
    const rows: Record<string, ReturnType<typeof payment>> = { 'pay-1': payment('pay-1', 'person-old'), 'pay-2': payment('pay-2', 'person-new') };
    const client = new FakeCoreApiClient({
      payments: (selection: Record<string, unknown>) => {
        const filter = (selection.__args as { filter?: { id?: { eq?: string }; subscriptionId?: { eq?: string } } }).filter;

        // The page of the subscription's payments, and then one payment at a time.
        if (filter?.subscriptionId) return connection(Object.keys(rows).map((id) => ({ id })));

        return connection([rows[filter?.id?.eq ?? '']]);
      },
      subscriptions: connection([{ platformId: 'plat-1', personId: 'person-new' }]),
    });

    const result = await recomputePaymentsOfSubscription(client.asClient(), 'sub-1');

    assert.deepEqual(result, { ok: true, subscriptionId: 'sub-1', payments: 2, changed: 1 });
    assert.deepEqual(client.queries[0].args.filter, { subscriptionId: { eq: 'sub-1' } });
    assert.deepEqual(
      client.mutationsNamed('updatePayment').map((entry) => entry.args),
      [{ id: 'pay-1', data: { personId: 'person-new' } }],
    );
  });

  test('a subscription with no payments writes nothing', async () => {
    const client = new FakeCoreApiClient({ payments: connection([]) });

    assert.deepEqual(await recomputePaymentsOfSubscription(client.asClient(), 'sub-1'), { ok: true, subscriptionId: 'sub-1', payments: 0, changed: 0 });
    assert.equal(client.mutations.length, 0);
  });
});
