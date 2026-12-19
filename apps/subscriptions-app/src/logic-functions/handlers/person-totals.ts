import { type Money, type MoneyWrite, moneyWrite, readMoney } from './money';
import type { Client } from './records';

// What a customer has paid, what it left as commission and what the business
// kept: the three totals on the person, for the owner and the admin (the Agent
// role cannot read them).
//
// The sum of the customer's CONFIRMED payments, through their subscriptions,
// of the three amounts each payment already carries (payment-net.ts). Stored,
// because Twenty has no rollup field and a chart on a record page cannot be
// limited to that record. Kept by `sync-person-totals` whenever a payment of
// theirs changes, and by the Maintenance button for the history.
//
// A customer with no confirmed payment has no totals — empty, not $0: the
// block on their page only shows up when there is something to add up.
//
// One currency per total (#230): a field holds one amount, and adding euros to
// dollars gave a figure in neither. The business's currency when the customer
// paid in it, else the currency of their first payment; payments in any other
// currency are left out rather than added as if they were the same money.

export type PersonTotals = { revenueTotal: Money | null; commissionTotal: Money | null; businessTotal: Money | null };

type PaymentMoney = { amount: Money | null; commissionAmount: Money | null; businessAmount: Money | null };

const PAGE = 200;

/** The payment fields whose change moves its customer's totals. */
const MOVES_TOTALS = ['amount', 'status', 'commissionAmount', 'businessAmount', 'subscriptionId', 'subscription'];

/**
 * Whether a payment event moves its customer's totals. Only an update is judged
 * by its fields: a deletion and a restore carry `updatedFields` too (`deletedAt`,
 * measured on 2.41) and move the whole payment in or out of the totals.
 */
export const eventMovesTotals = (eventName: string, updatedFields: string[] | undefined): boolean =>
  !eventName.endsWith('.updated') || !updatedFields || updatedFields.some((field) => MOVES_TOTALS.includes(field));

/** Adds up the confirmed payments of one currency; null everywhere when there are none. */
export const totalsOf = (payments: PaymentMoney[], currencyCode: string): PersonTotals => {
  const paid = payments.filter((payment) => payment.amount);

  if (paid.length === 0) return { revenueTotal: null, commissionTotal: null, businessTotal: null };

  const currency = paid.some((payment) => payment.amount?.currencyCode === currencyCode)
    ? currencyCode
    : (paid[0].amount?.currencyCode ?? currencyCode);
  const counted = paid.filter((payment) => payment.amount?.currencyCode === currency);
  const sum = (pick: (payment: PaymentMoney) => Money | null): Money => ({
    amountMicros: counted.reduce((total, payment) => total + (pick(payment)?.amountMicros ?? 0), 0),
    currencyCode: currency,
  });

  return {
    revenueTotal: sum((payment) => payment.amount),
    commissionTotal: sum((payment) => payment.commissionAmount),
    businessTotal: sum((payment) => payment.businessAmount),
  };
};

const sameMoney = (a: Money | null, b: Money | null): boolean =>
  a === b || (!!a && !!b && a.amountMicros === b.amountMicros && a.currencyCode === b.currencyCode);

/** Only what changed; a total that must go back to empty is written emptied (money.ts). */
export const totalsChanges = (current: PersonTotals, next: PersonTotals): Partial<Record<keyof PersonTotals, MoneyWrite>> => {
  const changes: Partial<Record<keyof PersonTotals, MoneyWrite>> = {};

  for (const key of ['revenueTotal', 'commissionTotal', 'businessTotal'] as const) {
    if (!sameMoney(current[key], next[key])) changes[key] = moneyWrite(next[key], current[key]);
  }

  return changes;
};

type Edges<T> = { edges?: { node: T }[] | null } | null | undefined;

const nodesOf = <T>(result: unknown, key: string): T[] =>
  ((result as Record<string, Edges<T>>)?.[key]?.edges ?? []).map((edge) => edge.node);

const MONEY = { amountMicros: true, currencyCode: true } as const;

export type RecomputeTotalsResult = { ok: true; personId: string; changed: string[] };

/**
 * Brings a customer's three totals up to date. For the app only: it reads and
 * writes fields the Agent role cannot see.
 */
export const recomputePersonTotals = async (
  client: Client,
  personId: string,
  currencyCode = 'USD',
): Promise<RecomputeTotalsResult> => {
  const [personResult, subscriptionResult] = await Promise.all([
    client.query({
      people: {
        __args: { filter: { id: { eq: personId } }, first: 1 },
        edges: { node: { id: true, revenueTotal: MONEY, commissionTotal: MONEY, businessTotal: MONEY } },
      },
    }),
    client.query({
      subscriptions: { __args: { filter: { personId: { eq: personId } }, first: PAGE }, edges: { node: { id: true } } },
    }),
  ]);
  const person = nodesOf<{ revenueTotal?: unknown; commissionTotal?: unknown; businessTotal?: unknown }>(personResult, 'people')[0];

  if (!person) return { ok: true, personId, changed: [] };

  const subscriptionIds = nodesOf<{ id: string }>(subscriptionResult, 'subscriptions').map((row) => row.id);
  const payments =
    subscriptionIds.length === 0
      ? []
      : nodesOf<{ amount?: unknown; commissionAmount?: unknown; businessAmount?: unknown }>(
          await client.query({
            payments: {
              __args: {
                filter: { and: [{ subscriptionId: { in: subscriptionIds } }, { status: { eq: 'CONFIRMED' } }] },
                first: PAGE,
              },
              edges: { node: { id: true, amount: MONEY, commissionAmount: MONEY, businessAmount: MONEY } },
            },
          }),
          'payments',
        ).map((row) => ({
          amount: readMoney(row.amount),
          commissionAmount: readMoney(row.commissionAmount),
          businessAmount: readMoney(row.businessAmount),
        }));

  const current: PersonTotals = {
    revenueTotal: readMoney(person.revenueTotal),
    commissionTotal: readMoney(person.commissionTotal),
    businessTotal: readMoney(person.businessTotal),
  };
  const changes = totalsChanges(current, totalsOf(payments, currencyCode));

  if (Object.keys(changes).length === 0) return { ok: true, personId, changed: [] };

  await client.mutation({ updatePerson: { __args: { id: personId, data: changes }, id: true } });

  return { ok: true, personId, changed: Object.keys(changes) };
};

/** The person behind a subscription, to know whose totals a payment moves. */
export const personOfSubscription = async (client: Client, subscriptionId: string | null | undefined): Promise<string | null> => {
  if (!subscriptionId) return null;

  const result = await client.query({
    subscriptions: { __args: { filter: { id: { eq: subscriptionId } }, first: 1 }, edges: { node: { personId: true } } },
  });

  return nodesOf<{ personId: string | null }>(result, 'subscriptions')[0]?.personId ?? null;
};
