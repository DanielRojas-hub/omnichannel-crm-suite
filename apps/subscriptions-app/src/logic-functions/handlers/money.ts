// Money, the way Twenty stores it: micros of the currency unit.
//
// Every amount is an integer number of micros (1 unit = 1 000 000 micros) with
// a currency code next to it. Commissions and splits are rounded to the cent
// (10 000 micros): a 10 % of $13 is $1.30, not 1.3000000000000000444.

export type Money = { amountMicros: number; currencyCode: string };

const MICROS_PER_UNIT = 1_000_000;
const MICROS_PER_CENT = 10_000;

export const toMicros = (amount: number): number => Math.round(amount * MICROS_PER_UNIT);

export const fromMicros = (micros: number): number => micros / MICROS_PER_UNIT;

export const money = (amount: number, currencyCode: string): Money => ({
  amountMicros: toMicros(amount),
  currencyCode,
});

/** GraphQL returns `amountMicros` as a BigFloat, i.e. a string; and `null` when the field is empty. */
export const readMoney = (value: unknown): Money | null => {
  const raw = value as { amountMicros?: unknown; currencyCode?: unknown } | null | undefined;

  if (!raw || raw.amountMicros === null || raw.amountMicros === undefined) return null;

  const micros = Number(raw.amountMicros);

  if (!Number.isFinite(micros)) return null;

  return {
    amountMicros: micros,
    currencyCode:
      typeof raw.currencyCode === 'string' && raw.currencyCode !== '' ? raw.currencyCode : 'USD',
  };
};

/**
 * A total per currency, nothing converted (#230): 377 USD and 14 EUR stay two
 * amounts. The business's currency (`first`) goes first, the others after it
 * in alphabetical order; no amounts, no totals.
 */
export const sumByCurrency = (values: (Money | null | undefined)[], first: string): Money[] => {
  const totals = new Map<string, number>();

  for (const value of values) {
    if (value) totals.set(value.currencyCode, (totals.get(value.currencyCode) ?? 0) + value.amountMicros);
  }

  return [...totals.entries()]
    .sort(([a], [b]) => (a === first ? -1 : b === first ? 1 : a.localeCompare(b)))
    .map(([currencyCode, amountMicros]) => ({ amountMicros, currencyCode }));
};

/** An amount to write: an amount, or an emptied one. */
export type MoneyWrite = Money | { amountMicros: null; currencyCode: string };

/**
 * What to write so the field ends up as `value`. Empty is `amountMicros: null`
 * with a currency: Twenty ignores a plain `null` on a currency field and keeps
 * the old amount (measured on 2.41). `was` lends its currency to the emptied one.
 */
export const moneyWrite = (value: Money | null, was: Money | null): MoneyWrite =>
  value ?? { amountMicros: null, currencyCode: was?.currencyCode ?? 'USD' };

/** `ratePercent` is a plain percentage: 10 means 10 %. Rounded to the cent. */
export const percentOfMicros = (micros: number, ratePercent: number): number =>
  Math.round((micros * ratePercent) / 100 / MICROS_PER_CENT) * MICROS_PER_CENT;

/**
 * Equal shares to the cent. The cents that do not divide go to the first
 * shares, one each, so the shares always add up to the total: $100 among 3 is
 * 33.34 + 33.33 + 33.33, never 33.33 × 3 with a cent lost.
 */
export const splitEqually = (totalMicros: number, parts: number): number[] => {
  if (parts <= 0) return [];

  const totalCents = Math.round(totalMicros / MICROS_PER_CENT);
  const base = Math.floor(totalCents / parts);
  let remainder = totalCents - base * parts;

  return Array.from({ length: parts }, () => {
    const extra = remainder > 0 ? 1 : 0;

    remainder -= extra;

    return (base + extra) * MICROS_PER_CENT;
  });
};

/** `85`, `33.34`: the number alone, for templates whose body already carries the currency sign. */
export const formatAmount = (value: Money | null | undefined): string => {
  if (!value) return '';

  const amount = fromMicros(value.amountMicros);

  return amount.toFixed(Number.isInteger(amount) ? 0 : 2);
};

/**
 * `85 USD`, `33.34 USD`, `12.50 EUR`: for names and messages, not for
 * accounting. The format of the app's pages (src/ui/forms-logic.ts), with the
 * currency always: a name said «$15» and the form next to it «15 USD» (#237).
 */
export const formatMoney = (value: Money | null | undefined): string => {
  if (!value) return '';

  const amount = fromMicros(value.amountMicros);

  return `${amount.toFixed(Number.isInteger(amount) ? 0 : 2)} ${value.currencyCode}`;
};
