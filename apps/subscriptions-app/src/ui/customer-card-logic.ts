import { type Stage } from 'src/logic-functions/handlers/stages';
import { type RenewalCandidate, subscriptionToRenew } from 'src/logic-functions/handlers/renewal';
import { type Money, formatMoney } from 'src/ui/forms-logic';

// What the customer's details on the conversation page show, kept out of the
// component so node can test it. Since 2026-09-27 they are an ordered list on
// top of Chat's "Customer" tab, above the customer's subscriptions, payments
// and conversations; until then they were a card with buttons on top of the
// conversation's fields. The actions are commands of the page now: New payment
// and New service pinned next to the heart, Quote and Follow up in ⋯.

/**
 * The rows of the details, always in this order so the agent finds each one in
 * the same place: a missing value shows as a dash, not as a gap. The lost
 * reason only for a lost customer, where it is the one thing that explains them.
 */
export type DetailRow =
  | 'name'
  | 'stage'
  | 'phone'
  | 'email'
  | 'platform'
  | 'priceTier'
  | 'customerSince'
  | 'quote'
  | 'subscription'
  | 'lostReason';

const ROWS: DetailRow[] = ['name', 'stage', 'phone', 'email', 'platform', 'priceTier', 'customerSince', 'quote', 'subscription'];

export const customerRows = (stage: Stage | null): DetailRow[] => (stage === 'LOST' ? [...ROWS, 'lostReason'] : ROWS);

/**
 * A day as Twenty writes it in a record's fields: the month first, «sept 11,
 * 2026». The details look like Twenty's own key–value list, so the date looks
 * like its dates too. The month is the viewer's language's short name, without
 * the dot some languages put after it. None without a day.
 */
export const monthFirstDate = (day: string | null | undefined, locale?: string | null): string | null => {
  if (!day) return null;

  const date = new Date(`${day.slice(0, 10)}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) return null;

  const month = new Intl.DateTimeFormat(locale ?? undefined, { month: 'short', timeZone: 'UTC' }).format(date).replace('.', '');

  return `${month} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
};

/** The next step to show: one per stage, and one for a person not in the funnel yet. */
export type NextStep = Stage | 'NONE';

export const nextStepOf = (stage: Stage | null): NextStep => stage ?? 'NONE';

/**
 * The quote, once: the package — its name already says its price — and the
 * amount only when it is not that price. It read «1 month · $15 · 15 USD» (#237).
 */
export const quoteLine = (packageName: string | null, packagePrice: Money | null, amount: Money | null): string => {
  const samePrice =
    !!packagePrice && !!amount && packagePrice.amountMicros === amount.amountMicros && packagePrice.currencyCode === amount.currencyCode;

  return [packageName, samePrice && packageName ? null : formatMoney(amount)].filter(Boolean).join(' · ');
};

/** A subscription as the details read it: live or lapsed, trial or paid. */
export type CardSubscription = RenewalCandidate & { isTrial: boolean };

/** The one subscription line of the details, or none. */
export type SubscriptionLine = { kind: 'trial' | 'renewal'; expiresAt: string | null; ended: boolean } | null;

/**
 * Which subscription the details talk about. A customer on trial: their live
 * trial, which is what the agent has to act on before it ends. Anyone else:
 * the paid one that renews first, else the one that lapsed last — the same one
 * a payment would renew (handlers/renewal.ts).
 */
export const subscriptionLineOf = (stage: Stage | null, subscriptions: CardSubscription[]): SubscriptionLine => {
  if (stage === 'TRIAL') {
    const trial = subscriptions
      .filter((row) => row.isTrial && row.status === 'ACTIVE')
      .sort((a, b) => (a.expiresAt ?? '9999').localeCompare(b.expiresAt ?? '9999'))[0];

    if (trial) return { kind: 'trial', expiresAt: trial.expiresAt, ended: false };
  }

  const renewal = subscriptionToRenew(subscriptions.filter((row) => !row.isTrial));

  return renewal ? { kind: 'renewal', expiresAt: renewal.expiresAt, ended: renewal.expired } : null;
};
