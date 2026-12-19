import { msg, type useTranslate } from 'twenty-sdk/front-component';

import { type MessageCode, type RouteMessage, type Thing, said } from 'src/logic-functions/handlers/messages';
import type { Stage } from 'src/logic-functions/handlers/stages';
import { STAGE_LABELS } from 'src/ui/stage-labels';

// What the routes say to a person, in the viewer's language (the why is in
// handlers/messages.ts).
//
// The strings go through `msg`, as in stage-labels.ts: the extractor reads a
// `t('…')` only inside a front component, and drops from the locale files
// every key it does not see. And they are worded without addressing anyone,
// though the whole app speaks with «tú» since #237: the same sentence shows in
// forms and panels.

type Descriptor = ReturnType<typeof msg>;
type Translate = ReturnType<typeof useTranslate>['t'];

const MESSAGES: Record<MessageCode, Descriptor> = {
  REQUIRED: msg('Something the form had to send is missing.'),
  AMOUNT_UNREADABLE: msg('The amount cannot be read; it is written like 1.000,50.'),
  NOT_FOUND: msg('{thing} no longer exists; it may have been deleted.'),
  SERVICE_OTHER_PLATFORM: msg('The service «{service}» belongs to another platform.'),
  SERVICE_WITHOUT_PLATFORM: msg('The service «{service}» has no platform; the owner sets it in the catalog.'),
  PACKAGE_OTHER_PLAN: msg('The package «{package}» is not one of the chosen plan.'),
  PLAN_OTHER_SERVICE: msg('The plan «{plan}» is not one of the service «{service}».'),
  PACKAGE_OTHER_SERVICE: msg('The package «{package}» is of another service than the subscription.'),
  SUBSCRIPTION_NOT_CREATED: msg('The subscription could not be created.'),
  PAYMENT_NOT_CREATED: msg('The payment could not be created.'),
  ONLY_LEAD_CAN_BE_LOST: msg('Only a lead can be marked as lost; this customer is in «{stage}».'),
  PENDING_REUSED: msg('There already was a pending subscription to {service} for {customer}; that one was used.'),
  ACTIVE_EXISTS: msg('There already is an active subscription to {service} for {customer}; a second one was created.'),
  TIER_MISMATCH: msg('The package is on the {packageTier} list, but {customer} is on the {customerTier} list.'),
  ADMIN_ONLY: msg('Only an administrator (with the Applications permission) can do this.'),
  CUSTOMER_BLOCKED: msg('No sale, quote or payment is registered for {customer}: they are in the «Blocked» stage.'),
  SUBSCRIPTION_CANCELLED: msg('The subscription is cancelled: a payment does not bring it back. To sell to them again, it takes a new subscription.'),
};

const THINGS: Record<Thing, Descriptor> = {
  SERVICE: msg('The service'),
  PACKAGE: msg('The package'),
  PLAN: msg('The plan'),
  PERSON: msg('The customer'),
  SUBSCRIPTION: msg('The subscription'),
  PLATFORM: msg('The platform'),
};

/** The price lists, by their option value (person-price-tier.field.ts). */
const TIERS: Record<string, Descriptor> = { STANDARD: msg('Standard'), DISCOUNT: msg('Discount') };

const NO_STAGE = msg('no stage');
const THE_CUSTOMER = msg('the customer');
const THIS_SERVICE = msg('this service');

/**
 * Every string of this file. The extractor reads only the files that define
 * components, so the onboard form names them too (`ROUTE_WORDS_FOR_THE_CATALOG`),
 * and route-messages.test.ts keeps both lists equal.
 */
export const ROUTE_WORDS: Descriptor[] = [
  ...Object.values(MESSAGES),
  ...Object.values(THINGS),
  ...Object.values(TIERS),
  NO_STAGE,
  THE_CUSTOMER,
  THIS_SERVICE,
];

const known = (code: string): code is MessageCode => Object.prototype.hasOwnProperty.call(MESSAGES, code);

const lookup = <T>(table: Record<string, T>, key: string): T | undefined =>
  Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;

/** The values, worded: kinds of record, stages and price lists in the viewer's language, and a missing name said as such. */
const wordValues = (t: Translate, params: Record<string, string>): Record<string, string> => {
  const values = { ...params };
  const thing = params.thing === undefined ? undefined : lookup<Descriptor>(THINGS, params.thing);
  const stage = params.stage === undefined ? undefined : lookup<Descriptor>(STAGE_LABELS as Record<Stage, Descriptor>, params.stage);

  if (thing) values.thing = t(thing);
  if (params.stage !== undefined) values.stage = t(stage ?? NO_STAGE);

  for (const key of ['packageTier', 'customerTier']) {
    const tier = params[key] === undefined ? undefined : lookup<Descriptor>(TIERS, params[key]);

    if (tier) values[key] = t(tier);
  }

  if (params.customer !== undefined && params.customer.trim() === '') values.customer = t(THE_CUSTOMER);
  if (params.service !== undefined && params.service.trim() === '') values.service = t(THIS_SERVICE);

  return values;
};

/** A route's message in the viewer's language; the route's own English when the page does not know the code. */
export const sayRoute = (t: Translate, message: RouteMessage | null | undefined, english: string | null): string | null =>
  message && known(message.code) ? t(MESSAGES[message.code], wordValues(t, message.params ?? {})) : english;

/** A success's warnings, each in the viewer's language, on one line; the route's English when none came as a known code. */
export const sayWarnings = (t: Translate, warnings: RouteMessage[], english: string | null): string | null => {
  const worded = warnings.map((warning) => sayRoute(t, warning, null)).filter((text): text is string => !!text);

  return worded.length > 0 ? worded.join(' · ') : english;
};

/**
 * What the route would answer, said before anything is sent (#224): the forms
 * do not offer to sell to a blocked customer nor to charge a cancelled
 * subscription, and they say why in the route's own words.
 */
export const sayBlocked = (t: Translate, customer: string): string => sayRoute(t, said('CUSTOMER_BLOCKED', { customer }), null) ?? '';

export const sayCancelled = (t: Translate): string => sayRoute(t, said('SUBSCRIPTION_CANCELLED'), null) ?? '';
