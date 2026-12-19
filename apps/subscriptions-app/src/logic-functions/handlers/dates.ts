// Dates for subscriptions. Everything is ISO-8601 in UTC, which is what Twenty
// stores and what the workflow engine hands over.

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/** The unit a package is sold in. MONTH is the normal one; the rest exist for trials. */
export type DurationUnit = 'MINUTE' | 'HOUR' | 'DAY' | 'MONTH';

export const asDurationUnit = (value: unknown): DurationUnit =>
  value === 'MINUTE' || value === 'HOUR' || value === 'DAY' ? value : 'MONTH';

/**
 * Adds calendar months, clamping the day to the target month: Jan 31 + 1 month
 * is Feb 28/29, not Mar 3. A subscription paid on the 31st should renew at
 * the end of each month, not drift forward.
 */
export const addMonths = (iso: string, months: number): string => {
  const date = new Date(iso);
  const day = date.getUTCDate();

  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);

  const lastDayOfTarget = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();

  date.setUTCDate(Math.min(day, lastDayOfTarget));

  return date.toISOString();
};

export const addDays = (iso: string, days: number): string =>
  new Date(new Date(iso).getTime() + days * DAY_MS).toISOString();

export const addMinutes = (iso: string, minutes: number): string =>
  new Date(new Date(iso).getTime() + minutes * MINUTE_MS).toISOString();

/** Months keep their calendar clamp; the shorter units are plain arithmetic. */
export const addDuration = (iso: string, amount: number, unit: DurationUnit): string => {
  switch (unit) {
    case 'MONTH':
      return addMonths(iso, amount);
    case 'DAY':
      return addDays(iso, amount);
    case 'HOUR':
      return new Date(new Date(iso).getTime() + amount * HOUR_MS).toISOString();
    case 'MINUTE':
      return addMinutes(iso, amount);
  }
};

export const isAfter = (a: string | null | undefined, b: string): boolean =>
  typeof a === 'string' && a !== '' && new Date(a).getTime() > new Date(b).getTime();

/**
 * The renewal rule, in one place: a subscription that is still running is
 * extended from its current expiry; one that has lapsed starts again today.
 * Paying early never loses days, paying late never gets days for free.
 */
export const extendExpiry = ({
  expiresAt,
  now,
  amount,
  unit = 'MONTH',
}: {
  expiresAt: string | null | undefined;
  now: string;
  amount: number;
  unit?: DurationUnit;
}): { base: string; expiresAt: string; extendedFromCurrent: boolean } => {
  const extendedFromCurrent = isAfter(expiresAt, now);
  const base = extendedFromCurrent ? (expiresAt as string) : now;

  return { base, expiresAt: addDuration(base, amount, unit), extendedFromCurrent };
};

// In Spanish: the words end up in the names of packages and payments, and in
// what a customer reads (#237). The English ones of before, in legacy-names.ts.
const UNIT_WORDS: Record<DurationUnit, [one: string, many: string]> = {
  MINUTE: ['minuto', 'minutos'],
  HOUR: ['hora', 'horas'],
  DAY: ['día', 'días'],
  MONTH: ['mes', 'meses'],
};

/** `30 minutos`, `1 hora`, `7 días`, `12 meses`. */
export const formatDuration = (amount: number, unit: DurationUnit): string => `${amount} ${UNIT_WORDS[unit][amount === 1 ? 0 : 1]}`;

/** `90 min`, `2 h`, `3 d`: how long is left, in the unit a person would say it in. */
export const timeLeft = (expiresAt: string | null | undefined, now: string): string => {
  if (!expiresAt) return '';

  const ms = new Date(expiresAt).getTime() - new Date(now).getTime();

  if (ms <= 0) return '0 min';
  if (ms < 2 * HOUR_MS) return `${Math.ceil(ms / MINUTE_MS)} min`;
  if (ms < 2 * DAY_MS) return `${Math.ceil(ms / HOUR_MS)} h`;

  return `${Math.ceil(ms / DAY_MS)} d`;
};

/** `20260910` — for batch references that a human can read and sort. */
export const dayStamp = (iso: string): string => iso.slice(0, 10).replace(/-/g, '');

/** `2026-12-10` from an ISO timestamp: what a customer should read in a message, not the raw `T11:49:26.287Z`. */
export const dayOf = (iso: string | null | undefined): string => (iso ? iso.slice(0, 10) : '');
