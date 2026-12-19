// The workspace's application variables reach a logic function as environment
// variables named after their key (`logic-function-executor.service.ts` merges
// `applicationVariableService.getServerEnvVariables()` into the env). A NUMBER
// arrives as a string, so everything is parsed here with the same defaults the
// manifest declares, in case a workspace cleared a value.

import { DEFAULT_COMMISSION_METHODS, type PaymentMethod, parseMethodList } from './methods';

const readNumber = (key: string, fallback: number): number => {
  const raw = process.env[key];

  if (raw === undefined || raw.trim() === '') return fallback;

  const parsed = Number(raw);

  return Number.isFinite(parsed) ? parsed : fallback;
};

/** A zone `Intl` knows, or null: a typo must not leave the workflows at a random hour. */
export const validTimeZone = (raw: string | undefined): string | null => {
  const zone = raw?.trim();

  if (!zone) return null;

  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });

    return zone;
  } catch {
    return null;
  }
};

export const DEFAULT_TIME_ZONE = 'America/Caracas';

export type Settings = {
  defaultCommissionRate: number;
  /** The methods whose payments earn a commission when the platform does not say. */
  commissionMethods: PaymentMethod[];
  expiryReminderDays: number;
  /** Minutes before a trial ends that its reminder goes out. */
  trialReminderMinutes: number;
  /** Days without movement before a lead gets a follow-up task; twice that, it is lost. */
  leadStaleDays: number;
  /** Days after an expiry before an at-risk renewal counts as churned. */
  graceDays: number;
  currencyCode: string;
  /** Login email of the owner, lowercased; '' when nobody set it. */
  ownerEmail: string;
  /** The business's IANA zone: the scheduled workflows run at their hour there (#242). */
  timeZone: string;
};

export const settings = (): Settings => ({
  defaultCommissionRate: readNumber('DEFAULT_COMMISSION_RATE', 10),
  commissionMethods: parseMethodList(process.env.COMMISSION_METHODS, DEFAULT_COMMISSION_METHODS),
  expiryReminderDays: readNumber('EXPIRY_REMINDER_DAYS', 3),
  trialReminderMinutes: readNumber('TRIAL_REMINDER_MINUTES', 30),
  leadStaleDays: readNumber('LEAD_STALE_DAYS', 3),
  graceDays: readNumber('GRACE_DAYS', 7),
  currencyCode: process.env.CURRENCY_CODE?.trim() || 'USD',
  ownerEmail: process.env.OWNER_EMAIL?.trim().toLowerCase() ?? '',
  timeZone: validTimeZone(process.env.TIME_ZONE) ?? DEFAULT_TIME_ZONE,
});
