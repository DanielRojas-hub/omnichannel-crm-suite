import type { CoreApiClient } from 'twenty-client-sdk/core';

import { type PaymentMethod, asMethod } from './methods';
import { type Money, readMoney } from './money';
import type { LostReason, Stage } from './stages';

// Loaders: one query per record, with the relations the actions need, so the
// actions read like the business rule and not like a GraphQL session.
//
// The typed client is generated against the workspace schema, so a wrong
// field name fails the typecheck. The results are narrowed to small local
// types because what comes back is a genql node with every field optional.
//
// ONE LEVEL OF RELATIONS PER QUERY
// Twenty resolves a relation inside a relation as `null` (measured on
// v2.39.1: `payment.subscription.person` and `payment.employee.team` came
// back null while the first hop was filled). So a payment is loaded in two
// reads — the payment, then its subscription with its person, platform and
// service — and the loaders assemble the tree. A round trip per hop; it never lies.

export type Client = CoreApiClient;

export type Named = { id: string; name: string | null };

export type PersonRecord = {
  id: string;
  name: { firstName: string | null; lastName: string | null } | null;
  phones: { primaryPhoneNumber: string | null; primaryPhoneCallingCode: string | null } | null;
  /** The app's own fields on Person: the funnel stage (handlers/stages.ts), the price list, the first paid day. */
  customerStatus: string | null;
  priceTier: string | null;
  customerSince: string | null;
  /** The funnel on the person: where they buy, when the stage last moved. */
  platformId: string | null;
  stageChangedAt: string | null;
  quotedPackageId: string | null;
};

export type PlatformRecord = Named & { code: string | null };

export type ServiceRecord = Named & { platformId: string | null };

export type PlanRecord = Named & { serviceId: string | null };

export type PackageRecord = Named & {
  servicePlanId: string | null;
  duration: number | null;
  durationUnit: string | null;
  bonus: number | null;
  priceTier: string | null;
  price: Money | null;
  servicePlan: PlanRecord | null;
};

export type SubscriptionRecord = Named & {
  status: string | null;
  startsAt: string | null;
  expiresAt: string | null;
  reminderSentAt: string | null;
  isTrial: boolean | null;
  personId: string | null;
  platformId: string | null;
  serviceId: string | null;
  servicePlanId: string | null;
  externalId: string | null;
  person: PersonRecord | null;
  platform: PlatformRecord | null;
  service: Named | null;
};

export type EmployeeRecord = Named & {
  teamId: string | null;
  isActive: boolean | null;
  workspaceMemberId: string | null;
  /** Only where the caller may read teams (the app, the owner): never on an agent's path. */
  team: (Named & { platformId?: string | null }) | null;
};

export type PaymentRecord = Named & {
  status: string | null;
  /** How the customer paid; null while nobody set it (a row filled cell by cell). */
  method: string | null;
  amount: Money | null;
  paidAt: string | null;
  appliedAt: string | null;
  extendedUntil: string | null;
  employeeId: string | null;
  pricePackageId: string | null;
  subscriptionId: string | null;
  createdByMemberId: string | null;
  pricePackage: PackageRecord | null;
  subscription: SubscriptionRecord | null;
  employee: EmployeeRecord | null;
};

export type CommissionRecord = Named & {
  amount: Money | null;
  status: string | null;
  paymentMethod?: string | null;
  employeeId: string | null;
  teamId: string | null;
  /** The payment it came from: «Pay the team» warns when that payment is no longer confirmed (#227). */
  paymentId?: string | null;
};

const firstNode = <T>(result: unknown, key: string): T | null =>
  ((result as Record<string, { edges?: { node: unknown }[] }>)?.[key]?.edges?.[0]?.node as T) ?? null;

const nodes = <T>(result: unknown, key: string): T[] =>
  ((result as Record<string, { edges?: { node: unknown }[] }>)?.[key]?.edges ?? []).map(
    (edge) => edge.node as T,
  );

