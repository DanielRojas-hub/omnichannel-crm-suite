// The rules of the agent's forms, with no React and no client in sight: which
// packages to offer and in what order, what an empty amount means, what is
// missing before sending, and the body each route expects. The components only
// wire these to inputs, so the rules run under `node --test`.

import { farFromPrice, formatAmountEs, readAmount } from 'src/logic-functions/handlers/amount';
import type { MessageCode, RouteMessage } from 'src/logic-functions/handlers/messages';

export type Money = { amountMicros: number | null; currencyCode: string | null };

type Ordered = { name: string | null; isActive: boolean | null; sortOrder: number | null };

export type ServiceOption = Ordered & { id: string; platform: { id: string; name: string | null } | null };

export type PlanOption = Ordered & { id: string; serviceId: string | null };

export type PackageOption = Ordered & {
  id: string;
  servicePlanId: string | null;
  priceTier: string | null;
  price: Money | null;
};

export type Catalog = { services: ServiceOption[]; plans: PlanOption[]; packages: PackageOption[] };

export const EMPTY_CATALOG: Catalog = { services: [], plans: [], packages: [] };

/** Person.priceTier defaults to STANDARD: a person read without one is on that list. */
export const DEFAULT_TIER = 'STANDARD';

export const LOST_REASONS = ['PRICE', 'NO_RESPONSE', 'COMPETITOR', 'OTHER'] as const;

/** What a form reports as missing or wrong; the component words it. */
export type Problem = 'person' | 'service' | 'package' | 'method' | 'amount' | 'date' | 'reason' | 'title';

const problemsOf = (checks: [Problem, boolean][]): Problem[] => checks.filter(([, bad]) => bad).map(([problem]) => problem);

// The owner's order in the price list (`sortOrder`), then the name. A row
// without an order goes last; an inactive one is not offered at all.
const byOrder = (a: Ordered, b: Ordered): number =>
  (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER) || (a.name ?? '').localeCompare(b.name ?? '');

const active = <T extends Ordered>(rows: T[]): T[] => rows.filter((row) => row.isActive !== false).sort(byOrder);

export const servicesOf = (catalog: Catalog): ServiceOption[] => active(catalog.services);

export const plansOf = (catalog: Catalog, serviceId: string): PlanOption[] =>
  active(catalog.plans.filter((plan) => plan.serviceId === serviceId));

/**
 * The packages to offer: those of the plan, or of every plan of the service
 * when there is no plan (an old subscription). The customer's price list goes
 * first; the other one stays, because the owner may grant a discount and
 * hiding it would send the agent to edit the person first.
 */
export const packagesFor = (
  catalog: Catalog,
  where: { planId?: string | null; serviceId?: string | null },
  tier: string | null,
): PackageOption[] => {
  const planIds = where.planId ? [where.planId] : where.serviceId ? plansOf(catalog, where.serviceId).map((plan) => plan.id) : [];
  const ours = (pkg: PackageOption) => Number(tier !== null && pkg.priceTier === tier);

  // `sort` is stable: within each list the owner's order survives.
  return active(catalog.packages.filter((pkg) => pkg.servicePlanId !== null && planIds.includes(pkg.servicePlanId))).sort(
    (a, b) => ours(b) - ours(a),
  );
};

/** Where a package sits — its plan and that plan's service — to preselect both pickers. */
export const pathOfPackage = (
  catalog: Catalog,
  packageId: string | null | undefined,
): { serviceId: string; planId: string } | null => {
  const pkg = catalog.packages.find((row) => row.id === packageId);
  const plan = catalog.plans.find((row) => row.id === pkg?.servicePlanId);

  return pkg && plan?.serviceId ? { serviceId: plan.serviceId, planId: plan.id } : null;
};

export const amountOf = (price: Money | null | undefined): number | null =>
  typeof price?.amountMicros === 'number' ? price.amountMicros / 1_000_000 : null;

/**
 * Where a form starts for a customer who was quoted: the service, plan and
 * package of the quote, and its amount when it is not the package price (an
 * amount agreed in the chat). Null when there is no quote, or its package is
 * not in the list any more.
 */
