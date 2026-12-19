import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { onboardCustomer, registerPayment } from 'src/logic-functions/handlers/onboard';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { NOW, person, platform, subscription, usd } from './fixtures';

const lead = person({ customerStatus: 'LEAD', customerSince: null });
const service = { id: 'svc-1', name: 'MV PLAY IPTV', platformId: 'plat-1' };
const plan = { id: 'plan-1', name: '3 devices', serviceId: 'svc-1' };
const pkg = { id: 'pkg-1', name: '12 months · $85 + 4 months free', servicePlanId: 'plan-1', duration: 12, durationUnit: 'MONTH', bonus: 4, priceTier: 'STANDARD', price: { amountMicros: '85000000', currencyCode: 'USD' }, servicePlan: plan };
const base = { personId: 'person-1', serviceId: 'svc-1', workspaceMemberId: null, currencyCode: 'USD', now: NOW };

// `subscriptions` answers two questions in a row: "an open one to this
// service?" (a filtered read) and "how many in total?" (a count). The fake
// serves both from one list, so the count is the list's length.
const noSubscriptions = () => connection([]);

describe('onboardCustomer', () => {
  test('creates the subscription and the first payment for a lead; the platform comes from the service', async () => {
    const client = new FakeCoreApiClient({
      people: connection([lead]),
      services: connection([service]),
      servicePlans: connection([plan]),
      pricePackages: connection([pkg]),
      platforms: connection([platform]),
      subscriptions: noSubscriptions,
      createSubscription: { id: 'sub-new' },
      createPayment: { id: 'pay-new' },
    });
    const result = await onboardCustomer(client.asClient(), {
      ...base,
      servicePlanId: 'plan-1',
      accessUser: 'ana.perez',
      accessPassword: 'mv-2026',
      payment: { pricePackageId: 'pkg-1', method: 'ZELLE', reference: 'Z-1' },
    });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.firstSubscription, true);
    assert.equal(result.reused, false);
    assert.equal(result.subscriptionId, 'sub-new');
    assert.equal(result.paymentId, 'pay-new');
    assert.deepEqual(result.amount, usd(85));
    assert.equal(result.warning, null);

    const sub = client.mutationsNamed('createSubscription')[0].args.data as Record<string, unknown>;

    assert.equal(sub.name, 'Ana Pérez · MV PLAY · MV PLAY IPTV');
    assert.equal(sub.personId, 'person-1');
    assert.equal(sub.platformId, 'plat-1', 'denormalized from the service');
    assert.equal(sub.status, 'PENDING');
    assert.equal(sub.servicePlanId, 'plan-1');
    // The credentials go to their own record, never onto the subscription:
    // Twenty keeps a copy of a subscription's fields in every workflow run (#292).
    assert.equal('accessUser' in sub, false);
    assert.equal('accessPassword' in sub, false);
    assert.deepEqual(client.mutationsNamed('createSubscriptionAccess')[0].args.data, {
      login: 'ana.perez',
      password: 'mv-2026',
      subscriptionId: 'sub-new',
    });

    const pay = client.mutationsNamed('createPayment')[0].args.data as Record<string, unknown>;

    assert.equal(pay.status, 'CONFIRMED');
    assert.equal(pay.method, 'ZELLE');
    assert.deepEqual(pay.amount, usd(85));
    // The package keeps its name; the amount goes in the format of the pages (#237).
    assert.equal(pay.name, '12 months · $85 + 4 months free · 85 USD · 2026-09-10');
    assert.equal(client.mutationsNamed('updatePerson').length, 0, 'the person becomes a customer when the payment applies, not here');
  });

  test('a pending subscription to the same service is a double submit: reused, with a warning', async () => {
    const pending = subscription({ id: 'sub-pending', status: 'PENDING' });
    const client = new FakeCoreApiClient({
      people: connection([person()]),
      services: connection([service]),
      platforms: connection([platform]),
      subscriptions: connection([pending]),
    });
    const result = await onboardCustomer(client.asClient(), { ...base, payment: {} });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.reused, true);
    assert.equal(result.subscriptionId, 'sub-pending');
    assert.equal(result.firstSubscription, false);
    assert.match(result.warning ?? '', /pending subscription/);
    assert.equal(client.mutationsNamed('createSubscription').length, 0);
  });

  test('an active subscription to the same service is a second account: created, with a warning', async () => {
    const client = new FakeCoreApiClient({
      people: connection([person()]),
      services: connection([service]),
      platforms: connection([platform]),
      subscriptions: connection([subscription({ status: 'ACTIVE' })]),
      createSubscription: { id: 'sub-2' },
    });
    const result = await onboardCustomer(client.asClient(), { ...base, payment: {} });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.reused, false);
    assert.equal(result.subscriptionId, 'sub-2');
    assert.match(result.warning ?? '', /already has an active subscription/);
    assert.equal(result.warningMessages[0]?.code, 'ACTIVE_EXISTS', 'and as a code, for the page to say it in Spanish');
    assert.equal(result.warningMessages[0]?.params?.customer, 'Ana Pérez');
    assert.equal(result.paymentId, null, 'no package, no payment');
  });

  test('refuses a service of another platform when the form names one', async () => {
    const client = new FakeCoreApiClient({
      people: connection([person()]),
      platforms: connection([platform]),
      services: connection([{ ...service, platformId: 'plat-other' }]),
    });
    const result = await onboardCustomer(client.asClient(), { ...base, platformId: 'plat-1', payment: {} });

    assert.equal(result.ok, false);
    assert.match((result as { error: string }).error, /does not belong to this platform/);
    assert.equal((result as { errorMessage?: { code: string } }).errorMessage?.code, 'SERVICE_OTHER_PLATFORM');
    assert.equal(client.mutations.length, 0);
  });

  test('refuses a package of another plan', async () => {
    const client = new FakeCoreApiClient({
      people: connection([person()]),
      services: connection([service]),
      servicePlans: connection([{ ...plan, id: 'plan-2' }]),
      pricePackages: connection([pkg]),
    });
    const result = await onboardCustomer(client.asClient(), { ...base, servicePlanId: 'plan-2', payment: { pricePackageId: 'pkg-1' } });

    assert.equal(result.ok, false);
    assert.match((result as { error: string }).error, /does not belong to the chosen plan/);
    assert.deepEqual((result as { errorMessage?: unknown }).errorMessage, { code: 'PACKAGE_OTHER_PLAN', params: { package: pkg.name } });
  });

  // #224: a blocked customer is not sold to. The form says so first; the
  // route refuses before anything is written.
  test('refuses a blocked customer, and writes nothing', async () => {
    const client = new FakeCoreApiClient({
      people: connection([person({ customerStatus: 'BLOCKED' })]),
      services: connection([service]),
      pricePackages: connection([pkg]),
      platforms: connection([platform]),
      subscriptions: noSubscriptions,
    });
    const result = await onboardCustomer(client.asClient(), { ...base, payment: { pricePackageId: 'pkg-1' } });

    assert.equal(result.ok, false);
    assert.match((result as { error: string }).error, /blocked/);
    assert.deepEqual((result as { errorMessage?: unknown }).errorMessage, { code: 'CUSTOMER_BLOCKED', params: { customer: 'Ana Pérez' } });
    assert.equal(client.mutations.length, 0);
  });

  test('warns when the package is not on the person\'s price list', async () => {
    const client = new FakeCoreApiClient({
      people: connection([person({ priceTier: 'DISCOUNT' })]),
      services: connection([service]),
      servicePlans: connection([plan]),
      pricePackages: connection([pkg]),
      platforms: connection([platform]),
      subscriptions: noSubscriptions,
      createSubscription: { id: 'sub-new' },
      createPayment: { id: 'pay-new' },
    });
    const result = await onboardCustomer(client.asClient(), { ...base, payment: { pricePackageId: 'pkg-1' } });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.match(result.warning ?? '', /STANDARD but Ana Pérez is on the DISCOUNT list/);
    assert.deepEqual(result.warningMessages, [
      { code: 'TIER_MISMATCH', params: { packageTier: 'STANDARD', customer: 'Ana Pérez', customerTier: 'DISCOUNT' } },
    ]);
  });
});

