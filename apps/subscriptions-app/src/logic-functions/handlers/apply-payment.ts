import { asDurationUnit, dayOf, extendExpiry, formatDuration } from './dates';
import { formatAmount, formatMoney } from './money';
import { paymentName, personName } from './names';
import { moveAfterPayment } from './funnel';
import { type Client, type PaymentRecord, loadPayment } from './records';

// "Apply payment to subscription": the step that turns money into time.
//
// Idempotent by `appliedAt`: the workflow engine retries a failed run from the
// step that failed, and a retried apply must not add the months twice. The
// same field makes the action safe to relaunch by hand from its HTTP route.
//
// Idempotent even against itself: the field is claimed with a filtered update
// (`appliedAt IS NULL`) before the subscription is extended, so two runs
// racing over the same payment — which is possible now that the workflow also
// fires on edits — cannot both add the time.
//
// Only a CONFIRMED payment counts. A PENDING one (announced, not seen on the
// account yet) is skipped without error so the workflow run stays green and
// can be re-run when the payment is confirmed.
//
// And only on a subscription that can take it (#224). A cancelled one is not
// brought back by a payment: it went from CANCELLED to ACTIVE, and whoever
// cancelled it never knew. Nor is a blocked customer's extended: «do not serve
// this customer» held on their page and nowhere else. The forms refuse both
// (onboard.ts); this is for a payment that comes in some other way — the
// Payments table, the API. Skipped as well, not failed: the payment stays
// unapplied, earns no commission, and goes in if it is edited once the
// subscription or the customer can take it.

export type ApplyPaymentResult = {
  ok: boolean;
  error?: string;
  applied: boolean;
  alreadyApplied: boolean;
  skipped?: string;
  warning?: string | null;
  paymentId: string;
  subscriptionId: string | null;
  personId: string | null;
  customerName: string;
  serviceName: string;
  platformName: string;
  /** What the customer paid, as `55` and as `$55`. */
  amount: string;
  amountFormatted: string;
  expiresAt: string | null;
  /** `expiresAt` as a plain `YYYY-MM-DD`, for messages. */
  expiresOn: string;
  /** What the package added: `2` and `HOUR`, or `12` and `MONTH`; `durationText` says it in words. */
  durationAdded: number;
  durationUnit: string;
  durationText: string;
  /** Kept for older workflows: the months added, 0 when the unit is not months. */
  monthsAdded: number;
  extendedFromCurrent: boolean;
  /** The payment was free: the subscription is a trial. */
  isTrial: boolean;
  /** True when this payment made them a customer: a prospect, a former customer or a lost lead paid (a renewal does not count). */
  becameCustomer: boolean;
};

const summarize = (payment: PaymentRecord) => {
  const subscription = payment.subscription;

  return {
    paymentId: payment.id,
    subscriptionId: subscription?.id ?? null,
    personId: subscription?.personId ?? subscription?.person?.id ?? null,
    customerName: personName(subscription?.person),
    serviceName: subscription?.service?.name ?? '',
    platformName: subscription?.platform?.name ?? '',
    amount: formatAmount(payment.amount),
    amountFormatted: formatMoney(payment.amount),
  };
};

const failure = (paymentId: string, error: string): ApplyPaymentResult => ({
  ok: false,
  error,
  applied: false,
  alreadyApplied: false,
  paymentId,
  subscriptionId: null,
  personId: null,
  customerName: '',
  serviceName: '',
  platformName: '',
  amount: '',
  amountFormatted: '',
  expiresAt: null,
  expiresOn: '',
  durationAdded: 0,
  durationUnit: 'MONTH',
  durationText: '',
  monthsAdded: 0,
  extendedFromCurrent: false,
  isTrial: false,
  becameCustomer: false,
});

/** A payment left as it is, and why: the run stays green, nothing is added, and it can go in later. */
const skipped = (payment: PaymentRecord, reason: string): ApplyPaymentResult => ({
  ok: true,
  applied: false,
  alreadyApplied: false,
  skipped: reason,
  ...summarize(payment),
  expiresAt: payment.subscription?.expiresAt ?? null,
  expiresOn: dayOf(payment.subscription?.expiresAt),
  durationAdded: 0,
  durationUnit: 'MONTH',
  durationText: '',
  monthsAdded: 0,
  extendedFromCurrent: false,
  isTrial: payment.subscription?.isTrial === true,
  becameCustomer: false,
});

/**
 * The answer for a payment somebody else already applied — the early exit and
 * the lost race say exactly the same thing, so they say it in one place.
 */
const alreadyApplied = (payment: PaymentRecord): ApplyPaymentResult => ({
  ok: true,
  applied: false,
  alreadyApplied: true,
  ...summarize(payment),
  expiresAt: payment.extendedUntil ?? payment.subscription?.expiresAt ?? null,
  expiresOn: dayOf(payment.extendedUntil ?? payment.subscription?.expiresAt),
  durationAdded: 0,
  durationUnit: 'MONTH',
  durationText: '',
  monthsAdded: 0,
  extendedFromCurrent: false,
  isTrial: payment.subscription?.isTrial === true,
  becameCustomer: false,
});