export const draftFromQuote = (
  catalog: Catalog,
  quote: { quotedPackageId: string | null; quotedAmount: Money | null },
): { serviceId: string; planId: string; packageId: string; amount: string } | null => {
  const path = pathOfPackage(catalog, quote.quotedPackageId);

  if (!path || !quote.quotedPackageId) return null;

  const price = amountOf(catalog.packages.find((pkg) => pkg.id === quote.quotedPackageId)?.price);
  const quoted = amountOf(quote.quotedAmount);

  return { ...path, packageId: quote.quotedPackageId, amount: quoted !== null && quoted !== price ? String(quoted) : '' };
};

export const formatMoney = (price: Money | null | undefined): string => {
  const amount = amountOf(price);

  if (amount === null) return '';

  const figure = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);

  return price?.currencyCode ? `${figure} ${price.currencyCode}` : figure;
};

/** One total per currency, side by side: «377 USD · 14 EUR». Nothing is converted (#230). */
export const formatTotals = (totals: Money[]): string => totals.map(formatMoney).join(' · ');

/**
 * The name, as is: the app names every package with its price, bonus and list
 * («1 month · $15 · Discount»), so adding them again only repeats it. A
 * package without a name shows its price.
 */
export const packageLabel = (pkg: PackageOption): string => pkg.name?.trim() || formatMoney(pkg.price);

/**
 * The words of a person search, three at most. Each one is looked for on its
 * own: a full name lives in two fields, and "Ana Pérez" is in neither whole.
 */
export const searchWords = (term: string): string[] =>
  term
    .trim()
    .split(/\s+/)
    .filter((word) => word !== '')
    .slice(0, 3);

/** How many trailing digits a phone search keeps: one number's worth, without its country code or trunk 0 (#241). */
export const PHONE_TAIL = 9;

/**
 * What the agent typed, as the people search reads it (#241). A phone is
 * searched by its digits: with a prefix, with dashes or spaces it used to find
 * nobody. A long one keeps its last `tail` digits, which leaves out the country
 * code and the trunk 0 — the stored number has neither. Anything else is up to
 * three words, each in a name, the email or the phone.
 */
export type PeopleQuery = { kind: 'phone'; digits: string } | { kind: 'words'; words: string[] } | { kind: 'none' };

export const peopleQuery = (term: string, tail = PHONE_TAIL): PeopleQuery => {
  const trimmed = term.trim();

  if (/\d/.test(trimmed) && /^[+\d\s().-]+$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');

    return { kind: 'phone', digits: digits.length > tail ? digits.slice(-tail) : digits };
  }

  const words = searchWords(trimmed);

  return words.length > 0 ? { kind: 'words', words } : { kind: 'none' };
};

export const fullName = (name: { firstName?: string | null; lastName?: string | null } | null | undefined): string =>
  [name?.firstName, name?.lastName]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(' ');

/**
 * A person's main phone as Twenty stores it, the calling code in front: «+código número».
 * None without a number. Plain text: nothing here dials or opens a chat.
 */
export const phoneText = (
  phones: { primaryPhoneNumber?: string | null; primaryPhoneCallingCode?: string | null } | null | undefined,
): string | null => {
  const number = phones?.primaryPhoneNumber?.trim();

  return number ? `${phones?.primaryPhoneCallingCode?.trim() ?? ''} ${number}`.trim() : null;
};

/**
 * What the agent typed in "Amount": empty means the package price (the route
 * fills it in), and a figure is read the Spanish way — "1.000,50" is a thousand
 * and fifty cents — without turning a thousand into one (#220, amount.ts).
 * Anything that cannot be read with certainty is an error, never a silent
 * zero or another figure.
 */
export const parseAmount = (typed: string): { ok: true; value: number | null } | { ok: false } => readAmount(typed);

export type AmountPreview =
  | { kind: 'empty' }
  | { kind: 'unreadable' }
  | { kind: 'reads'; text: string; far: boolean; price: string };

/**
 * What an amount field will save, to show it under the field before saving:
 * the figure as read, in the package's currency, and whether it is far enough
 * from the package price to deserve a second look (#220).
 */
