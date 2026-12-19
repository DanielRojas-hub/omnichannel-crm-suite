import { asDurationUnit } from './dates';
import { legacyPackageName } from './legacy-names';
import { readMoney } from './money';
import { packageName, paymentName, subscriptionName } from './names';
import { type Client, loadPayment, loadService, loadSubscription } from './records';

// Fills the label of a record created by hand.
//
// The actions name what they create; these run on database events for the
// records an agent creates with the "+" button, so a subscription never shows
// as "Untitled" in a picker. Each writes only when the name is empty. The
// subscription one also copies the platform from the service when the agent
// left it blank: the lists and the commission rate read it from there.

export const syncSubscriptionName = async (client: Client, subscriptionId: string): Promise<string | null> => {
  const subscription = await loadSubscription(client, subscriptionId);

  if (!subscription) return null;

  const service = subscription.serviceId ? await loadService(client, subscription.serviceId) : null;
  const platformId = subscription.platformId ?? service?.platformId ?? null;
  const platform = subscription.platform ?? (platformId ? { id: platformId, name: null } : null);
  const name = subscription.name || subscriptionName({ person: subscription.person, platform, service: subscription.service ?? service });
  const data = {
    ...(subscription.name ? {} : { name }),
    ...(!subscription.platformId && platformId ? { platformId } : {}),
  };

  if (Object.keys(data).length > 0) {
    await client.mutation({ updateSubscription: { __args: { id: subscriptionId, data }, id: true } });
  }

  return name;
};

export const syncPaymentName = async (client: Client, paymentId: string): Promise<string | null> => {
  const payment = await loadPayment(client, paymentId);

  if (!payment || payment.name) return payment?.name ?? null;

  const name = paymentName({ pricePackage: payment.pricePackage, amount: payment.amount, paidAt: payment.paidAt });

  await client.mutation({ updatePayment: { __args: { id: paymentId, data: { name } }, id: true } });

  return name;
};

/** A package as an event brings it: the fields its name is made of. */
export type PackageFields = {
  name?: string | null;
  duration?: number | null;
  durationUnit?: string | null;
  bonus?: number | null;
  price?: unknown;
  priceTier?: string | null;
};

const conventionOf = (row: PackageFields, name: typeof packageName = packageName): string | null =>
  typeof row.duration === 'number' && row.duration > 0
    ? name({
        duration: row.duration,
        bonus: row.bonus ?? 0,
        unit: asDurationUnit(row.durationUnit),
        price: readMoney(row.price),
        priceTier: row.priceTier === 'DISCOUNT' ? 'DISCOUNT' : 'STANDARD',
      })
    : null;

/**
 * THE NAME OF A PACKAGE (#237)
 *
 * A package created by hand was left without a name — «Untitled» in every
 * picker — because nothing applied the convention. A row made with the "+" of
 * the table is born empty and filled cell by cell, so this runs on every
 * change: the name follows the convention while it is the app's — empty, or
 * what the convention gave the values of before, in Spanish or in the English
 * of before —, and a name somebody chose stays. Without a duration yet there
 * is nothing to name. Returns the new name, or null to leave it.
 */
export const packageNameUpdate = (before: PackageFields | null, after: PackageFields): string | null => {
  const current = after.name?.trim() ?? '';
  const theApps = !current || (before !== null && (current === conventionOf(before) || current === conventionOf(before, legacyPackageName)));
  const next = conventionOf(after);

  return theApps && next && next !== current ? next : null;
};