export const applyPayment = async (
  client: Client,
  {
    paymentId,
    expiryReminderDays = 3,
    graceDays = 7,
    now = new Date().toISOString(),
  }: { paymentId: string; expiryReminderDays?: number; graceDays?: number; now?: string },
): Promise<ApplyPaymentResult> => {
  const payment = await loadPayment(client, paymentId);

  if (!payment) return failure(paymentId, `Payment ${paymentId} not found`);

  const summary = summarize(payment);

  if (payment.appliedAt) return alreadyApplied(payment);

  if (payment.status !== 'CONFIRMED') {
    return skipped(payment, `payment is ${payment.status ?? 'without status'}, only CONFIRMED payments extend a subscription`);
  }

  const subscription = payment.subscription;

  if (!subscription) return failure(paymentId, 'The payment has no subscription');
  if (subscription.status === 'CANCELLED') {
    return skipped(payment, 'the subscription is cancelled: a payment does not bring it back, it takes a new subscription');
  }
  if (subscription.person?.customerStatus === 'BLOCKED') {
    return skipped(payment, 'the customer is blocked: a payment does not extend their service');
  }

  const pricePackage = payment.pricePackage;

  if (!pricePackage) return failure(paymentId, 'The payment has no package, so there is nothing to add');

  const amount = (pricePackage.duration ?? 0) + (pricePackage.bonus ?? 0);
  const unit = asDurationUnit(pricePackage.durationUnit);

  if (amount <= 0) return failure(paymentId, `Package "${pricePackage.name}" has no duration`);

  const paid = (payment.amount?.amountMicros ?? 0) > 0;
  const { expiresAt, extendedFromCurrent } = extendExpiry({
    expiresAt: subscription.expiresAt,
    now,
    amount,
    unit,
  });

  // Claim the payment *before* extending the subscription, and only if nobody
  // else has: reading `appliedAt` and writing it later is two round trips with
  // a window in between, and since the workflow also fires on edits (#84) two
  // edits in a row could add the months twice. The filtered update is the
  // compare-and-set the loaded record cannot give us: the server matches
  // `appliedAt IS NULL` and tells us whether it hit the row.
  const claim = await client.mutation({
    updatePayments: {
      __args: {
        filter: { id: { eq: payment.id }, appliedAt: { is: 'NULL' } },
        data: {
          appliedAt: now,
          extendedUntil: expiresAt,
          ...(payment.name
            ? {}
            : { name: paymentName({ pricePackage, amount: payment.amount, paidAt: payment.paidAt ?? now }) }),
        },
      },
      id: true,
    },
  });

  const claimed = (claim as { updatePayments?: { id: string }[] }).updatePayments ?? [];

  if (claimed.length === 0) {
    // Somebody else claimed it between the read and the write. Re-read so the
    // answer carries their numbers and not the stale ones.
    const fresh = await loadPayment(client, paymentId);

    return alreadyApplied(fresh ?? payment);
  }

  await client.mutation({
    updateSubscription: {
      __args: {
        id: subscription.id,
        data: {
          status: 'ACTIVE',
          expiresAt,
          lastPaymentAt: payment.paidAt ?? now,
          // A new expiry deserves a new reminder.
          reminderSentAt: null,
          // Free package → trial; a paid one clears the flag, even on a former trial.
          isTrial: !paid,
          ...(subscription.startsAt ? {} : { startsAt: now }),
          ...(pricePackage.servicePlanId ? { servicePlanId: pricePackage.servicePlanId } : {}),
        },
      },
      id: true,
    },
  });

  const person = subscription.person;
  const customerTier = person?.priceTier ?? null;
  const warning =
    pricePackage.priceTier && customerTier && pricePackage.priceTier !== customerTier
      ? `The package is ${pricePackage.priceTier} but the customer is on the ${customerTier} list`
      : null;

  // Where the payment leaves its customer, in the funnel (handlers/funnel.ts):
  // money makes a customer — with today as the first day if it is their first —
  // and a free package puts a prospect on trial. Done here and not only by the
  // workflow on `appliedAt`, so the customer is right the moment the payment is.
  const becameCustomer = person
    ? (
        await moveAfterPayment(
          client,
          {
            person,
            subscriptionId: subscription.id,
            platformId: subscription.platformId,
            amountMicros: payment.amount?.amountMicros ?? 0,
          },
          { now, expiryReminderDays, graceDays },
        )
      ).becameCustomer
    : false;

  return {
    ok: true,
    applied: true,
    alreadyApplied: false,
    warning,
    ...summary,
    expiresAt,
    expiresOn: dayOf(expiresAt),
    durationAdded: amount,
    durationUnit: unit,
    durationText: formatDuration(amount, unit),
    monthsAdded: unit === 'MONTH' ? amount : 0,
    extendedFromCurrent,
    isTrial: !paid,
    becameCustomer,
  };
};
