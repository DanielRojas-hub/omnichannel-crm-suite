// Reading an amount the way people type it (#220).
//
// In Spanish the thousands go with a dot and the cents with a comma:
// "1.000,50" is one thousand and fifty cents. The old reading changed the
// first comma into a dot and handed the text to `Number()`, so "1.000" became
// one dollar — saved, applied and commissioned without a word — and "1.000,50"
// was refused.
//
// Money has two decimals at most, so a separator followed by exactly three
// digits can only be a thousands separator, whichever character it is, and one
// followed by one or two digits is the decimal one. That reads the Spanish way
// ("1.000,50") and the English habit ("1,000.50") alike, and refuses what fits
// neither ("1.0000", "12.34.56", "1.234,567") instead of guessing. A currency
// sign or code around the figure ("$15", "15 USD", the placeholder's own
// format) is dropped: the currency is always the package's.
//
// Pure, with no network: the forms use it to show what will be saved, and the
// routes to read what a workflow or the API sends.

export type AmountReading = { ok: true; value: number | null } | { ok: false };

// `\s` already covers the non-breaking spaces some keyboards and pastes bring.
const SPACES = /\s/g;

const stripCurrency = (text: string): string =>
  text
    .replace(/^(?:US)?[$€]/i, '')
    .replace(/[$€]$/, '')
    .replace(/^[A-Za-z]{3}(?=[\d.,])/, '')
    .replace(/([\d.,])[A-Za-z]{3}$/, '$1');

/** "1.000" or "1,234,567": a first group of one to three digits, then groups of three. */
const readGrouped = (integerPart: string, separator: string): string | null => {
  const groups = integerPart.split(separator);
  const [first, ...rest] = groups;

  if (!/^\d{1,3}$/.test(first) || rest.some((group) => !/^\d{3}$/.test(group))) return null;

  // "0.500" or "01.000" is not a thousand: a grouped number does not start with 0.
  if (rest.length > 0 && first.startsWith('0')) return null;

  return groups.join('');
};

const toCents = (value: number): number => Math.round(value * 100) / 100;

/**
 * What was typed in an amount field, as a number of the package's currency.
 * Empty means "the package price" (`null`); anything that cannot be read with
 * certainty is refused, never turned into another figure.
 */
export const readAmount = (input: unknown): AmountReading => {
  if (input === null || input === undefined) return { ok: true, value: null };

  if (typeof input === 'number') {
    return Number.isFinite(input) && input >= 0 ? { ok: true, value: toCents(input) } : { ok: false };
  }

  if (typeof input !== 'string') return { ok: false };

  if (input.trim() === '') return { ok: true, value: null };

  const text = stripCurrency(input.replace(SPACES, ''));

  if (!/^[\d.,]+$/.test(text) || !/\d/.test(text)) return { ok: false };

  const last = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','));

  if (last === -1) return { ok: true, value: Number(text) };

  const tail = text.slice(last + 1);

  // Three digits after the last separator: thousands, no cents.
  if (tail.length === 3) {
    const separators = new Set(text.match(/[.,]/g));

    if (separators.size !== 1) return { ok: false };

    const digits = readGrouped(text, text[last]);

    return digits === null ? { ok: false } : { ok: true, value: Number(digits) };
  }

  // One or two digits after it: the decimal separator.
  if (tail.length === 1 || tail.length === 2) {
    const decimalSeparator = text[last];
    const integerPart = text.slice(0, last);

    if (integerPart.includes(decimalSeparator)) return { ok: false };

    let digits = integerPart === '' ? '0' : integerPart;

    if (/[.,]/.test(integerPart)) {
      const grouped = readGrouped(integerPart, decimalSeparator === ',' ? '.' : ',');

      if (grouped === null) return { ok: false };

      digits = grouped;
    }

    return { ok: true, value: toCents(Number(`${digits}.${tail}`)) };
  }

  // Nothing after it, or four digits or more: it cannot be money.
  return { ok: false };
};

/** A figure the Spanish way, with two decimals: 1000.5 → "1.000,50". */
export const formatAmountEs = (value: number): string => {
  const [integer, cents] = Math.abs(value).toFixed(2).split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  return `${value < 0 ? '-' : ''}${grouped},${cents}`;
};

/**
 * Whether an amount is far enough from the package price to ask for a second
 * look: less than half of it, or more than twice. A discount or a negotiated
 * price stays inside; a mistyped thousand or a lost digit does not.
 */
export const farFromPrice = (value: number, price: number | null): boolean =>
  price !== null && price > 0 && (value < price / 2 || value > price * 2);