describe('registerPayment', () => {
  test('defaults the amount to the package price and warns on a tier mismatch', async () => {
    const client = new FakeCoreApiClient({
      subscriptions: connection([subscription()]),
      pricePackages: connection([{ ...pkg, priceTier: 'DISCOUNT' }]),
      createPayment: { id: 'pay-9' },
    });
    const result = await registerPayment(client.asClient(), { subscriptionId: 'sub-1', payment: { pricePackageId: 'pkg-1' }, workspaceMemberId: null, currencyCode: 'USD', now: NOW });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.amount, usd(85));
    assert.match(result.warning ?? '', /DISCOUNT/);
  });

  // A seller of two platforms has an employee row per team. Which one sold is
  // for the commission to decide, by the subscription's platform; the payment
  // only says who registered it when there is no doubt.
  test('the payment is registered by the agent only when they are in a single team', async () => {
    const row = (id: string, teamId: string) => ({ id, name: 'Luis', teamId, isActive: true, workspaceMemberId: 'member-1' });
    const register = async (rows: ReturnType<typeof row>[]) => {
      const client = new FakeCoreApiClient({
        subscriptions: connection([subscription()]),
        pricePackages: connection([pkg]),
        employees: connection(rows),
        createPayment: { id: 'pay-9' },
      });

      await registerPayment(client.asClient(), { subscriptionId: 'sub-1', payment: { pricePackageId: 'pkg-1' }, workspaceMemberId: 'member-1', currencyCode: 'USD', now: NOW });

      return (client.mutationsNamed('createPayment')[0].args.data as Record<string, unknown>).employeeId;
    };

    assert.equal(await register([row('emp-1', 'team-1')]), 'emp-1');
    assert.equal(await register([row('emp-1', 'team-1'), { ...row('emp-2', 'team-2'), isActive: false }]), 'emp-1', 'a team they left does not count');
    assert.equal(await register([row('emp-1', 'team-1'), row('emp-2', 'team-2')]), undefined, 'two teams: left for the commission to decide');
  });

  // #224: this is how a cancelled subscription went back to ACTIVE, and a
  // blocked customer's got another month.
  test('refuses a cancelled subscription: a payment does not bring it back', async () => {
    const client = new FakeCoreApiClient({
      subscriptions: connection([subscription({ status: 'CANCELLED' })]),
      pricePackages: connection([pkg]),
      createPayment: { id: 'pay-9' },
    });
    const result = await registerPayment(client.asClient(), { subscriptionId: 'sub-1', payment: { pricePackageId: 'pkg-1' }, workspaceMemberId: null, currencyCode: 'USD', now: NOW });

    assert.equal(result.ok, false);
    assert.deepEqual((result as { errorMessage?: unknown }).errorMessage, { code: 'SUBSCRIPTION_CANCELLED' });
    assert.equal(client.mutations.length, 0);
  });

  test('refuses a blocked customer, even on a live subscription', async () => {
    const client = new FakeCoreApiClient({
      subscriptions: connection([subscription({ person: person({ customerStatus: 'BLOCKED' }) })]),
      pricePackages: connection([pkg]),
      createPayment: { id: 'pay-9' },
    });
    const result = await registerPayment(client.asClient(), { subscriptionId: 'sub-1', payment: { pricePackageId: 'pkg-1' }, workspaceMemberId: null, currencyCode: 'USD', now: NOW });

    assert.equal(result.ok, false);
    assert.deepEqual((result as { errorMessage?: unknown }).errorMessage, { code: 'CUSTOMER_BLOCKED', params: { customer: 'Ana Pérez' } });
    assert.equal(client.mutations.length, 0);
  });

  test('refuses a package of another service', async () => {
    const client = new FakeCoreApiClient({
      subscriptions: connection([subscription({ serviceId: 'svc-other' })]),
      pricePackages: connection([pkg]),
    });
    const result = await registerPayment(client.asClient(), { subscriptionId: 'sub-1', payment: { pricePackageId: 'pkg-1' }, workspaceMemberId: null, currencyCode: 'USD', now: NOW });

    assert.equal(result.ok, false);
  });
});
