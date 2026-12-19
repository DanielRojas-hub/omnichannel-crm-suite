import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { readAmount } from 'src/logic-functions/handlers/amount';
import { refuse, said } from 'src/logic-functions/handlers/messages';

// Reading the arguments of an action.
//
// The same handler is called from three places and each hands the arguments
// differently: a workflow step passes `logicFunctionInput` at the root, an HTTP
// route wraps the JSON in `payload.body`, and the AI tool passes them at the
// root too. Accepting both shapes here keeps every action a single function.
//
// Values are coerced on purpose: a workflow variable such as
// `{{trigger.properties.after.amount.amountMicros}}` arrives as a string, and a
// record picker gives an id where a resolved variable may give the whole record.

export type Input = Record<string, unknown>;

export const readInput = <T extends Input = Input>(payload: unknown): T => {
  const raw = payload as { body?: unknown } | null | undefined;

  if (raw && typeof raw === 'object' && 'body' in raw && raw.body && typeof raw.body === 'object') {
    return raw.body as T;
  }

  return (raw ?? {}) as T;
};

export const asString = (value: unknown): string | null => {
  if (typeof value === 'string') {
    const trimmed = value.trim();

    return trimmed === '' ? null : trimmed;
  }

  if (typeof value === 'number' && Number.isFinite(value)) return String(value);

  return null;
};

export const asNumber = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.replace(',', '.'));

    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
};

/**
 * An amount, read the way the forms read it (#220): "1.000,50" is a thousand
 * and fifty cents, never one. `null` when it is absent (the package price),
 * `undefined` when it was given and cannot be read, so the route refuses it
 * instead of saving another figure. `asNumber` stays for counts and days.
 */
export const asAmount = (value: unknown): number | null | undefined => {
  const reading = readAmount(value);

  return reading.ok ? reading.value : undefined;
};

/** What a route answers when `asAmount` could not read the amount. */
export const UNREADABLE_AMOUNT = refuse('the amount cannot be read: write it like 1.000,50', said('AMOUNT_UNREADABLE'));

/** A record picker gives the id; a resolved workflow variable may give the record. */
export const asId = (value: unknown): string | null => {
  if (typeof value === 'string') return asString(value);

  if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
    return (value as { id: string }).id;
  }

  return null;
};

export const memberOf = (context: LogicFunctionExecutionContext | undefined): string | null =>
  context?.workspaceMemberId ?? null;

/** `true`/`'true'`/`1` → true; `false`/`'false'`/`0` → false; anything else → null. */
export const asBoolean = (value: unknown): boolean | null => {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1 || value === '1') return true;
  if (value === 'false' || value === 0 || value === '0') return false;

  return null;
};