export const amountPreview = (typed: string, price: Money | null | undefined): AmountPreview => {
  const reading = readAmount(typed);

  if (!reading.ok) return { kind: 'unreadable' };
  if (reading.value === null) return { kind: 'empty' };

  const currency = price?.currencyCode ? ` ${price.currencyCode}` : '';
  const priceValue = amountOf(price);

  return {
    kind: 'reads',
    text: `${formatAmountEs(reading.value)}${currency}`,
    far: farFromPrice(reading.value, priceValue),
    price: priceValue === null ? '' : `${formatAmountEs(priceValue)}${currency}`,
  };
};

const pad = (value: number) => String(value).padStart(2, '0');

/** A day as a date input writes it (`2026-09-15`), in the viewer's time zone. */
export const dayOf = (date: Date): string => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * A day from a date input as the instant the routes store: noon, local time.
 * `new Date('2026-09-15')` is midnight UTC — the evening before in Caracas —
 * and the task would show up a day early. An impossible day is null.
 */
export const dayToIso = (day: string): string | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());

  if (!match) return null;

  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);

  return date.getDate() === Number(match[3]) ? date.toISOString() : null;
};

const text = (value: string): string | undefined => (value.trim() === '' ? undefined : value.trim());

const amountValue = (typed: string): number | undefined => {
  const parsed = parseAmount(typed);

  return parsed.ok && parsed.value !== null ? parsed.value : undefined;
};

// Only what was given: the routes read a missing key as "use the default".
const compact = (body: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined && value !== null));

export type OnboardDraft = {
  personId: string | null;
  serviceId: string;
  planId: string;
  packageId: string;
  amount: string;
  method: string;
  reference: string;
  accessUser: string;
  accessPassword: string;
};

export const onboardProblems = (draft: OnboardDraft): Problem[] =>
  problemsOf([
    ['person', !draft.personId],
    ['service', !draft.serviceId],
    // A package means a payment, and a payment needs its method.
    ['method', draft.packageId !== '' && !draft.method],
    ['amount', draft.packageId !== '' && !parseAmount(draft.amount).ok],
  ]);

export const onboardBody = (draft: OnboardDraft): Record<string, unknown> =>
  compact({
    person: draft.personId,
    service: draft.serviceId,
    servicePlan: text(draft.planId),
    accessUser: text(draft.accessUser),
    // Not trimmed: it is typed for the customer, as they will type it.
    accessPassword: draft.accessPassword.trim() === '' ? undefined : draft.accessPassword,
    // Without a package there is no payment yet: the subscription waits for it.
    ...(draft.packageId
      ? { pricePackage: draft.packageId, amount: amountValue(draft.amount), method: draft.method, reference: text(draft.reference) }
      : {}),
  });

/**
 * What the person already holds of a service, as the route will find it
 * (records.ts, `findOpenSubscription`): the newest PENDING or ACTIVE one. The
 * alta says it before saving (#225). A PENDING one is a form sent twice and is
 * reused; an ACTIVE one means a second account — allowed, families share one —
 * and is asked twice. `open` comes newest first.
 */
export const openSubscriptionFor = <T extends { status: string | null; serviceId: string | null }>(open: T[], serviceId: string): T | null =>
  serviceId === '' ? null : (open.find((row) => row.serviceId === serviceId && (row.status === 'PENDING' || row.status === 'ACTIVE')) ?? null);

/**
 * The package's list when it is not the customer's, or null: what the route
 * warns about after saving (`TIER_MISMATCH`), said under the package (#225).
 * Only against a list the customer has, as the route does.
 */
export const otherTier = (pkg: { priceTier: string | null } | null, customerTier: string | null | undefined): string | null =>
  pkg?.priceTier && customerTier && pkg.priceTier !== customerTier ? pkg.priceTier : null;

export type PaymentDraft = { packageId: string; amount: string; method: string; reference: string; paidOn: string; notes: string };

export const paymentProblems = (draft: PaymentDraft, now = new Date()): Problem[] =>
  problemsOf([
    ['package', !draft.packageId],
    ['method', !draft.method],
    ['amount', !parseAmount(draft.amount).ok],
    // Registered once it happened: a day ahead is a typo.
    ['date', draft.paidOn !== '' && (dayToIso(draft.paidOn) === null || draft.paidOn > dayOf(now))],
  ]);

