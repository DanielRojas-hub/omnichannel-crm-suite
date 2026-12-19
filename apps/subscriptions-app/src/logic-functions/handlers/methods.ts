// The payment methods, once. The SELECT options of `payment.method` and
// `payout.method` are declared in the objects; this is the runtime mirror
// the actions use to accept a value from a workflow step or an HTTP call.

export const PAYMENT_METHODS = ['PAYPAL', 'ZELLE', 'CARD', 'CASH', 'TRANSFER', 'OTHER'] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const asMethod = (value: unknown): PaymentMethod | null => {
  if (typeof value !== 'string') return null;

  const upper = value.trim().toUpperCase();

  return (PAYMENT_METHODS as readonly string[]).includes(upper) ? (upper as PaymentMethod) : null;
};

// WHICH METHODS EARN A COMMISSION
// Cards and PayPal do, the rest do not: the business keeps what comes in cash,
// Zelle or a transfer. The workspace default lives in the `COMMISSION_METHODS`
// variable and a platform can override it with its own list, the same way its
// rate overrides `DEFAULT_COMMISSION_RATE`.

export const DEFAULT_COMMISSION_METHODS: readonly PaymentMethod[] = ['CARD', 'PAYPAL'];

/**
 * A list of methods from wherever it comes: the variable ("CARD, paypal"), or
 * the platform's multi-select (an array). Unknown values are dropped; nothing
 * valid left means "not said", which is the fallback.
 */
export const parseMethodList = (raw: unknown, fallback: readonly PaymentMethod[] = DEFAULT_COMMISSION_METHODS): PaymentMethod[] => {
  const items = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[,;\s]+/) : [];
  const methods = [...new Set(items.map(asMethod).filter((method): method is PaymentMethod => method !== null))];

  return methods.length > 0 ? methods : [...fallback];
};

/** A payment without a method earns nothing yet: it is decided when somebody sets it. */
export const isCommissionableMethod = (method: unknown, allowed: readonly PaymentMethod[]): boolean => {
  const known = asMethod(method);

  return known !== null && allowed.includes(known);
};
