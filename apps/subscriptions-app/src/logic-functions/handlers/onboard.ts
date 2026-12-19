import { upsertAccess } from './access';
import { type Refusal, type RouteMessage, refuse, said } from './messages';
import { type PaymentMethod } from './methods';
import { type Money } from './money';
import { paymentName, personName, subscriptionName } from './names';
import {
  type Client,
  type PackageRecord,
  type PersonRecord,
  countSubscriptions,
  findEmployeesOfMember,
  findOpenSubscription,
  loadPackage,
  loadPerson,
  loadPlan,
  loadPlatform,
  loadService,
  loadSubscription,
} from './records';
import { soleActiveEmployee } from './sellers';

// The agent's actions: sell a person a service, register a payment. Each one
// creates the records the agent would otherwise create by hand across three
// pages, and checks that they fit together (a plan of the wrong service, a
// package of the wrong plan) before writing anything.
//
// None of them extends a subscription or registers a commission: they create
// the payment and let the "Payment received" workflow do the rest, so the
// business rule lives in exactly one place.

type Failure = Refusal;

const fail = (error: string, message: RouteMessage): Failure => refuse(error, message);

// Nothing is sold to a blocked customer, and a cancelled subscription is not
// brought back by a payment (#224): «Register payment» on one of those used to
// extend it, and turned the cancelled one ACTIVE again. The forms say so before
// anything is sent; the routes refuse it all the same, and "Apply payment"
// skips such a payment however it came in (apply-payment.ts).
const blocked = (person: PersonRecord): Failure =>
  fail(
    `${personName(person) || 'The person'} is blocked: no sale or payment is registered for them`,
    said('CUSTOMER_BLOCKED', { customer: personName(person) }),
  );

const CANCELLED = fail(
  'The subscription is cancelled: a payment does not bring it back, it takes a new subscription',
  said('SUBSCRIPTION_CANCELLED'),
);

export type PaymentDraft = {
  pricePackageId?: string | null;
  amount?: number | null;
  method?: PaymentMethod | null;
  reference?: string | null;
  paidAt?: string | null;
  notes?: string | null;
};

type Chain = {
  platformId: string;
  serviceId: string;
  servicePlanId: string | null;
  pricePackage: PackageRecord | null;
};

/**
 * Platform → service → plan → package have to be one line; a package of
 * another plan is a typo we refuse. The platform is the service's: when the
 * form also names one, it has to be the same.
 */
const resolveChain = async (
  client: Client,
  {
    platformId,
    serviceId,
    servicePlanId,
    pricePackageId,
  }: { platformId?: string | null; serviceId: string; servicePlanId?: string | null; pricePackageId?: string | null },
): Promise<Chain | Failure> => {
  const service = await loadService(client, serviceId);

  if (!service) return fail(`Service ${serviceId} not found`, said('NOT_FOUND', { thing: 'SERVICE' }));
  if (platformId && service.platformId && service.platformId !== platformId) {
    return fail(`Service "${service.name}" does not belong to this platform`, said('SERVICE_OTHER_PLATFORM', { service: service.name ?? '' }));
  }

  const resolvedPlatformId = service.platformId ?? platformId ?? null;

  if (!resolvedPlatformId) return fail(`Service "${service.name}" has no platform`, said('SERVICE_WITHOUT_PLATFORM', { service: service.name ?? '' }));

  const pricePackage = pricePackageId ? await loadPackage(client, pricePackageId) : null;

  if (pricePackageId && !pricePackage) return fail(`Package ${pricePackageId} not found`, said('NOT_FOUND', { thing: 'PACKAGE' }));

  let planId = servicePlanId ?? pricePackage?.servicePlanId ?? null;

  if (pricePackage && servicePlanId && pricePackage.servicePlanId && pricePackage.servicePlanId !== servicePlanId) {
    return fail(`Package "${pricePackage.name}" does not belong to the chosen plan`, said('PACKAGE_OTHER_PLAN', { package: pricePackage.name ?? '' }));
  }

  if (planId) {
    const plan = await loadPlan(client, planId);

    if (!plan) return fail(`Plan ${planId} not found`, said('NOT_FOUND', { thing: 'PLAN' }));
    if (plan.serviceId && plan.serviceId !== serviceId) {
      return fail(
        `Plan "${plan.name}" does not belong to service "${service.name}"`,
        said('PLAN_OTHER_SERVICE', { plan: plan.name ?? '', service: service.name ?? '' }),
      );
    }
    planId = plan.id;
  }

  return { platformId: resolvedPlatformId, serviceId: service.id, servicePlanId: planId, pricePackage };
};