const PERSON = {
  id: true,
  name: { firstName: true, lastName: true },
  phones: { primaryPhoneNumber: true, primaryPhoneCallingCode: true },
  customerStatus: true,
  priceTier: true,
  customerSince: true,
  platformId: true,
  stageChangedAt: true,
  quotedPackageId: true,
} as const;

// Never `commissionRate` nor `commissionMethods` here. The Agent role cannot
// read those fields, and Twenty rejects the whole query when it selects a
// field the caller may not read — so every action an agent triggers
// (onboarding, a payment, a task, the name of a record created by hand) would
// fail. They are read on their own by `loadPlatformCommissionRule`, and only
// the commission code does it: the "Payment received" workflow and the
// function that follows a change of method, both running as the app.
const PLATFORM = { id: true, name: true, code: true } as const;

const PACKAGE = {
  id: true,
  name: true,
  servicePlanId: true,
  duration: true,
  durationUnit: true,
  bonus: true,
  priceTier: true,
  price: { amountMicros: true, currencyCode: true },
  servicePlan: { id: true, name: true, serviceId: true },
} as const;

const SUBSCRIPTION = {
  id: true,
  name: true,
  status: true,
  startsAt: true,
  expiresAt: true,
  reminderSentAt: true,
  isTrial: true,
  personId: true,
  platformId: true,
  serviceId: true,
  servicePlanId: true,
  externalId: true,
  person: PERSON,
  platform: PLATFORM,
  service: { id: true, name: true },
} as const;

// The Agent role reads employees but not teams, and Twenty rejects a whole query
// that reaches an object the caller cannot read. So an employee is read in two
// shapes: `EMPLOYEE_ROW`, safe on any path, and `EMPLOYEE`, with its team, only
// where the caller may read teams (the app's own steps, the owner's buttons).
const EMPLOYEE_ROW = {
  id: true,
  name: true,
  teamId: true,
  isActive: true,
  workspaceMemberId: true,
} as const;

const EMPLOYEE = {
  ...EMPLOYEE_ROW,
  team: { id: true, name: true, platformId: true },
} as const;

const withMoney = <T extends { amount?: unknown }>(row: T | null) =>
  row ? { ...row, amount: readMoney(row.amount) } : null;

const packageWithMoney = (row: (PackageRecord & { price?: unknown }) | null): PackageRecord | null =>
  row ? { ...row, price: readMoney(row.price) } : null;

export const loadPayment = async (client: Client, id: string): Promise<PaymentRecord | null> => {
  const result = await client.query({
    payments: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: {
        node: {
          id: true,
          name: true,
          status: true,
          method: true,
          amount: { amountMicros: true, currencyCode: true },
          paidAt: true,
          appliedAt: true,
          extendedUntil: true,
          employeeId: true,
          pricePackageId: true,
          subscriptionId: true,
          createdBy: { workspaceMemberId: true },
          pricePackage: PACKAGE,
          employee: EMPLOYEE_ROW,
        },
      },
    },
  });
  const node = firstNode<
    Omit<PaymentRecord, 'subscription' | 'employee'> & {
      createdBy?: { workspaceMemberId?: string | null } | null;
      employee: Omit<EmployeeRecord, 'team'> | null;
    }
  >(result, 'payments');

  if (!node) return null;

  // Not the employee's team: an agent's action loads payments too (their name,
  // their net), and the Agent role cannot read teams. Whoever needs the team
  // reads it on its own (accrue-commission.ts).
  const subscription = node.subscriptionId ? await loadSubscription(client, node.subscriptionId) : null;

  return {
    ...node,
    amount: readMoney(node.amount),
    createdByMemberId: node.createdBy?.workspaceMemberId ?? null,
    pricePackage: packageWithMoney(node.pricePackage),
    subscription,
    employee: node.employee ? { ...node.employee, team: null } : null,
  };
};

export const loadSubscription = async (
  client: Client,
  id: string,
): Promise<SubscriptionRecord | null> => {
  const result = await client.query({
    subscriptions: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: { node: SUBSCRIPTION },
    },
  });

  return firstNode<SubscriptionRecord>(result, 'subscriptions');
};

