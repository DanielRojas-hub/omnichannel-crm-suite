import { type DurationUnit } from './dates';
import { type Money, fromMicros } from './money';

// The names the app gave before they were in Spanish (#237): «1 month · $15 ·
// Discount», «2 hours · Trial». Only to recognise them — a name the app
// generated is renamed, one somebody wrote is left alone (translate-data.ts).

const UNIT_WORD: Record<DurationUnit, string> = { MINUTE: 'minute', HOUR: 'hour', DAY: 'day', MONTH: 'month' };

const duration = (amount: number, unit: DurationUnit): string => `${amount} ${UNIT_WORD[unit]}${amount === 1 ? '' : 's'}`;

const money = (value: Money | null | undefined): string => {
  if (!value) return '';

  const amount = fromMicros(value.amountMicros);
  const symbol = value.currencyCode === 'USD' ? '$' : `${value.currencyCode} `;

  return `${symbol}${amount.toFixed(Number.isInteger(amount) ? 0 : 2)}`;
};

export const legacyPackageName = ({
  duration: length,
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
  const extra = bonus > 0 ? ` + ${duration(bonus, unit)} free` : '';
  const tier = priceTier === 'DISCOUNT' ? ' · Discount' : '';

  return free ? `${duration(length, unit)} · Trial${extra}` : `${duration(length, unit)} · ${money(price)}${extra}${tier}`;
};
