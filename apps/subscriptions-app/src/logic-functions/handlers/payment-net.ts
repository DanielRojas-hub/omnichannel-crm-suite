import { type CommissionIssue, asCommissionIssue, issueFromCommission } from './commission-issue';
import { type Money, moneyWrite, readMoney } from './money';
import type { Client } from './records';

// What each payment left as commission, and what the business keeps.
//
// Stored on the payment (`commissionAmount`, `businessAmount`) because a
// dashboard widget sums one field of one object and Twenty has no computed
// field: "revenue minus commissions" cannot be a chart otherwise. The payment
// also gets its subscription's platform, so the same charts can be split by
// platform — the company, for this business. And its subscription's customer
// (`person`, 2026-09-26): a record page reaches two relations deep, and that is
// how the Chat conversation page and the person page list a customer's
// payments.
//
// WHO KEEPS IT UP TO DATE
// `sync-payment-net` (a change of amount, status, subscription, or the payment
// being applied), `sync-payment-net-from-commission` (a commission born,
// voided, paid or deleted), `sync-payment-net-on-create` (a payment born
// already applied, which no update reaches: #230) and `sync-payments-person`
// (a subscription that changes customer: its payments follow, through
// `recomputePaymentsOfSubscription`). All run as the app: an agent who edits a payment
// cannot read these fields, which are hidden from the Agent role. Every write
// happens only when something changed, so the events a write emits come back
// as no-ops.
//
// THE RULE
//   · commission: the payment's commission when it is PENDING or PAID; a VOID
//     one is a mistake and counts as 0; no commission is 0.
//   · business: amount − commission, for a CONFIRMED payment only. A pending
//     payment has not come in and a refunded one went back: they keep nothing,
//     and the field stays empty rather than claiming a 0 that looks like a sale.
//
// And what the commission says about the sale (`commissionIssue`,
// commission-issue.ts): one born, given a team or voided settles why the sale
// had none, whoever made it. With no commission the field is left alone: only
// the accrual knows why.

export type PaymentMoneyRow = {
  id: string;
  status: string | null;
  amount: Money | null;
  commissionAmount: Money | null;
  businessAmount: Money | null;
  platformId: string | null;
  /** The customer, copied from the subscription. Optional: older callers and fixtures do not carry it. */
  personId?: string | null;
  subscriptionId: string | null;
  commissionIssue?: CommissionIssue | null;
};

export type CommissionMoneyRow = { status: string | null; amount: Money | null; teamId?: string | null };

export type Net = { commissionAmount: Money | null; businessAmount: Money | null };

const EARNS = ['PENDING', 'PAID'];

export const netOf = (payment: Pick<PaymentMoneyRow, 'status' | 'amount'>, commission: CommissionMoneyRow | null): Net => {
  if (!payment.amount) return { commissionAmount: null, businessAmount: null };

  const currencyCode = payment.amount.currencyCode;
  const commissionMicros = commission && EARNS.includes(commission.status ?? '') ? (commission.amount?.amountMicros ?? 0) : 0;

  return {
    commissionAmount: { amountMicros: commissionMicros, currencyCode },
    businessAmount:
      payment.status === 'CONFIRMED' ? { amountMicros: payment.amount.amountMicros - commissionMicros, currencyCode } : null,
  };
};

const sameMoney = (a: Money | null, b: Money | null): boolean =>
  a === b || (!!a && !!b && a.amountMicros === b.amountMicros && a.currencyCode === b.currencyCode);

/**
 * Only what changed, so a write that brings nothing new is not made (and emits no event).
 *
 * `personId: undefined` means "leave it": the subscription could not be read (a
 * trashed one, say), and the payment keeps the customer it had, as it keeps its
 * platform. `null` means the payment has no subscription, so no customer.
 */
export const netChanges = (
  current: PaymentMoneyRow,
  next: Net & { platformId: string | null; personId?: string | null; commissionIssue?: CommissionIssue | null },
): Record<string, unknown> => {
  const changes: Record<string, unknown> = {};

  if (!sameMoney(current.commissionAmount, next.commissionAmount)) {
    changes.commissionAmount = moneyWrite(next.commissionAmount, current.commissionAmount);
  }
  if (!sameMoney(current.businessAmount, next.businessAmount)) {
    changes.businessAmount = moneyWrite(next.businessAmount, current.businessAmount);
  }
  if (next.platformId && current.platformId !== next.platformId) changes.platformId = next.platformId;
  if (next.personId !== undefined && (current.personId ?? null) !== next.personId) changes.personId = next.personId;
  if (next.commissionIssue !== undefined && (current.commissionIssue ?? null) !== next.commissionIssue) {
    changes.commissionIssue = next.commissionIssue;
  }

  return changes;
};

const firstNode = <T>(result: unknown, key: string): T | null =>
  ((result as Record<string, { edges?: { node: unknown }[] }>)?.[key]?.edges?.[0]?.node as T) ?? null;