/**
 * The person's open subscription to a service, if any: a PENDING one is a
 * form submitted twice, an ACTIVE one is a second account on purpose.
 */
export const findOpenSubscription = async (
  client: Client,
  { personId, serviceId }: { personId: string; serviceId: string },
): Promise<SubscriptionRecord | null> => {
  const result = await client.query({
    subscriptions: {
      __args: {
        filter: {
          and: [{ personId: { eq: personId } }, { serviceId: { eq: serviceId } }, { status: { in: ['PENDING', 'ACTIVE'] } }],
        },
        first: 1,
        orderBy: [{ createdAt: 'DescNullsLast' }],
      },
      edges: { node: SUBSCRIPTION },
    },
  });

  return firstNode<SubscriptionRecord>(result, 'subscriptions');
};

/** How many subscriptions a person has, live or not. Zero means the next one is their first. */
export const countSubscriptions = async (client: Client, personId: string): Promise<number> => {
  const result = await client.query({
    subscriptions: { __args: { filter: { personId: { eq: personId } }, first: 1 }, totalCount: true },
  });

  return (result as { subscriptions?: { totalCount?: number | null } }).subscriptions?.totalCount ?? 0;
};

export type PersonCustomerData = {
  customerStatus?: Stage;
  priceTier?: 'STANDARD' | 'DISCOUNT';
  customerSince?: string | null;
  platformId?: string;
  stageChangedAt?: string;
  lostReason?: LostReason | null;
  quotedPackageId?: string;
  quotedAmount?: Money;
};

export const updatePersonCustomerFields = async (client: Client, personId: string, data: PersonCustomerData): Promise<void> => {
  await client.mutation({ updatePerson: { __args: { id: personId, data }, id: true } });
};

export const loadPerson = async (client: Client, id: string): Promise<PersonRecord | null> => {
  const result = await client.query({
    people: { __args: { filter: { id: { eq: id } }, first: 1 }, edges: { node: PERSON } },
  });

  return firstNode<PersonRecord>(result, 'people');
};

export const loadPlatform = async (client: Client, id: string): Promise<PlatformRecord | null> => {
  const result = await client.query({
    platforms: { __args: { filter: { id: { eq: id } }, first: 1 }, edges: { node: PLATFORM } },
  });

  return firstNode<PlatformRecord>(result, 'platforms');
};

/**
 * The platforms a new customer can be given: the active ones, to match what
 * the chat says of them (platform-from-chat.ts). The same safe selection as
 * `loadPlatform`: this runs on events an agent sets off.
 */
export const listActivePlatforms = async (client: Client): Promise<PlatformRecord[]> => {
  const result = await client.query({
    platforms: { __args: { filter: { isActive: { eq: true } }, first: 100 }, edges: { node: PLATFORM } },
  });

  return nodes<PlatformRecord>(result, 'platforms');
};

export type PlatformCommissionRule = {
  /** The platform's own rate, or null to use the workspace default. */
  rate: number | null;
  /** The platform's own methods, or null to use the workspace default. */
  methods: PaymentMethod[] | null;
};

/** What the platform says about commissions. Kept out of `PLATFORM`: see the note there. */
/** A platform's own rule, from its two fields: what is empty or unreadable is null, the workspace default's. */
export const platformRuleOf = (node: { commissionRate?: number | null; commissionMethods?: string[] | null } | null): PlatformCommissionRule => {
  const rate = node?.commissionRate;
  const methods = (node?.commissionMethods ?? []).map(asMethod).filter((method): method is PaymentMethod => method !== null);

  return {
    rate: typeof rate === 'number' && Number.isFinite(rate) ? rate : null,
    methods: methods.length > 0 ? methods : null,
  };
};

export const loadPlatformCommissionRule = async (client: Client, id: string): Promise<PlatformCommissionRule> => {
  const result = await client.query({
    platforms: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: { node: { id: true, commissionRate: true, commissionMethods: true } },
    },
  });

  return platformRuleOf(firstNode<{ commissionRate?: number | null; commissionMethods?: string[] | null }>(result, 'platforms'));
};

