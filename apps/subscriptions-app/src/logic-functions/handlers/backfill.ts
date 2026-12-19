import { asMethod } from './methods';
import { recomputePaymentNet } from './payment-net';
import { recomputePersonTotals } from './person-totals';
import type { Client } from './records';

// Maintenance: one-off fills after an update, pressed by an administrator from
// the settings. Each one is idempotent — what is done is skipped — and goes in
// pages, because every update is an event and Twenty queues a limited number of
// jobs per minute for an app.

const PAGE = 100;
/** Enough for this business in one press; the result says how many are left. */
const MAX_PER_PRESS = 1000;

type Connection<T> = {
  edges?: { node: T }[] | null;
  totalCount?: number | null;
  pageInfo?: { hasNextPage?: boolean | null; endCursor?: string | null } | null;
};

export type BackfillMethodsResult = {
  ok: true;
  /** Commissions that now show the method of their payment. */
  updated: number;
  /** Commissions whose payment has no method either: nothing to copy. */
  withoutMethod: number;
  /** Still without a method after this press, beyond the cap. */
  remaining: number;
};

/**
 * The commissions born before `paymentMethod` existed get the method of their
 * payment, so "Pending by method" can place them. Only that field: the rule
 * "only some methods earn a commission" applies from now on, and nothing is
 * voided here — that stays the owner's decision, commission by commission.
 */
export const backfillCommissionMethods = async (client: Client): Promise<BackfillMethodsResult> => {
  let after: string | null = null;
  let updated = 0;
  let withoutMethod = 0;
  let seen = 0;
  let total = 0;

  for (;;) {
    // Typed by hand: the cursor makes each page depend on the one before, and
    // TypeScript gives up inferring a loop that feeds itself.
    const result: unknown = await client.query({
      commissions: {
        __args: {
          filter: { and: [{ paymentMethod: { is: 'NULL' } }, { paymentId: { is: 'NOT_NULL' } }] },
          first: PAGE,
          ...(after ? { after } : {}),
        },
        totalCount: true,
        pageInfo: { hasNextPage: true, endCursor: true },
        edges: { node: { id: true, paymentId: true } },
      },
    });
    const page: Connection<{ id: string; paymentId: string | null }> | undefined = (
      result as { commissions?: Connection<{ id: string; paymentId: string | null }> }
    ).commissions;
    const rows: { id: string; paymentId: string | null }[] = (page?.edges ?? []).map((edge) => edge.node);

    if (after === null) total = page?.totalCount ?? rows.length;
    if (rows.length === 0) break;

    const paymentIds: string[] = [...new Set(rows.map((row) => row.paymentId).filter((id): id is string => !!id))];
    const payments: unknown = await client.query({
      payments: {
        __args: { filter: { id: { in: paymentIds } }, first: PAGE },
        edges: { node: { id: true, method: true } },
      },
    });
    const methodOf = new Map(
      ((payments as { payments?: Connection<{ id: string; method: string | null }> }).payments?.edges ?? []).map(
        ({ node }) => [node.id, asMethod(node.method)] as const,
      ),
    );

    for (const row of rows) {
      const method = row.paymentId ? methodOf.get(row.paymentId) ?? null : null;

      seen += 1;

      if (!method) {
        withoutMethod += 1;
        continue;
      }

      await client.mutation({
        updateCommission: { __args: { id: row.id, data: { paymentMethod: method } }, id: true },
      });
      updated += 1;
    }

    // The rows just filled leave the filter, so the cursor only moves past the
    // ones left without a method.
    const next: string | null = page?.pageInfo?.hasNextPage ? (page.pageInfo.endCursor ?? null) : null;

    if (!next || seen >= MAX_PER_PRESS) break;

    after = next;
  }

  return { ok: true, updated, withoutMethod, remaining: Math.max(0, total - updated - withoutMethod) };
};

export type BackfillMoneyResult = {
  ok: true;
  /** Payments whose commission, business amount, platform or customer were filled or corrected. */
  payments: number;
  /** Commissions that got the platform of their payment. */
  commissions: number;
  /** Customers whose totals were filled or corrected. */
  customers: number;
  /** Payments looked at in this press; more than the cap means press again. */
  seen: number;
};

/**
 * The payments born before `commissionAmount`, `businessAmount`, `platform` and
 * `person` existed get them, and so do the commissions' platforms and the
 * customers' totals: the "Business keeps" charts, the totals and the "Payments"
 * tables of a customer start from the whole history, not from today. Every write happens only if something changed
 * (payment-net.ts, person-totals.ts), so a second press writes nothing.
 */
export const backfillMoney = async (client: Client, currencyCode = 'USD'): Promise<BackfillMoneyResult> => {
  let after: string | null = null;
  let seen = 0;
  let payments = 0;

  for (;;) {
    const result: unknown = await client.query({
      payments: {
        __args: { first: PAGE, ...(after ? { after } : {}) },
        pageInfo: { hasNextPage: true, endCursor: true },
        edges: { node: { id: true } },
      },
    });
    const page: Connection<{ id: string }> | undefined = (result as { payments?: Connection<{ id: string }> }).payments;
    const rows: { id: string }[] = (page?.edges ?? []).map((edge) => edge.node);

    for (const row of rows) {
      const outcome = await recomputePaymentNet(client, row.id);

      seen += 1;
      if (outcome.changed.length > 0) payments += 1;
    }

    const next: string | null = page?.pageInfo?.hasNextPage ? (page.pageInfo.endCursor ?? null) : null;

    if (!next || seen >= MAX_PER_PRESS) break;

    after = next;
  }

  // The commissions follow their payment, which now carries the platform.
  const orphans: unknown = await client.query({
    commissions: {
      __args: { filter: { and: [{ platformId: { is: 'NULL' } }, { paymentId: { is: 'NOT_NULL' } }] }, first: MAX_PER_PRESS },
      edges: { node: { id: true, payment: { platformId: true } } },
    },
  });
  let commissions = 0;

  for (const { node } of (orphans as { commissions?: Connection<{ id: string; payment?: { platformId?: string | null } | null }> }).commissions?.edges ?? []) {
    const platformId = node.payment?.platformId ?? null;

    if (!platformId) continue;

    await client.mutation({ updateCommission: { __args: { id: node.id, data: { platformId } }, id: true } });
    commissions += 1;
  }

  // The customers with a subscription: their totals follow their payments.
  const owners: unknown = await client.query({
    subscriptions: { __args: { filter: { personId: { is: 'NOT_NULL' } }, first: MAX_PER_PRESS }, edges: { node: { personId: true } } },
  });
  const personIds = [
    ...new Set(
      ((owners as { subscriptions?: Connection<{ personId: string | null }> }).subscriptions?.edges ?? [])
        .map(({ node }) => node.personId)
        .filter((id): id is string => !!id),
    ),
  ];
  let customers = 0;

  for (const personId of personIds) {
    const outcome = await recomputePersonTotals(client, personId, currencyCode);

    if (outcome.changed.length > 0) customers += 1;
  }

  return { ok: true, payments, commissions, customers, seen };
};
