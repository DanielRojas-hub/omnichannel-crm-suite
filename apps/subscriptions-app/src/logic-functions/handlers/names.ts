import { type DurationUnit, formatDuration } from './dates';
import { type Money, formatMoney } from './money';

// The label of every record the app creates.
//
// Twenty shows the label field in every chip, picker and search result, so a
// payment called "12 meses · 85 USD · 2026-09-10" is worth the extra line of
// code: without it the agent sees "Untitled" everywhere the payment is
// referenced. The same strings are used by the DB-event functions that fill
// names in when a record is created by hand.
//
// In Spanish, the language of the business (#237): a name is data, and Twenty
// shows it as it was written, whoever looks. The English ones of before are in
// legacy-names.ts, for the maintenance that renames what the app named then.

type PersonLike = {
  name?: { firstName?: string | null; lastName?: string | null } | null;
} | null | undefined;

type Named = { name?: string | null } | null | undefined;

export const personName = (person: PersonLike): string =>
  [person?.name?.firstName, person?.name?.lastName]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(' ');

/** `Ana Pérez · MV PLAY · MV PLAY IPTV`: who, where, what. */
export const subscriptionName = ({
  person,
  platform,
  service,
}: {
  person: PersonLike;
  platform: Named;
  service: Named;
}): string =>
  [personName(person) || 'Cliente sin nombre', platform?.name, service?.name].filter((part) => !!part).join(' · ');

export const paymentName = ({
  pricePackage,
  amount,
  paidAt,
}: {
  pricePackage: Named;
  amount: Money | null;
  paidAt: string | null | undefined;
}): string =>
  [pricePackage?.name, formatMoney(amount), paidAt ? paidAt.slice(0, 10) : null]
    .filter((part) => !!part)
    .join(' · ') || 'Pago';

export const commissionName = ({
  rate,
  amount,
  platform,
}: {
  rate: number;
  amount: Money;
  platform: Named;
}): string => `${rate}% · ${formatMoney(amount)}${platform?.name ? ` · ${platform.name}` : ''}`;

export const payoutName = ({
  employee,
  amount,
  batch,
}: {
  employee: Named;
  amount: Money;
  batch: string;
}): string => `${employee?.name ?? 'Empleado'} · ${formatMoney(amount)} · ${batch}`;

export const packageName = ({
  duration,
  bonus,
  unit,
  price,
  priceTier,
}: {
  duration: number;
  bonus: number;
  unit: DurationUnit;
  price: Money | null;
  priceTier: 'STANDARD' | 'DISCOUNT';
}): string => {
  const free = !price || price.amountMicros === 0;
  const extra = bonus > 0 ? ` + ${formatDuration(bonus, unit)} gratis` : '';
  const tier = priceTier === 'DISCOUNT' ? ' · Descuento' : '';

  return free ? `${formatDuration(duration, unit)} · Prueba${extra}` : `${formatDuration(duration, unit)} · ${formatMoney(price)}${extra}${tier}`;
};
