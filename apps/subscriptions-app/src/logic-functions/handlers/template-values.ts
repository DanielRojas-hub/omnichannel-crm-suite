import { dayOf } from './dates';
import { type Money, formatAmount } from './money';
import { personName } from './names';
import { type Client } from './records';
import { subscriptionToRenew } from './renewal';

// A WhatsApp template's slots, filled with what the app knows of the customer.
//
// Two callers. The catalog's notification steps (automations/catalog.ts) fill
// a template in a workflow, with the workflow's own variables. And the Chat
// inbox (2026-09-26): when an agent picks an approved template in the composer,
// it asks the `template-values` route for the values, shows the whole message
// with them, and lets the agent correct any before sending. Both read a slot
// the same way: by what its name means.
//
// BY MEANING, NOT BY POSITION
// A named template (`{{customer_name}}`, `{{monto}}`) says what each slot
// means, so the slot is filled by meaning: whatever the owner called the
// variable, in English or Spanish, with or without underscores. A numbered one
// (`{{1}}`, `{{2}}`) says nothing: the catalog fills it in the order the
// runbook documents for each notification; the inbox guesses that order from
// the template's name and text (`positionalOrder`) and, when it cannot tell,
// fills only `{{1}}` with the customer's name. The agent sees the result
// before sending and can change it.

/** What the app knows about a customer, by meaning. */
export type KnownValues = Partial<Record<'customer' | 'service' | 'platform' | 'expiresOn' | 'amount' | 'daysLeft' | 'timeLeft', string>>;

export type Meaning = keyof KnownValues;

const SYNONYMS: Record<Meaning, string[]> = {
  customer: ['customer', 'customername', 'name', 'nombre', 'cliente', 'nombrecliente', 'firstname', 'contact', 'contactname'],
  service: ['service', 'servicename', 'servicio', 'plan', 'product', 'producto', 'subscription', 'suscripcion'],
  platform: ['platform', 'platformname', 'plataforma', 'company', 'empresa', 'brand', 'marca'],
  expiresOn: ['paiduntil', 'expires', 'expiresat', 'expireson', 'expiry', 'expiration', 'expirationdate', 'duedate', 'date', 'fecha', 'vence', 'vencimiento', 'fechavencimiento', 'until', 'hasta', 'validuntil'],
  amount: ['amount', 'monto', 'price', 'precio', 'total', 'importe', 'valor'],
  daysLeft: ['daysleft', 'days', 'dias', 'diasrestantes'],
  timeLeft: ['timeleft', 'tiemporestante', 'remaining', 'restante', 'falta'],
};

const normalizeVariableName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** What a slot means, from its name; none for `{{1}}` or a name nobody would guess. */
export const meaningOf = (name: string): Meaning | null => {
  const key = normalizeVariableName(name);

  return (Object.keys(SYNONYMS) as Meaning[]).find((meaning) => SYNONYMS[meaning].includes(key)) ?? null;
};

/**
 * The order the numbered slots of a template follow, guessed from its name and
 * text: the two notifications the runbook documents — payment received
 * (customer, amount, service, expiry date) and expiry reminder (customer,
 * service, expiry date, days left) — else only the customer, first.
 */
export const positionalOrder = (templateName: string, bodyText: string): Meaning[] => {
  // `payment_received` is two words: the underscore would glue them for `\b`.
  const text = `${templateName} ${bodyText}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ');

  if (/\b(pago|pagos|payment|paid|recibimos|recibido|received)\b/.test(text)) return ['customer', 'amount', 'service', 'expiresOn'];
  if (/\b(vence|vencer|vencimiento|expira|expires|expiry|reminder|recordatorio|renueva|renovar|renew|renewal)\b/.test(text)) {
    return ['customer', 'service', 'expiresOn', 'daysLeft'];
  }

  return ['customer'];
};

/**
 * A template's slots filled for the inbox, by variable name: by meaning when
 * the name says it, by `order` when it is a number, and left out otherwise —
 * as is a slot whose value the app does not know. Nothing is guessed from the
 * position of a named slot: `{{monto}}` never gets the customer's name.
 */
export const fillByMeaning = (variableNames: string[], known: KnownValues, order: Meaning[]): Record<string, string> => {
  const filled: Record<string, string> = {};

  for (const name of variableNames) {
    const meaning = meaningOf(name) ?? (/^\d+$/.test(name.trim()) ? (order[Number(name.trim()) - 1] ?? null) : null);
    const value = meaning ? (known[meaning] ?? '').trim() : '';

    if (value !== '') filled[name] = value;
  }

  return filled;
};

/** What the route reads of a customer to fill a template. */
export type CustomerFacts = {
  name: string;
  platform: string | null;
  /** The quoted amount: the price when nothing was paid yet. */
  quotedAmount: Money | null;
  subscriptions: { id: string; status: string | null; expiresAt: string | null; isTrial: boolean; serviceName: string | null }[];
  /** The last confirmed payment. */
  lastPayment: Money | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Left until `expiresAt`: `90 min`, `5 h`, `3 d`. Empty once it passed. */
const timeLeftUntil = (expiresAt: string | null, now: Date): string => {
  const at = expiresAt ? Date.parse(expiresAt) : Number.NaN;

  if (Number.isNaN(at) || at <= now.getTime()) return '';

  const minutes = Math.ceil((at - now.getTime()) / 60_000);

  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.ceil(minutes / 60)} h`;

  return `${Math.ceil(minutes / (24 * 60))} d`;
};