const amountFor = (
  draft: PaymentDraft,
  pricePackage: PackageRecord | null,
  currencyCode: string,
): Money | null => {
  if (typeof draft.amount === 'number' && Number.isFinite(draft.amount)) {
    return { amountMicros: Math.round(draft.amount * 1_000_000), currencyCode: pricePackage?.price?.currencyCode ?? currencyCode };
  }

  return pricePackage?.price ?? null;
};

type Warning = { text: string; message: RouteMessage };

const tierWarning = (person: PersonRecord | null, pricePackage: PackageRecord | null): Warning | null =>
  person?.priceTier && pricePackage?.priceTier && person.priceTier !== pricePackage.priceTier
    ? {
        text: `The package is ${pricePackage.priceTier} but ${personName(person) || 'the customer'} is on the ${person.priceTier} list`,
        message: said('TIER_MISMATCH', { packageTier: pricePackage.priceTier, customer: personName(person), customerTier: person.priceTier }),
      }
    : null;

const createPayment = async (
  client: Client,
  {
    subscriptionId,
    pricePackage,
    draft,
    employeeId,
    currencyCode,
    now,
  }: {
    subscriptionId: string;
    pricePackage: PackageRecord;
    draft: PaymentDraft;
    employeeId: string | null;
    currencyCode: string;
    now: string;
  },
): Promise<{ paymentId: string; amount: Money | null }> => {
  const amount = amountFor(draft, pricePackage, currencyCode);
  const paidAt = draft.paidAt ?? now;
  const result = await client.mutation({
    createPayment: {
      __args: {
        data: {
          name: paymentName({ pricePackage, amount, paidAt }),
          subscriptionId,
          pricePackageId: pricePackage.id,
          ...(amount ? { amount } : {}),
          paidAt,
          status: 'CONFIRMED',
          ...(draft.method ? { method: draft.method } : {}),
          ...(draft.reference ? { reference: draft.reference } : {}),
          ...(draft.notes ? { notes: draft.notes } : {}),
          ...(employeeId ? { employeeId } : {}),
        },
      },
      id: true,
    },
  });

  return {
    paymentId: (result as { createPayment?: { id: string } }).createPayment?.id ?? '',
    amount,
  };
};

// "Registered by" for a sale the agent makes from a form: their employee row,
// if they have just one. With a row per platform the commission picks the
// platform's and writes it on the payment (sellers.ts). Without their teams:
// this runs with the agent's role, which cannot read teams.
const employeeFor = async (client: Client, workspaceMemberId: string | null): Promise<string | null> =>
  workspaceMemberId ? soleActiveEmployee(await findEmployeesOfMember(client, workspaceMemberId)) : null;

export type OnboardResult =
  | Failure
  | {
      ok: true;
      personId: string;
      personName: string;
      /** No subscription existed for this person before this one. */
      firstSubscription: boolean;
      /** The subscription was found open (PENDING) instead of created: a form sent twice. */
      reused: boolean;
      subscriptionId: string;
      paymentId: string | null;
      amount: Money | null;
      warning: string | null;
      warningMessages: RouteMessage[];
    };

/**
 * Sell a person a service: the subscription (PENDING until a payment applies)
 * and, when a package was chosen, the first payment.
 *
 * NO DUPLICATES, BUT NO INDEX EITHER
 * A person may legitimately hold two subscriptions to one service (two
 * accounts for a family), so nothing unique can guard this. The rule is
 * instead: a PENDING subscription to the same service is a form submitted
 * twice and is reused; an ACTIVE one is a second account, created with a
 * warning the agent sees in the run.
 */