export const loadService = async (client: Client, id: string): Promise<ServiceRecord | null> => {
  const result = await client.query({
    services: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: { node: { id: true, name: true, platformId: true } },
    },
  });

  return firstNode<ServiceRecord>(result, 'services');
};

export const loadPlan = async (client: Client, id: string): Promise<PlanRecord | null> => {
  const result = await client.query({
    servicePlans: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: { node: { id: true, name: true, serviceId: true } },
    },
  });

  return firstNode<PlanRecord>(result, 'servicePlans');
};

export const loadPackage = async (client: Client, id: string): Promise<PackageRecord | null> => {
  const result = await client.query({
    pricePackages: { __args: { filter: { id: { eq: id } }, first: 1 }, edges: { node: PACKAGE } },
  });

  return packageWithMoney(firstNode<PackageRecord>(result, 'pricePackages'));
};

/** For the app and the owner only: the Agent role cannot read teams. */
export const loadTeam = async (client: Client, id: string): Promise<(Named & { platformId?: string | null }) | null> => {
  const result = await client.query({
    teams: { __args: { filter: { id: { eq: id } }, first: 1 }, edges: { node: { id: true, name: true, platformId: true } } },
  });

  return firstNode<Named & { platformId?: string | null }>(result, 'teams');
};

/**
 * A member's employee rows — one per team they sell for — without their teams:
 * safe on an agent's path (the Agent role reads employees, not teams).
 */
export const findEmployeesOfMember = async (
  client: Client,
  workspaceMemberId: string,
): Promise<Omit<EmployeeRecord, 'team'>[]> => {
  const result = await client.query({
    employees: {
      __args: { filter: { workspaceMemberId: { eq: workspaceMemberId } }, first: 20 },
      edges: { node: EMPLOYEE_ROW },
    },
  });

  return nodes<Omit<EmployeeRecord, 'team'>>(result, 'employees');
};

/** The same rows with their teams and the teams' platforms, to pick who sold (handlers/sellers.ts). App only. */
export const findSaleEmployees = async (client: Client, workspaceMemberId: string): Promise<EmployeeRecord[]> => {
  const result = await client.query({
    employees: {
      __args: { filter: { workspaceMemberId: { eq: workspaceMemberId } }, first: 20 },
      edges: { node: EMPLOYEE },
    },
  });

  return nodes<EmployeeRecord>(result, 'employees');
};

export const listActiveEmployees = async (client: Client, teamId: string): Promise<EmployeeRecord[]> => {
  const result = await client.query({
    employees: {
      __args: {
        filter: { and: [{ teamId: { eq: teamId } }, { isActive: { eq: true } }] },
        first: 200,
        orderBy: [{ name: 'AscNullsLast' }],
      },
      edges: { node: EMPLOYEE },
    },
  });

  return nodes<EmployeeRecord>(result, 'employees');
};

export const findCommissionByPayment = async (
  client: Client,
  paymentId: string,
): Promise<CommissionRecord | null> => {
  const result = await client.query({
    commissions: {
      __args: { filter: { paymentId: { eq: paymentId } }, first: 1 },
      edges: {
        node: {
          id: true,
          name: true,
          status: true,
          paymentMethod: true,
          employeeId: true,
          teamId: true,
          amount: { amountMicros: true, currencyCode: true },
        },
      },
    },
  });

  return withMoney(firstNode<CommissionRecord>(result, 'commissions'));
};

export const listPendingCommissions = async (
  client: Client,
  teamId: string,
): Promise<CommissionRecord[]> => {
  const result = await client.query({
    commissions: {
      __args: {
        filter: { and: [{ teamId: { eq: teamId } }, { status: { eq: 'PENDING' } }] },
        first: 500,
      },
      edges: {
        node: {
          id: true,
          name: true,
          status: true,
          employeeId: true,
          teamId: true,
          paymentId: true,
          amount: { amountMicros: true, currencyCode: true },
        },
      },
    },
  });

  return nodes<CommissionRecord>(result, 'commissions').map(
    (row) => withMoney(row) as CommissionRecord,
  );
};
