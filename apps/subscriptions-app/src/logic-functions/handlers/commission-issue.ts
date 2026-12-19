import type { Client } from './records';

// WHY A SALE HAS NO COMMISSION (#226)
//
// A confirmed payment whose method earns a commission and that got none — or
// got one that no team payout will ever include — used to leave one trace: a
// red step inside a green run of "Payment received", which nobody opens. The
// payment now says why, in `commissionIssue`, and the owner finds every one in
// the view "Sales without commission" and on Home, under "This month".
//
//   · NO_EMPLOYEE: nobody to give the sale to. The payment has no "Registered
//     by", and neither whoever set it off nor whoever created it has an
//     Employee: the owner, a member who just joined, an API key.
//   · SEVERAL_TEAMS: the seller is in several teams and none of them sells for
//     the platform of the subscription.
//   · NO_TEAM: the commission exists, but its employee had no team, so no "Pay
//     team commissions" will ever include it.
//
// WHO WRITES IT
// The accrual, for the first two: it is the only one that knows why it could
// not register the commission (accrue-commission.ts). `sync-payment-net`, for
// what the payment's commission says: a commission born, given a team or
// voided settles the question, whoever made it (payment-net.ts).
//
// HOW IT GOES AWAY
// Setting "Registered by" registers the commission again, in that employee's
// name and not in the name of whoever sets it (commission-follow-method). Or
// the owner empties the field: "this sale earns none".

export type CommissionIssue = 'NO_EMPLOYEE' | 'SEVERAL_TEAMS' | 'NO_TEAM';

const ISSUES: readonly string[] = ['NO_EMPLOYEE', 'SEVERAL_TEAMS', 'NO_TEAM'];

export const asCommissionIssue = (value: unknown): CommissionIssue | null =>
  typeof value === 'string' && ISSUES.includes(value) ? (value as CommissionIssue) : null;

/**
 * What a payment's commission says about the sale. `undefined` when it has
 * none: only the accrual knows why, and it has said so already.
 */
export const issueFromCommission = (
  paymentStatus: string | null,
  commission: { status: string | null; teamId?: string | null } | null,
): CommissionIssue | null | undefined => {
  // A refund, or a payment that has not come in, owes nobody a commission.
  if (paymentStatus !== 'CONFIRMED') return null;
  if (!commission) return undefined;

  return commission.status === 'PENDING' && !commission.teamId ? 'NO_TEAM' : null;
};

/**
 * Writes the issue only when it changed: the write would otherwise bring an
 * event of its own back for nothing. As the app — the field is read-only for
 * the Agent role.
 */
export const recordCommissionIssue = async (client: Client, paymentId: string, issue: CommissionIssue | null): Promise<boolean> => {
  const result = await client.query({
    payments: { __args: { filter: { id: { eq: paymentId } }, first: 1 }, edges: { node: { commissionIssue: true } } },
  });
  const node = (result as { payments?: { edges?: { node: { commissionIssue?: unknown } }[] } }).payments?.edges?.[0]?.node;

  if (!node || asCommissionIssue(node.commissionIssue) === issue) return false;

  await client.mutation({ updatePayment: { __args: { id: paymentId, data: { commissionIssue: issue } }, id: true } });

  return true;
};