/**
 * The payment's money, for the app only: it selects the fields the Agent role
 * cannot read, so no loader behind an agent's action may use it (records.ts).
 */
export const loadPaymentMoney = async (client: Client, id: string): Promise<PaymentMoneyRow | null> => {
  const result = await client.query({
    payments: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: {
        node: {
          id: true,
          status: true,
          amount: { amountMicros: true, currencyCode: true },
          commissionAmount: { amountMicros: true, currencyCode: true },
          businessAmount: { amountMicros: true, currencyCode: true },
          platformId: true,
          personId: true,
          subscriptionId: true,
          commissionIssue: true,
        },
      },
    },
  });
  const node = firstNode<PaymentMoneyRow>(result, 'payments');

  return node
    ? {
        ...node,
        amount: readMoney(node.amount),
        commissionAmount: readMoney(node.commissionAmount),
        businessAmount: readMoney(node.businessAmount),
        commissionIssue: asCommissionIssue(node.commissionIssue),
      }
    : null;
};

const loadCommissionOf = async (client: Client, paymentId: string): Promise<CommissionMoneyRow | null> => {
  const result = await client.query({
    commissions: {
      __args: { filter: { paymentId: { eq: paymentId } }, first: 1 },
      edges: { node: { status: true, teamId: true, amount: { amountMicros: true, currencyCode: true } } },
    },
  });
  const node = firstNode<CommissionMoneyRow>(result, 'commissions');

  return node ? { ...node, amount: readMoney(node.amount) } : null;
};

type SubscriptionOwner = { platformId: string | null; personId: string | null | undefined };

/**
 * The platform and the customer of a payment's subscription, in one query. No
 * subscription: no customer. A subscription that cannot be read: the customer
 * stays as it is (`undefined`), and so does the platform.
 */
const ownerOfSubscription = async (client: Client, subscriptionId: string | null): Promise<SubscriptionOwner> => {
  if (!subscriptionId) return { platformId: null, personId: null };

  const result = await client.query({
    subscriptions: {
      __args: { filter: { id: { eq: subscriptionId } }, first: 1 },
      edges: { node: { platformId: true, personId: true } },
    },
  });
  const node = firstNode<{ platformId: string | null; personId: string | null }>(result, 'subscriptions');

  return node ? { platformId: node.platformId ?? null, personId: node.personId ?? null } : { platformId: null, personId: undefined };
};

export type RecomputeResult = { ok: boolean; paymentId: string; changed: string[]; skipped?: string };

/** Brings a payment's commission, business amount, platform, customer and commission issue up to date. */
export const recomputePaymentNet = async (client: Client, paymentId: string): Promise<RecomputeResult> => {
  const payment = await loadPaymentMoney(client, paymentId);

  if (!payment) return { ok: true, paymentId, changed: [], skipped: 'payment not found' };

  const [commission, owner] = await Promise.all([
    loadCommissionOf(client, paymentId),
    ownerOfSubscription(client, payment.subscriptionId),
  ]);
  const changes = netChanges(payment, {
    ...netOf(payment, commission),
    platformId: owner.platformId,
    personId: owner.personId,
    commissionIssue: issueFromCommission(payment.status, commission),
  });

  if (Object.keys(changes).length === 0) return { ok: true, paymentId, changed: [] };

  await client.mutation({ updatePayment: { __args: { id: paymentId, data: changes }, id: true } });

  return { ok: true, paymentId, changed: Object.keys(changes) };
};

const PAGE = 100;

type PaymentsPage = {
  payments?: {
    edges?: { node: { id: string } }[] | null;
    pageInfo?: { hasNextPage?: boolean | null; endCursor?: string | null } | null;
  };
};

export type SubscriptionPaymentsResult = { ok: boolean; subscriptionId: string; payments: number; changed: number };

/**
 * Every payment of a subscription, recomputed: what `sync-payments-person` runs
 * when the subscription changes customer. Payment by payment through
 * `recomputePaymentNet`, so there is still one writer of these fields.
 */
export const recomputePaymentsOfSubscription = async (client: Client, subscriptionId: string): Promise<SubscriptionPaymentsResult> => {
  let after: string | null = null;
  let payments = 0;
  let changed = 0;

  for (;;) {
    // Typed by hand: each page depends on the cursor of the one before.
    const result: unknown = await client.query({
      payments: {
        __args: { filter: { subscriptionId: { eq: subscriptionId } }, first: PAGE, ...(after ? { after } : {}) },
        pageInfo: { hasNextPage: true, endCursor: true },
        edges: { node: { id: true } },
      },
    });
    const page: PaymentsPage['payments'] = (result as PaymentsPage).payments;

    for (const edge of page?.edges ?? []) {
      const outcome = await recomputePaymentNet(client, edge.node.id);

      payments += 1;
      if (outcome.changed.length > 0) changed += 1;
    }

    const next: string | null = page?.pageInfo?.hasNextPage ? (page.pageInfo.endCursor ?? null) : null;

    if (!next) break;

    after = next;
  }

  return { ok: true, subscriptionId, payments, changed };
};