export const paymentBody = (subscriptionId: string, draft: PaymentDraft, now = new Date()): Record<string, unknown> =>
  compact({
    subscription: subscriptionId,
    pricePackage: draft.packageId,
    amount: amountValue(draft.amount),
    method: draft.method,
    reference: text(draft.reference),
    // Today, or nothing, is "now", which the route fills in to the second.
    paidAt: draft.paidOn === '' || draft.paidOn === dayOf(now) ? undefined : (dayToIso(draft.paidOn) ?? undefined),
    notes: text(draft.notes),
  });

export type QuoteDraft = { packageId: string; amount: string };

export const quoteProblems = (draft: QuoteDraft): Problem[] =>
  problemsOf([
    ['package', !draft.packageId],
    ['amount', !parseAmount(draft.amount).ok],
  ]);

export const quoteBody = (personId: string, draft: QuoteDraft): Record<string, unknown> =>
  compact({ person: personId, stage: 'QUOTED', pricePackage: draft.packageId, amount: amountValue(draft.amount) });

export const lostProblems = (reason: string): Problem[] =>
  problemsOf([['reason', !(LOST_REASONS as readonly string[]).includes(reason)]]);

export const lostBody = (personId: string, reason: string): Record<string, unknown> => ({
  person: personId,
  stage: 'LOST',
  lostReason: reason,
});

export type FollowUpDraft = { title: string; dueOn: string; details: string };

export const followUpProblems = (draft: FollowUpDraft): Problem[] =>
  problemsOf([
    ['title', draft.title.trim() === ''],
    ['date', draft.dueOn !== '' && dayToIso(draft.dueOn) === null],
  ]);

/** The task is for whoever presses the button: it lands in their "My tasks". */
/** The follow-up task; from a conversation, linked to it too (2026-09-26). */
export const followUpBody = (personId: string, draft: FollowUpDraft, conversationId: string | null = null): Record<string, unknown> =>
  compact({
    person: personId,
    conversation: conversationId ?? undefined,
    title: draft.title.trim(),
    body: text(draft.details),
    dueAt: draft.dueOn === '' ? undefined : (dayToIso(draft.dueOn) ?? undefined),
    assignTo: 'caller',
  });

export type Outcome =
  | { kind: 'failed'; error: string | null; message: RouteMessage | null }
  | {
      kind: 'done';
      warning: string | null;
      skipped: string | null;
      body: Record<string, unknown>;
      /** The same as `warning` and `skipped`, as codes the page words in the viewer's language (messages.ts). */
      warnings: RouteMessage[];
      skippedMessage: RouteMessage | null;
    };

const nonEmpty = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value : null);

/**
 * A message code as a route sends it (handlers/messages.ts). Anything else reads
 * as none, and the page falls back to the route's English. An unknown code
 * passes: the page that words it checks the code.
 */
export const routeMessageOf = (value: unknown): RouteMessage | null => {
  if (typeof value !== 'object' || value === null) return null;

  const { code, params } = value as { code?: unknown; params?: unknown };

  if (typeof code !== 'string' || code === '') return null;

  const values =
    typeof params === 'object' && params !== null
      ? Object.fromEntries(Object.entries(params).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      : null;

  return values ? { code: code as MessageCode, params: values } : { code: code as MessageCode };
};

/**
 * A route's answer, read the same way by every form. A route that refuses
 * answers `ok: false` with an `error`; a `warning` is a success the agent
 * should read (a second subscription, a missing employee); `skipped` is a
 * move that had nothing to do.
 */
export const outcomeOf = (answer: unknown): Outcome => {
  if (typeof answer !== 'object' || answer === null) return { kind: 'failed', error: null, message: null };

  const body = answer as Record<string, unknown>;

  if (body.ok === false) return { kind: 'failed', error: nonEmpty(body.error), message: routeMessageOf(body.errorMessage) };

  return {
    kind: 'done',
    warning: nonEmpty(body.warning),
    skipped: nonEmpty(body.skipped),
    body,
    warnings: Array.isArray(body.warningMessages)
      ? body.warningMessages.map(routeMessageOf).filter((message): message is RouteMessage => message !== null)
      : [],
    skippedMessage: routeMessageOf(body.skippedMessage),
  };
};