/**
 * The values by meaning. The subscription is the one a renewal would pay —
 * the live one that expires first, else the one that lapsed last — and, for
 * someone on trial with nothing paid, their live trial. The amount is the last
 * confirmed payment, else what was quoted.
 */
export const knownValuesOf = (facts: CustomerFacts, now: Date): KnownValues => {
  const paid = facts.subscriptions.filter((row) => !row.isTrial);
  const renewal = subscriptionToRenew(paid);
  const trial = facts.subscriptions
    .filter((row) => row.isTrial && row.status === 'ACTIVE')
    .sort((a, b) => (a.expiresAt ?? '9999').localeCompare(b.expiresAt ?? '9999'))[0];
  const current = renewal ? paid.find((row) => row.id === renewal.id) : trial;
  const expiresAt = current?.expiresAt ?? null;
  const at = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  const daysLeft = Number.isNaN(at) || at <= now.getTime() ? '' : String(Math.ceil((at - now.getTime()) / DAY_MS));

  return {
    customer: facts.name,
    platform: facts.platform ?? '',
    service: current?.serviceName ?? '',
    expiresOn: dayOf(expiresAt),
    daysLeft,
    timeLeft: timeLeftUntil(expiresAt, now),
    amount: formatAmount(facts.lastPayment ?? facts.quotedAmount),
  };
};

type RawMoney = { amountMicros: number | string | null; currencyCode: string | null } | null | undefined;

const moneyOf = (value: RawMoney): Money | null => {
  const micros = value?.amountMicros;

  return micros !== null && micros !== undefined && micros !== '' && Number.isFinite(Number(micros)) && value?.currencyCode
    ? { amountMicros: Number(micros), currencyCode: value.currencyCode }
    : null;
};

type Connection<T> = { edges?: { node: T }[] } | null | undefined;

const nodes = <T>(connection: unknown): T[] => ((connection as Connection<T>)?.edges ?? []).map((edge) => edge.node);

/**
 * What the route needs of a person, in three reads side by side. Never the
 * person's money totals nor the payment's commission or business amounts,
 * which the Agent does not read: the route runs with the caller's role, and a
 * query that names a hidden field is refused whole.
 */
export const loadCustomerFacts = async (client: Client, personId: string): Promise<CustomerFacts | null> => {
  const [people, subscriptions, payments] = await Promise.all([
    client.query({
      people: {
        __args: { filter: { id: { eq: personId } }, first: 1 },
        edges: {
          node: {
            id: true,
            name: { firstName: true, lastName: true },
            platform: { name: true },
            quotedAmount: { amountMicros: true, currencyCode: true },
          },
        },
      },
    }),
    client.query({
      subscriptions: {
        __args: { filter: { and: [{ personId: { eq: personId } }, { status: { in: ['ACTIVE', 'EXPIRED'] } }] }, first: 50 },
        edges: { node: { id: true, status: true, expiresAt: true, isTrial: true, service: { name: true } } },
      },
    }),
    client.query({
      payments: {
        __args: {
          filter: { and: [{ personId: { eq: personId } }, { status: { eq: 'CONFIRMED' } }] },
          orderBy: [{ paidAt: 'DescNullsLast' }],
          first: 1,
        },
        edges: { node: { id: true, amount: { amountMicros: true, currencyCode: true } } },
      },
    }),
  ]);
  const person = nodes<{
    id: string;
    name: { firstName: string | null; lastName: string | null } | null;
    platform: { name: string | null } | null;
    quotedAmount: RawMoney;
  }>(people.people)[0];

  if (!person) return null;

  return {
    name: personName(person),
    platform: person.platform?.name ?? null,
    quotedAmount: moneyOf(person.quotedAmount),
    subscriptions: nodes<{ id: string; status: string | null; expiresAt: string | null; isTrial: boolean | null; service: { name: string | null } | null }>(
      subscriptions.subscriptions,
    ).map((row) => ({ id: row.id, status: row.status, expiresAt: row.expiresAt, isTrial: row.isTrial === true, serviceName: row.service?.name ?? null })),
    lastPayment: moneyOf(nodes<{ amount: RawMoney }>(payments.payments)[0]?.amount),
  };
};