export const onboardCustomer = async (
  client: Client,
  {
    personId,
    platformId,
    serviceId,
    servicePlanId,
    accessUser,
    accessPassword,
    payment,
    workspaceMemberId,
    currencyCode,
    now = new Date().toISOString(),
  }: {
    personId: string;
    platformId?: string | null;
    serviceId: string;
    servicePlanId?: string | null;
    accessUser?: string | null;
    accessPassword?: string | null;
    payment: PaymentDraft;
    workspaceMemberId: string | null;
    currencyCode: string;
    now?: string;
  },
): Promise<OnboardResult> => {
  const person = await loadPerson(client, personId);

  if (!person) return fail(`Person ${personId} not found`, said('NOT_FOUND', { thing: 'PERSON' }));
  if (person.customerStatus === 'BLOCKED') return blocked(person);

  if (platformId && !(await loadPlatform(client, platformId))) {
    return fail(`Platform ${platformId} not found`, said('NOT_FOUND', { thing: 'PLATFORM' }));
  }

  const chain = await resolveChain(client, { platformId, serviceId, servicePlanId, pricePackageId: payment.pricePackageId });

  if ('error' in chain) return chain;

  const [service, platform, existing, count] = await Promise.all([
    loadService(client, chain.serviceId),
    loadPlatform(client, chain.platformId),
    findOpenSubscription(client, { personId, serviceId: chain.serviceId }),
    countSubscriptions(client, personId),
  ]);
  const warnings: Warning[] = [];
  const seller = { customer: personName(person), service: service?.name ?? '' };
  let subscriptionId: string | null = null;
  let reused = false;

  if (existing?.status === 'PENDING') {
    subscriptionId = existing.id;
    reused = true;
    warnings.push({
      text: `${personName(person) || 'The person'} already had a pending subscription to ${service?.name ?? 'this service'}; it was reused`,
      message: said('PENDING_REUSED', seller),
    });
  } else {
    if (existing?.status === 'ACTIVE') {
      warnings.push({
        text: `${personName(person) || 'The person'} already has an active subscription to ${service?.name ?? 'this service'}; a second one was created`,
        message: said('ACTIVE_EXISTS', seller),
      });
    }

    const created = await client.mutation({
      createSubscription: {
        __args: {
          data: {
            name: subscriptionName({ person, platform, service }),
            personId,
            platformId: chain.platformId,
            serviceId: chain.serviceId,
            ...(chain.servicePlanId ? { servicePlanId: chain.servicePlanId } : {}),
            status: 'PENDING',
          },
        },
        id: true,
      },
    });

    subscriptionId = (created as { createSubscription?: { id: string } }).createSubscription?.id ?? null;
  }

  if (!subscriptionId) return fail('The subscription could not be created', said('SUBSCRIPTION_NOT_CREATED'));

  // The login and password go to their own record, never onto the subscription:
  // Twenty keeps a copy of a subscription's fields in every workflow run (#292).
  // On a reused subscription they update the access it already had.
  await upsertAccess(client, { subscriptionId, login: accessUser, password: accessPassword });

  let paymentId: string | null = null;
  let amount: Money | null = null;

  if (chain.pricePackage) {
    const result = await createPayment(client, {
      subscriptionId,
      pricePackage: chain.pricePackage,
      draft: payment,
      employeeId: await employeeFor(client, workspaceMemberId),
      currencyCode,
      now,
    });

    paymentId = result.paymentId;
    amount = result.amount;
  }

  const tier = tierWarning(person, chain.pricePackage);

  if (tier) warnings.push(tier);

  return {
    ok: true,
    personId,
    personName: personName(person),
    firstSubscription: count === 0,
    reused,
    subscriptionId,
    paymentId,
    amount,
    warning: warnings.length > 0 ? warnings.map((row) => row.text).join(' · ') : null,
    warningMessages: warnings.map((row) => row.message),
  };
};

export type RegisterPaymentResult =
  | Failure
  | { ok: true; paymentId: string; subscriptionId: string; amount: Money | null; warning: string | null; warningMessages: RouteMessage[] };

export const registerPayment = async (
  client: Client,
  {
    subscriptionId,
    payment,
    workspaceMemberId,
    currencyCode,
    now = new Date().toISOString(),
  }: {
    subscriptionId: string;
    payment: PaymentDraft & { pricePackageId: string };
    workspaceMemberId: string | null;
    currencyCode: string;
    now?: string;
  },
): Promise<RegisterPaymentResult> => {
  const subscription = await loadSubscription(client, subscriptionId);

  if (!subscription) return fail(`Subscription ${subscriptionId} not found`, said('NOT_FOUND', { thing: 'SUBSCRIPTION' }));
  if (subscription.person?.customerStatus === 'BLOCKED') return blocked(subscription.person);
  if (subscription.status === 'CANCELLED') return CANCELLED;

  const pricePackage = await loadPackage(client, payment.pricePackageId);

  if (!pricePackage) return fail(`Package ${payment.pricePackageId} not found`, said('NOT_FOUND', { thing: 'PACKAGE' }));
  if (
    subscription.serviceId &&
    pricePackage.servicePlan?.serviceId &&
    pricePackage.servicePlan.serviceId !== subscription.serviceId
  ) {
    return fail(
      `Package "${pricePackage.name}" belongs to another service than the subscription`,
      said('PACKAGE_OTHER_SERVICE', { package: pricePackage.name ?? '' }),
    );
  }

  const result = await createPayment(client, {
    subscriptionId,
    pricePackage,
    draft: payment,
    employeeId: await employeeFor(client, workspaceMemberId),
    currencyCode,
    now,
  });

  if (!result.paymentId) return fail('The payment could not be created', said('PAYMENT_NOT_CREATED'));

  const tier = tierWarning(subscription.person, pricePackage);

  return {
    ok: true,
    paymentId: result.paymentId,
    subscriptionId,
    amount: result.amount,
    warning: tier?.text ?? null,
    warningMessages: tier ? [tier.message] : [],
  };
};
