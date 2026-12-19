// The recommended workflows, as data.
//
// Twenty cannot ship a workflow in an app manifest (no `defineWorkflow`, no
// `workflows` key — docs/pendientes.md), so the app ships its *actions* and
// this catalog describes how to wire them. `install.ts` turns each spec into
// `createWorkflow` → trigger → steps → activate, through the same mutations the
// editor uses; the result is a normal workflow the owner can open and change.
//
// Everything a workspace may want to tune is a step input the owner can edit
// afterwards: the message texts, the template, the inbox, the schedule. The
// catalog only decides the shape.
//
// Step ids are fixed per workflow (uuid v5 of the key) so variable references
// such as `{{<stepId>.personId}}` can be written before anything exists, and
// so a re-run of the installer finds the same ids.

import { createHash } from 'node:crypto';

import { type KnownValues, meaningOf } from '../template-values';

import { clock, toUtc } from './schedule';

/** An existing SELECT field, as `object.field`: a form offers its options. */
export type SelectSource = 'payment.method' | 'payout.method' | 'opportunity.lostReason';

export type FormField =
  | {
      name: string;
      label: string;
      type: 'TEXT' | 'NUMBER' | 'DATE' | 'RECORD';
      objectName?: string;
      placeholder?: string;
    }
  | {
      name: string;
      label: string;
      /**
       * A dropdown with the options of `field`: the action gets the chosen
       * value (`ZELLE`), what the text field asked the agent to type.
       */
      type: 'SELECT';
      field: SelectSource;
      /** The text field it stays when `field` is not found, so the form never loses it. */
      textLabel: string;
      placeholder?: string;
    };

/**
 * One condition over the workflow context, the way Twenty's FILTER step and
 * the database-event trigger evaluate it (`evaluate-filter-conditions.util.ts`):
 * `type` picks the comparison — SELECT and ARRAY compare against a JSON array
 * (`'["ACTIVE"]'`), TEXT and UUID against the plain string, IS_EMPTY /
 * IS_NOT_EMPTY ignore the value. For a date, DATE_TIME and not TEXT: its
 * IS_EMPTY asks `isDefined`, while TEXT's asks `isNonEmptyString`, which
 * answers "empty" for a `Date` object and would let an applied payment
 * through. `path` is the variable being tested, e.g.
 * `{{trigger.properties.after.status}}`.
 */
export type TriggerFilter = {
  path: string;
  type: 'SELECT' | 'TEXT' | 'UUID' | 'BOOLEAN' | 'NUMBER' | 'ARRAY' | 'DATE_TIME';
  operand: 'IS' | 'IS_NOT' | 'IS_EMPTY' | 'IS_NOT_EMPTY' | 'CONTAINS' | 'DOES_NOT_CONTAIN';
  value?: string;
};

export type StepSpec =
  | {
      kind: 'function';
      key: string;
      name: string;
      functionName: string;
      input: Record<string, unknown>;
      continueOnFailure?: boolean;
    }
  | { kind: 'form'; key: string; name: string; fields: FormField[] }
  | { kind: 'iterator'; key: string; name: string; items: string; loop: StepSpec[] }
  /** Native FILTER step: the run stops here, quietly, when the conditions fail. */
  | { kind: 'filter'; key: string; name: string; filters: TriggerFilter[] }
  /**
   * Native Search Records: the `objectName` records whose id is in the list
   * `ids` names, sorted by `sortBy` ascending. A loop over its `all` knows the
   * object, so `currentItem` has fields in the editor and a record input fed
   * `currentItem.id` reads "Subscription".
   */
  | { kind: 'search'; key: string; name: string; objectName: string; ids: string; sortBy: string };

export type TriggerSpec =
  | {
      type: 'DATABASE_EVENT';
      name: string;
      eventName: string;
      /** For `updated`/`upserted`: fire only when one of these fields changed. */
      fields?: string[];
      /** Evaluated before a run exists: a non-matching record is skipped for free. */
      filter?: TriggerFilter[];
    }
  | { type: 'CRON'; name: string; hour: number; minute: number }
  | { type: 'CRON'; name: string; everyMinutes: number }
  /** A raw cron expression, for what the other two cannot say ("the first of the month"). */
  | { type: 'CRON'; name: string; pattern: string }
  | {
      type: 'MANUAL';
      name: string;
      icon: string;
      isPinned: boolean;
      availability: { type: 'GLOBAL' } | { type: 'SINGLE_RECORD'; objectNameSingular: string };
    };

export type WorkflowSpec = {
  key: string;
  name: string;
  /** What it does, in the settings panel: said only of what it really does (#242). */
  purpose: string;
  /** What it adds when it can talk to the customer; `purpose` carries it only then. */
  tells?: string;
  trigger: TriggerSpec;
  steps: StepSpec[];
};

/** What the installer knows about the workspace when it builds the specs. */
export type CatalogContext = {
  /** Present when the Chat app is installed: its notification actions exist. */
  chat: null | {
    /** Twenty record id of the `chatInbox` to notify from. */
    inboxId: string | null;
    paymentTemplate: TemplateChoice | null;
    reminderTemplate: TemplateChoice | null;
  };
  messages?: Partial<Record<'payment' | 'reminder' | 'expired' | 'trialEnding' | 'trialEnded' | 'welcome', string>>;
  /** The business's zone and its offset from UTC, in minutes, when the workflows are built (schedule.ts). UTC when absent. */
  schedule?: { timeZone: string; offsetMinutes: number };
};

export type TemplateChoice = { id: string; variableNames: string[] };

const NAMESPACE = 'subscriptions-app/automations';

/** Deterministic uuid (v5 shape) from a key, so ids survive re-installs. */
export const stableId = (key: string): string => {
  const hex = createHash('sha1').update(`${NAMESPACE}:${key}`).digest('hex');

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

export const ref = (stepKey: string, path: string): string => `{{${stableId(stepKey)}.${path}}}`;

/**
 * A RECORD field of a form, down to its id. The editor resolves a form record
 * only through one of its fields (`search-variable-in-output-schema.ts`), so
 * `{{form.pricePackage}}` is a "Not Found" chip while `.id` names the object.
 * The action gets the id either way: `asId` reads a string or a record.
 */
export const recordRef = (formKey: string, field: string): string => ref(formKey, `${field}.id`);

/** A SELECT value the filter engine parses: the option wrapped in a JSON array. */
export const selectValue = (option: string): string => JSON.stringify([option]);

/**
 * The `{ stepFilterGroups, stepFilters }` shape shared by the FILTER step and
 * the trigger filter: one AND group, one filter per condition, ids derived
 * from `key` so a reinstall produces the same document. `fieldMetadataIdOf`
 * names the field a condition tests; only the editor reads it, to label a
 * SELECT value with its option.
 */
export const stepFilterInput = (
  key: string,
  filters: TriggerFilter[],
  fieldMetadataIdOf: (filter: TriggerFilter) => string | undefined = () => undefined,
): { stepFilterGroups: Record<string, unknown>[]; stepFilters: Record<string, unknown>[] } => {
  const groupId = stableId(`${key}/filter-group`);

  return {
    stepFilterGroups: [{ id: groupId, logicalOperator: 'AND', positionInStepFilterGroup: 0 }],
    stepFilters: filters.map((filter, index) => {
      const fieldMetadataId = fieldMetadataIdOf(filter);

      return {
        id: stableId(`${key}/filter/${index}`),
        type: filter.type,
        stepOutputKey: filter.path,
        operand: filter.operand,
        value: filter.value ?? '',
        stepFilterGroupId: groupId,
        positionInStepFilterGroup: index,
        ...(fieldMetadataId ? { fieldMetadataId } : {}),
      };
    }),
  };
};

const PREFIX = 'Subscriptions · ';

const DEFAULT_MESSAGES = {
  payment:
    'Hi {{customer}}, we received your payment of {{amount}} for {{service}}. Your subscription is active until {{expiresOn}}. Thank you!',
  reminder:
    'Hi {{customer}}, your {{service}} subscription expires in {{daysLeft}} day(s), on {{expiresOn}}. Reply here to renew.',
  expired:
    'Hi {{customer}}, your {{service}} subscription has expired. Reply here to renew and we will reactivate it right away.',
  trialStarted: 'Hi {{customer}}, your {{service}} trial is on: {{timeLeft}} left. Reply here to buy a package and keep watching.',
  trialEnding: 'Hi {{customer}}, your {{service}} trial ends in {{timeLeft}}. Reply here to buy a package and keep watching.',
  trialEnded: 'Hi {{customer}}, your {{service}} trial is over. Reply here to buy a package and we will activate it right away.',
  welcome: 'Welcome, {{customer}}! Your account is ready. Reply here whenever you need help.',
};

/** Replace the catalog placeholders with the workflow variables of a step. */
const fill = (text: string, values: Record<string, string>): string =>
  Object.entries(values).reduce((out, [key, value]) => out.split(`{{${key}}}`).join(value), text);

// A named template (`{{customer_name}}`, `{{monto}}`) says what each slot
// means, so the slot is filled by meaning (`meaningOf`, shared with the inbox's
// template values: handlers/template-values.ts). A positional template
// (`{{1}}`, `{{2}}`) says nothing, so its slots are filled in the order
// documented in the runbook. Unknown names fall back to that order too.

/** A template's slots filled by name when the name says something, by position otherwise. */
export const templateVariables = (
  template: TemplateChoice,
  known: KnownValues,
  candidates: string[],
): Record<string, string> =>
  Object.fromEntries(
    template.variableNames.slice(0, 6).map((raw, index) => {
      const meaning = meaningOf(raw);
      const value = (meaning && known[meaning]) || candidates[index] || '';

      return [`variable${index + 1}`, value];
    }),
  );

const notifyStep = (
  key: string,
  name: string,
  context: CatalogContext,
  {
    personRef,
    template,
    message,
    known,
    candidates,
  }: {
    personRef: string;
    template: TemplateChoice | null;
    message: string;
    known: KnownValues;
    candidates: string[];
  },
): StepSpec | null => {
  if (!context.chat) return null;

  if (template) {
    return {
      kind: 'function',
      key,
      name,
      functionName: 'chat-notify-template',
      input: { person: personRef, template: template.id, ...templateVariables(template, known, candidates) },
      continueOnFailure: true,
    };
  }

  if (!context.chat.inboxId) return null;

  return {
    kind: 'function',
    key,
    name,
    functionName: 'chat-notify-message',
    input: { person: personRef, inbox: context.chat.inboxId, content: message },
    continueOnFailure: true,
  };
};

const compact = (steps: (StepSpec | null)[]): StepSpec[] => steps.filter((step): step is StepSpec => step !== null);

export const buildCatalog = (context: CatalogContext): WorkflowSpec[] => {
  const messages = { ...DEFAULT_MESSAGES, ...(context.messages ?? {}) };

  // The hour in the business's zone, turned into the UTC one Twenty runs (schedule.ts).
  const { timeZone, offsetMinutes } = context.schedule ?? { timeZone: 'UTC', offsetMinutes: 0 };
  const daily = (hour: number, minute: number): TriggerSpec => {
    const utc = toUtc(hour, minute, offsetMinutes);

    return { type: 'CRON', name: `Every day at ${clock(hour, minute)} (${timeZone})`, hour: utc.hour, minute: utc.minute };
  };
  // The 1st, there. Far east of UTC its morning is still the last day of the
  // month before in UTC, which a cron cannot name: there it runs on the 2nd.
  const firstOfTheMonth = (hour: number, minute: number): TriggerSpec => {
    const utc = toUtc(hour, minute, offsetMinutes);

    return {
      type: 'CRON',
      name: `The 1st of the month at ${clock(hour, minute)} (${timeZone})`,
      pattern: `${utc.minute} ${utc.hour} ${Math.max(1, 1 + utc.dayShift)} * *`,
    };
  };
  const apply = 'payment-received/apply';
  const find = 'expiring/find';
  const iterate = 'expiring/each';
  const describe = 'expired/describe';
  const describeTrial = 'trial-ended/describe';
  const describeStarted = 'trial-started/describe';
  const findTrials = 'trial-ending/find';
  const iterateTrials = 'trial-ending/each';
  const describeDue = 'expiring/describe';
  const describeEnding = 'trial-ending/describe';
  const search = 'expiring/search';
  const searchTrials = 'trial-ending/search';

  // The two reminder loops walk subscriptions, not the action's list: Twenty
  // keeps only "an array" of a declared list (`input-schema-to-output-schema.ts`),
  // so its items have no fields in the editor, while a Search Records knows
  // its object. The action still decides who is reminded; the search fetches
  // those, in the same order.
  const searchFor = (key: string, findKey: string): StepSpec => ({
    kind: 'search',
    key,
    name: 'Search subscriptions',
    objectName: 'subscription',
    ids: ref(findKey, 'subscriptionIds'),
    sortBy: 'expiresAt',
  });

  // Inside the loops the text reads the subscription through
  // `describe-subscription`, the action the event workflows use, so its chips
  // say "Customer" and "Service". The loop item still drives the marks: a
  // describe that fails costs the text, never the mark.
  const describeItem = (key: string, iterator: string, notify: StepSpec | null): StepSpec | null =>
    notify
      ? {
          kind: 'function',
          key,
          name: 'Describe the subscription',
          functionName: 'describe-subscription',
          input: { subscription: ref(iterator, 'currentItem.id') },
          continueOnFailure: true,
        }
      : null;
  const remind = notifyStep('expiring/notify', 'Remind the customer', context, {
    personRef: ref(describeDue, 'record.personId'),
    template: context.chat?.reminderTemplate ?? null,
    message: fill(messages.reminder, {
      customer: ref(describeDue, 'record.customerName'),
      service: ref(describeDue, 'record.serviceName'),
      daysLeft: ref(describeDue, 'record.daysLeft'),
      expiresOn: ref(describeDue, 'record.expiresOn'),
    }),
    known: {
      customer: ref(describeDue, 'record.customerName'),
      service: ref(describeDue, 'record.serviceName'),
      platform: ref(describeDue, 'record.platformName'),
      expiresOn: ref(describeDue, 'record.expiresOn'),
      daysLeft: ref(describeDue, 'record.daysLeft'),
    },
    // Positional order: customer, service, expiry date, days left.
    candidates: [
      ref(describeDue, 'record.customerName'),
      ref(describeDue, 'record.serviceName'),
      ref(describeDue, 'record.expiresOn'),
      ref(describeDue, 'record.daysLeft'),
    ],
  });
  const warn = notifyStep('trial-ending/notify', 'Warn the customer', context, {
    personRef: ref(describeEnding, 'record.personId'),
    template: null,
    message: fill(messages.trialEnding, {
      customer: ref(describeEnding, 'record.customerName'),
      service: ref(describeEnding, 'record.serviceName'),
      timeLeft: ref(describeEnding, 'record.timeLeft'),
    }),
    known: {},
    candidates: [],
  });

  const specs: WorkflowSpec[] = [
    {
      key: 'payment-received',
      name: `${PREFIX}Payment received`,
      purpose: 'A confirmed payment extends the subscription and earns the team its commission.',
      tells: 'It also tells the customer.',
      // `upserted` is "created or updated". A row created from the Payments
      // table is born empty — `status` comes from its defaultValue and nothing
      // else is set — and is filled cell by cell afterwards, so a `created`
      // trigger only ever sees a payment with no subscription, no package and
      // no amount (#84). What stops that empty row is the filter, not the
      // watched fields: on a create the diff is against `{}`, so every one of
      // them counts as changed.
      trigger: {
        type: 'DATABASE_EVENT',
        name: 'Payment created or completed',
        eventName: 'payment.upserted',
        fields: ['subscriptionId', 'pricePackageId', 'amount', 'status'],
        filter: [
          { path: '{{trigger.properties.after.appliedAt}}', type: 'DATE_TIME', operand: 'IS_EMPTY' },
          { path: '{{trigger.properties.after.status}}', type: 'SELECT', operand: 'IS', value: selectValue('CONFIRMED') },
          { path: '{{trigger.properties.after.subscriptionId}}', type: 'UUID', operand: 'IS_NOT_EMPTY' },
          { path: '{{trigger.properties.after.pricePackageId}}', type: 'UUID', operand: 'IS_NOT_EMPTY' },
          // A trial is a payment of 0, not a payment without an amount: NUMBER's
          // IS_NOT_EMPTY asks `isDefined`, so 0 passes and an empty cell does not.
          { path: '{{trigger.properties.after.amount.amountMicros}}', type: 'NUMBER', operand: 'IS_NOT_EMPTY' },
        ],
      },
      steps: compact([
        {
          kind: 'function',
          key: apply,
          name: 'Apply payment to subscription',
          functionName: 'apply-payment',
          input: { payment: '{{trigger.properties.after.id}}' },
        },
        {
          kind: 'function',
          key: 'payment-received/commission',
          name: 'Register commission',
          functionName: 'accrue-commission',
          input: { payment: '{{trigger.properties.after.id}}' },
          continueOnFailure: true,
        },
        // A free trial is not "a payment of $0 received": "Trial started" tells it.
        //
        // And `applied` is the condition that has to come first: when the apply
        // fails it returns `isTrial: false` like everything else it cannot know
        // (`failure()`), so gating only on the trial let a failed payment
        // notify the customer with the name, the service and the amount blank.
        context.chat
          ? {
              kind: 'filter',
              key: 'payment-received/only-paid',
              name: 'Applied, and not a trial?',
              filters: [
                { path: ref(apply, 'applied'), type: 'BOOLEAN', operand: 'IS', value: 'true' },
                { path: ref(apply, 'isTrial'), type: 'BOOLEAN', operand: 'IS', value: 'false' },
              ],
            }
          : null,
        notifyStep('payment-received/notify', 'Tell the customer', context, {
          personRef: ref(apply, 'personId'),
          template: context.chat?.paymentTemplate ?? null,
          message: fill(messages.payment, {
            customer: ref(apply, 'customerName'),
            service: ref(apply, 'serviceName'),
            amount: ref(apply, 'amountFormatted'),
            expiresOn: ref(apply, 'expiresOn'),
          }),
          known: {
            customer: ref(apply, 'customerName'),
            service: ref(apply, 'serviceName'),
            platform: ref(apply, 'platformName'),
            amount: ref(apply, 'amount'),
            expiresOn: ref(apply, 'expiresOn'),
          },
          // Positional order: customer, amount, service, new expiry.
          candidates: [ref(apply, 'customerName'), ref(apply, 'amount'), ref(apply, 'serviceName'), ref(apply, 'expiresOn')],
        }),
      ]),
    },
    {
      key: 'expiring-soon',
      name: `${PREFIX}Subscription expiring soon`,
      purpose: 'Every morning, the customers whose subscription expires in the next few days are put up for renewal.',
      tells: 'It also reminds them.',
      trigger: daily(9, 0),
      steps: [
        {
          kind: 'function',
          key: find,
          name: 'Find expiring subscriptions',
          functionName: 'find-expiring-subscriptions',
          input: { trials: false },
        },
        searchFor(search, find),
        {
          kind: 'iterator',
          key: iterate,
          name: 'For each expiring subscription',
          items: ref(search, 'all'),
          // LA MARCA VA PRIMERO, antes del aviso (#341). Si el trabajo se corta
          // entre los dos, el siguiente cron no lo vuelve a elegir: se pierde un
          // recordatorio en vez de mandarlo dos veces, como con los adjuntos y
          // con «Pago recibido». Un aviso que falla ya se marcaba igual
          // (`continueOnFailure`), y si la marca falla, la ejecución para y no
          // se avisa.
          loop: compact([
            {
              kind: 'function',
              key: 'expiring/mark',
              name: 'Mark reminder as sent',
              functionName: 'mark-reminder-sent',
              input: { subscription: ref(iterate, 'currentItem.id') },
            },
            describeItem(describeDue, iterate, remind),
            remind,
            {
              kind: 'function',
              key: 'expiring/renewal',
              name: 'Put the customer up for renewal',
              functionName: 'funnel-open-renewal',
              input: { subscription: ref(iterate, 'currentItem.id') },
              continueOnFailure: true,
            },
          ]),
        },
      ],
    },
    {
      key: 'expired',
      name: `${PREFIX}Subscription expired`,
      purpose: 'When a paid subscription lapses (the sweep runs every five minutes), its customer stays up for renewal and the team of their platform gets a task to win them back.',
      tells: 'It also tells the customer how to come back.',
      // The sweep is a cron of the app, not a workflow step: it marks EXPIRED
      // and this workflow listens to that change. That is what lets a two-hour
      // trial be told on time, instead of the next morning.
      trigger: {
        type: 'DATABASE_EVENT',
        name: 'Subscription expired',
        eventName: 'subscription.updated',
        fields: ['status'],
        filter: [{ path: '{{trigger.properties.after.status}}', type: 'SELECT', operand: 'IS', value: selectValue('EXPIRED') }],
      },
      // A trial that lapses is not a renewal: the filter stops the run, and the
      // prospect stays where the stale-leads sweep finds them.
      steps: compact([
        { kind: 'function', key: describe, name: 'Describe the subscription', functionName: 'describe-subscription', input: { subscription: '{{trigger.properties.after.id}}' } },
        { kind: 'filter', key: 'expired/only-paid', name: 'Paid subscription?', filters: [{ path: ref(describe, 'record.isTrial'), type: 'BOOLEAN', operand: 'IS', value: 'false' }] },
        notifyStep('expired/notify', 'Tell the customer', context, {
          personRef: ref(describe, 'record.personId'),
          template: null,
          message: fill(messages.expired, {
            customer: ref(describe, 'record.customerName'),
            service: ref(describe, 'record.serviceName'),
          }),
          known: {},
          candidates: [],
        }),
        {
          kind: 'function',
          key: 'expired/at-risk',
          name: 'Keep the customer up for renewal',
          functionName: 'funnel-move-by-subscription',
          input: { subscription: '{{trigger.properties.after.id}}', stage: 'AT_RISK' },
          continueOnFailure: true,
        },
        {
          kind: 'function',
          key: 'expired/task',
          name: 'Leave a win-back task',
          functionName: 'create-task',
          input: {
            title: fill('Recuperar: {{customer}}', { customer: ref(describe, 'record.customerName') }),
            body: 'La suscripción venció. Llámale o escríbele, y registra el pago cuando vuelva.',
            subscription: '{{trigger.properties.after.id}}',
            // Dated the moment it expired, like every task an automatic move
            // leaves (#229): undated, it never reached "Your tasks for today"
            // and the employee did not see it (#244). The event carries the
            // whole record, and `updatedAt` is when the sweep marked it.
            dueAt: '{{trigger.properties.after.updatedAt}}',
          },
          continueOnFailure: true,
        },
      ]),
    },
    {
      key: 'trial-started',
      name: `${PREFIX}Trial started`,
      purpose: 'A free trial was activated: tell the customer how long it lasts and how to buy.',
      // The same event "Payment moves the funnel" listens to; the trial is
      // told by the subscription, so the step describes it first.
      trigger: {
        type: 'DATABASE_EVENT',
        name: 'Free payment applied',
        eventName: 'payment.updated',
        fields: ['appliedAt'],
        // Only a free payment starts a trial: every other one used to start a
        // run too, all green and all for nothing (#242). NUMBER's IS compares
        // Number() of both sides, and Number(null) is 0: an empty amount is
        // stopped first.
        filter: [
          { path: '{{trigger.properties.after.appliedAt}}', type: 'TEXT', operand: 'IS_NOT_EMPTY' },
          { path: '{{trigger.properties.after.amount.amountMicros}}', type: 'NUMBER', operand: 'IS_NOT_EMPTY' },
          { path: '{{trigger.properties.after.amount.amountMicros}}', type: 'NUMBER', operand: 'IS', value: '0' },
        ],
      },
      steps: compact([
        { kind: 'function', key: describeStarted, name: 'Describe the subscription', functionName: 'describe-subscription', input: { subscription: '{{trigger.properties.after.subscriptionId}}' } },
        { kind: 'filter', key: 'trial-started/only-trials', name: 'A trial?', filters: [{ path: ref(describeStarted, 'record.isTrial'), type: 'BOOLEAN', operand: 'IS', value: 'true' }] },
        notifyStep('trial-started/notify', 'Tell the customer', context, {
          personRef: ref(describeStarted, 'record.personId'),
          template: null,
          message: fill(messages.trialStarted, {
            customer: ref(describeStarted, 'record.customerName'),
            service: ref(describeStarted, 'record.serviceName'),
            timeLeft: ref(describeStarted, 'record.timeLeft'),
          }),
          known: {},
          candidates: [],
        }),
      ]),
    },
    {
      key: 'trial-ended',
      name: `${PREFIX}Trial ended`,
      purpose: 'When a free trial runs out, offer the customer a package.',
      trigger: {
        type: 'DATABASE_EVENT',
        name: 'Subscription expired',
        eventName: 'subscription.updated',
        fields: ['status'],
        filter: [
          { path: '{{trigger.properties.after.status}}', type: 'SELECT', operand: 'IS', value: selectValue('EXPIRED') },
          { path: '{{trigger.properties.after.isTrial}}', type: 'BOOLEAN', operand: 'IS', value: 'true' },
        ],
      },
      steps: compact([
        context.chat
          ? { kind: 'function', key: describeTrial, name: 'Describe the subscription', functionName: 'describe-subscription', input: { subscription: '{{trigger.properties.after.id}}' } }
          : null,
        notifyStep('trial-ended/notify', 'Offer a package', context, {
          personRef: ref(describeTrial, 'record.personId'),
          template: null,
          message: fill(messages.trialEnded, {
            customer: ref(describeTrial, 'record.customerName'),
            service: ref(describeTrial, 'record.serviceName'),
          }),
          known: {},
          candidates: [],
        }),
      ]),
    },
    {
      key: 'trial-ending',
      name: `${PREFIX}Trial ending`,
      purpose: 'Every five minutes, warn the customers whose free trial ends within the next minutes, once.',
      trigger: { type: 'CRON', name: 'Every 5 minutes', everyMinutes: 5 },
      steps: compact([
        {
          kind: 'function',
          key: findTrials,
          name: 'Find ending trials',
          functionName: 'find-expiring-subscriptions',
          input: { trials: true },
        },
        context.chat ? searchFor(searchTrials, findTrials) : null,
        context.chat
          ? {
              kind: 'iterator',
              key: iterateTrials,
              name: 'For each ending trial',
              items: ref(searchTrials, 'all'),
              // La marca primero, como en «vence pronto» (#341): con un cron cada
              // cinco minutos, marcar después reenviaría a los cinco minutos.
              loop: compact([
                {
                  kind: 'function',
                  key: 'trial-ending/mark',
                  name: 'Mark reminder as sent',
                  functionName: 'mark-reminder-sent',
                  input: { subscription: ref(iterateTrials, 'currentItem.id') },
                },
                describeItem(describeEnding, iterateTrials, warn),
                warn,
              ]),
            }
          : null,
      ]),
    },
    {
      key: 'welcome',
      name: `${PREFIX}Welcome new customer`,
      purpose: 'The first paid payment turns a lead into a customer, and the customer gets a welcome message.',
      // The first paid payment writes `customerSince`, once: that update, and
      // only that one, is the welcome. Not the stage: a lead reaches Active
      // from Lead, Quoted or On trial, and a SELECT filter compares substrings
      // ("ACTIVE" also matches INACTIVE).
      trigger: {
        type: 'DATABASE_EVENT',
        name: 'Person became a customer',
        eventName: 'person.updated',
        fields: ['customerSince'],
        filter: [
          { path: '{{trigger.properties.after.customerSince}}', type: 'DATE_TIME', operand: 'IS_NOT_EMPTY' },
          { path: '{{trigger.properties.before.customerSince}}', type: 'DATE_TIME', operand: 'IS_EMPTY' },
        ],
      },
      steps: compact([
        notifyStep('welcome/notify', 'Welcome the customer', context, {
          personRef: '{{trigger.properties.after.id}}',
          template: null,
          message: fill(messages.welcome, { customer: '{{trigger.properties.after.name.firstName}}' }),
          known: {},
          candidates: [],
        }),
      ]),
    },
    ...(context.chat
      ? ([
          {
            key: 'lead-from-chat',
            name: `${PREFIX}Lead from chat`,
            purpose: 'A conversation from someone who is not a customer yet makes them a lead, with the platform the chat names.',
            // The link to the person often arrives after the row is created
            // (docs/pendientes.md): both events call the same idempotent action.
            trigger: {
              type: 'DATABASE_EVENT',
              name: 'Conversation linked to a person',
              eventName: 'chatConversation.updated',
              fields: ['personId'],
              filter: [{ path: '{{trigger.properties.after.personId}}', type: 'UUID', operand: 'IS_NOT_EMPTY' }],
            },
            steps: [
              { kind: 'function', key: 'lead/open', name: 'Open the lead', functionName: 'funnel-open-lead', input: { conversation: '{{trigger.properties.after.id}}' } },
            ],
          },
          {
            key: 'lead-from-chat-created',
            name: `${PREFIX}Lead from chat (new conversation)`,
            purpose: 'The same, for conversations that arrive already linked to a person.',
            trigger: {
              type: 'DATABASE_EVENT',
              name: 'Conversation created',
              eventName: 'chatConversation.created',
              filter: [{ path: '{{trigger.properties.after.personId}}', type: 'UUID', operand: 'IS_NOT_EMPTY' }],
            },
            steps: [
              { kind: 'function', key: 'lead-created/open', name: 'Open the lead', functionName: 'funnel-open-lead', input: { conversation: '{{trigger.properties.after.id}}' } },
            ],
          },
          {
            key: 'labels-move-stage',
            name: `${PREFIX}Chat labels move the funnel`,
            purpose: 'The agent tags the conversation in Chatwoot (cotizado, prueba, perdido) and the customer moves in the funnel without opening the CRM.',
            trigger: { type: 'DATABASE_EVENT', name: 'Conversation labels changed', eventName: 'chatConversation.updated', fields: ['labels'] },
            steps: [
              { kind: 'function', key: 'labels/sync', name: 'Move the customer', functionName: 'funnel-sync-labels', input: { conversation: '{{trigger.properties.after.id}}' } },
            ],
          },
        ] satisfies WorkflowSpec[])
      : []),
    {
      key: 'payment-applied',
      name: `${PREFIX}Payment moves the funnel`,
      purpose: 'An applied payment makes its customer Active, or puts a lead on trial when it was free.',
      trigger: {
        type: 'DATABASE_EVENT',
        name: 'Payment applied',
        eventName: 'payment.updated',
        fields: ['appliedAt'],
        filter: [{ path: '{{trigger.properties.after.appliedAt}}', type: 'TEXT', operand: 'IS_NOT_EMPTY' }],
      },
      steps: [
        { kind: 'function', key: 'payment-applied/move', name: 'Move the customer', functionName: 'funnel-apply-payment', input: { payment: '{{trigger.properties.after.id}}' } },
      ],
    },
    {
      key: 'stale-leads',
      name: `${PREFIX}Stale leads`,
      purpose: 'Every morning: a follow-up task for the leads nobody moved, and lost after twice the wait.',
      trigger: daily(8, 0),
      steps: [{ kind: 'function', key: 'stale/sweep', name: 'Sweep stale leads', functionName: 'funnel-stale-leads', input: {} }],
    },
    {
      key: 'churn',
      name: `${PREFIX}Churn`,
      purpose: 'Every morning: customers with nothing live past the grace period become inactive.',
      trigger: daily(8, 30),
      steps: [{ kind: 'function', key: 'churn/sweep', name: 'Sweep lapsed customers', functionName: 'funnel-churn', input: {} }],
    },
    {
      key: 'pay-commissions-reminder',
      name: `${PREFIX}Commissions to pay`,
      purpose: 'The first of every month: a task per team with commissions pending.',
      trigger: firstOfTheMonth(8, 0),
      steps: [{ kind: 'function', key: 'commissions-reminder/remind', name: 'Leave the tasks', functionName: 'remind-commissions', input: {} }],
    },
  ];

  // A workflow that is there only to talk and cannot is noise: "Trial ending"
  // ran every five minutes for nothing, "Trial started" with every payment
  // (#242). Without the Chat app, or with it but with nothing to send from —
  // no inbox, no template: a reinstall without notices —, they are not built.
  // The others still do their work, and their purpose says only that.
  const talkers = ['trial-ending', 'trial-started', 'trial-ended', 'welcome'];

  return specs
    .filter((spec) => spec.steps.length > 0 && (!talkers.includes(spec.key) || talks(spec)))
    .map((spec) => (spec.tells && talks(spec) ? { ...spec, purpose: `${spec.purpose} ${spec.tells}` } : spec));
};

/** Whether a workflow has a step that writes to the customer. */
export const talks = (spec: WorkflowSpec): boolean => functionNamesOf([spec]).some((name) => name.startsWith('chat-notify-'));

/** Every logic function a catalog needs, by name — to resolve ids before creating anything. */
export const functionNamesOf = (specs: WorkflowSpec[]): string[] => {
  const names = new Set<string>();
  const walk = (steps: StepSpec[]) => {
    for (const step of steps) {
      if (step.kind === 'function') names.add(step.functionName);
      if (step.kind === 'iterator') walk(step.loop);
    }
  };

  for (const spec of specs) walk(spec.steps);

  return [...names];
};
