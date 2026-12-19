import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import customerStatus from 'src/fields/person-customer-status.field';
import personPriceTier from 'src/fields/person-price-tier.field';
import { buildCatalog, functionNamesOf, ref, stableId, templateVariables } from 'src/logic-functions/handlers/automations/catalog';
import payment from 'src/objects/payment.object';
import subscription from 'src/objects/subscription.object';

const withChat = { chat: { inboxId: 'inbox-1', paymentTemplate: { id: 'tpl-1', variableNames: ['1', '2', '3'] }, reminderTemplate: null } };

describe('catalog', () => {
  test('ids are stable and shaped like uuids', () => {
    assert.equal(stableId('payment-received/apply'), stableId('payment-received/apply'));
    assert.match(stableId('x'), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(ref('payment-received/apply', 'personId'), `{{${stableId('payment-received/apply')}.personId}}`);
  });

  test('without the Chat app there is no notification step, and the chat-only workflows disappear', () => {
    const specs = buildCatalog({ chat: null });
    const names = specs.map((spec) => spec.key);

    assert.equal(names.includes('welcome'), false);
    assert.deepEqual(functionNamesOf(specs).filter((name) => name.startsWith('chat-')), []);

    const payment = specs.find((spec) => spec.key === 'payment-received');

    assert.deepEqual(payment?.steps.map((step) => step.name), ['Apply payment to subscription', 'Register commission']);
  });

  test('with the Chat app: a template step fills its variables positionally, a text step gets the inbox', () => {
    const specs = buildCatalog(withChat);
    const payment = specs.find((spec) => spec.key === 'payment-received');

    assert.deepEqual(payment?.steps.map((step) => step.kind), ['function', 'function', 'filter', 'function'], 'a trial is filtered out before the text');
    const notify = payment?.steps[3];

    assert.equal(notify?.kind, 'function');
    if (notify?.kind !== 'function') return;
    assert.equal(notify.functionName, 'chat-notify-template');
    assert.equal(notify.input.template, 'tpl-1');
    assert.equal(notify.input.variable1, ref('payment-received/apply', 'customerName'));
    assert.equal(notify.input.variable2, ref('payment-received/apply', 'amount'));
    assert.equal(notify.input.variable3, ref('payment-received/apply', 'serviceName'));
    assert.equal('variable4' in notify.input, false, 'only as many as the template has');

    const welcome = specs.find((spec) => spec.key === 'welcome')?.steps[0];

    assert.equal(welcome?.kind, 'function');
    if (welcome?.kind !== 'function') return;
    assert.equal(welcome.functionName, 'chat-notify-message');
    assert.equal(welcome.input.inbox, 'inbox-1');
    assert.match(String(welcome.input.content), /Welcome, \{\{trigger\.properties\.after\.name\.firstName\}\}/);
  });

  test('the payment workflow fires on a create and on an edit, and only on a payment it can apply', () => {
    const payment = buildCatalog(withChat).find((spec) => spec.key === 'payment-received');

    assert.equal(payment?.trigger.type, 'DATABASE_EVENT');
    if (payment?.trigger.type !== 'DATABASE_EVENT') return;
    // Una fila creada desde la tabla nace vacía y se rellena después: con
    // `payment.created` el workflow solo veía la vacía (#84).
    assert.equal(payment.trigger.eventName, 'payment.upserted');
    assert.deepEqual(payment.trigger.fields, ['subscriptionId', 'pricePackageId', 'amount', 'status']);
    assert.deepEqual(
      payment.trigger.filter?.map((f) => [f.path, f.type, f.operand, f.value ?? '']),
      [
        ['{{trigger.properties.after.appliedAt}}', 'DATE_TIME', 'IS_EMPTY', ''],
        ['{{trigger.properties.after.status}}', 'SELECT', 'IS', '["CONFIRMED"]'],
        ['{{trigger.properties.after.subscriptionId}}', 'UUID', 'IS_NOT_EMPTY', ''],
        ['{{trigger.properties.after.pricePackageId}}', 'UUID', 'IS_NOT_EMPTY', ''],
        ['{{trigger.properties.after.amount.amountMicros}}', 'NUMBER', 'IS_NOT_EMPTY', ''],
      ],
    );
    // La fecha, como DATE_TIME: el IS_EMPTY de TEXT pregunta si es una cadena
    // no vacía, y contestaría «vacía» para un `Date`, dejando pasar un pago ya
    // aplicado.
    assert.equal(payment.trigger.filter?.[0].type, 'DATE_TIME');
  });

  test('el aviso al cliente se filtra por que el pago se aplicó, no solo por que no sea prueba', () => {
    const payment = buildCatalog(withChat).find((spec) => spec.key === 'payment-received');
    const gate = payment?.steps[2];

    assert.equal(gate?.kind, 'filter');
    if (gate?.kind !== 'filter') return;
    // Cuando el apply falla devuelve `isTrial: false` como todo lo que no pudo
    // averiguar, así que filtrar solo por la prueba dejaba pasar un fallo y el
    // cliente recibía el aviso con todo en blanco (#84).
    assert.deepEqual(
      gate.filters.map((f) => [f.path, f.operand, f.value]),
      [
        [ref('payment-received/apply', 'applied'), 'IS', 'true'],
        [ref('payment-received/apply', 'isTrial'), 'IS', 'false'],
      ],
    );
  });

  // A lead reaches Active from Lead, Quoted or On trial, and a SELECT filter
  // compares substrings: the first paid day, written once, is the welcome.
  test('the welcome fires when the first paid day is written, not on every person', () => {
    const welcome = buildCatalog(withChat).find((spec) => spec.key === 'welcome');

    assert.equal(welcome?.trigger.type, 'DATABASE_EVENT');
    if (welcome?.trigger.type !== 'DATABASE_EVENT') return;
    assert.equal(welcome.trigger.eventName, 'person.updated');
    assert.deepEqual(welcome.trigger.fields, ['customerSince']);
    assert.deepEqual(
      welcome.trigger.filter?.map((f) => [f.path, f.type, f.operand]),
      [
        ['{{trigger.properties.after.customerSince}}', 'DATE_TIME', 'IS_NOT_EMPTY'],
        ['{{trigger.properties.before.customerSince}}', 'DATE_TIME', 'IS_EMPTY'],
      ],
    );
  });

  // #312: nobody owns a customer, so assigning a conversation moves nothing in
  // the funnel. The workflow that made the first assignee the owner is gone.
  test('assigning a conversation is nobody’s business in the funnel: no workflow listens to the assignee', () => {
    const specs = buildCatalog(withChat);

    assert.equal(specs.some((spec) => spec.key === 'conversation-owner'), false);
    assert.equal(
      specs.some((spec) => spec.trigger.type === 'DATABASE_EVENT' && (spec.trigger.fields ?? []).includes('assigneeMemberId')),
      false,
    );
  });

  test('a named template is filled by meaning, whatever the owner called the slots', () => {
    const named = { id: 'tpl-2', variableNames: ['customer_name', 'amount', 'service_name', 'paid_until'] };
    const specs = buildCatalog({ chat: { inboxId: 'inbox-1', paymentTemplate: named, reminderTemplate: named } });
    const notify = specs.find((spec) => spec.key === 'payment-received')?.steps[3];

    assert.equal(notify?.kind, 'function');
    if (notify?.kind !== 'function') return;
    assert.equal(notify.input.variable1, ref('payment-received/apply', 'customerName'));
    assert.equal(notify.input.variable2, ref('payment-received/apply', 'amount'));
    assert.equal(notify.input.variable3, ref('payment-received/apply', 'serviceName'));
    assert.equal(notify.input.variable4, ref('payment-received/apply', 'expiresOn'));

    // Spanish, camelCase and unknown names: by meaning when it is clear, by position otherwise.
    const spanish = { id: 'tpl-3', variableNames: ['monto', 'Nombre', 'fechaVencimiento', 'whatever'] };
    const vars = templateVariables(spanish, { customer: 'C', amount: 'A', expiresOn: 'E' }, ['p1', 'p2', 'p3', 'p4']);

    assert.deepEqual(vars, { variable1: 'A', variable2: 'C', variable3: 'E', variable4: 'p4' });
  });

  test('the reminder loop walks the subscriptions it searched for, so every chip names one', () => {
    const expiring = buildCatalog(withChat).find((spec) => spec.key === 'expiring-soon');
    const [find, search, iterator] = expiring?.steps ?? [];

    assert.equal(find?.kind, 'function');
    assert.equal(search?.kind, 'search');
    if (search?.kind !== 'search') return;
    assert.equal(search.objectName, 'subscription');
    assert.equal(search.ids, ref('expiring/find', 'subscriptionIds'), 'the action still decides who is reminded');
    assert.equal(search.sortBy, 'expiresAt', 'in the order the action lists them');

    assert.equal(iterator?.kind, 'iterator');
    if (iterator?.kind !== 'iterator') return;
    assert.equal(iterator.items, ref('expiring/search', 'all'));
    // Marked before it is sent (#341): a run cut off between the two must lose
    // the reminder, not send it again on the next cron.
    assert.deepEqual(iterator.loop.map((step) => step.name), [
      'Mark reminder as sent',
      'Describe the subscription',
      'Remind the customer',
      'Put the customer up for renewal',
    ]);

    const [mark, describeStep, remind, renewal] = iterator.loop;

    assert.equal(describeStep.kind, 'function');
    if (describeStep.kind !== 'function') return;
    assert.equal(describeStep.functionName, 'describe-subscription');
    assert.equal(describeStep.continueOnFailure, true, 'a failed describe costs the text, not the mark');

    assert.equal(remind.kind, 'function');
    if (remind.kind !== 'function') return;
    assert.equal(remind.input.person, ref('expiring/describe', 'record.personId'));
    assert.ok(String(remind.input.content).startsWith(`Hi ${ref('expiring/describe', 'record.customerName')}, your `));

    for (const step of [describeStep, mark, renewal]) {
      assert.equal(step.kind, 'function');
      if (step.kind !== 'function') return;
      assert.equal(step.input.subscription, ref('expiring/each', 'currentItem.id'), `${step.name}: the searched subscription`);
    }
  });

  test('the trial loop does the same, and with no text to send there is nothing to describe', () => {
    const [, search, iterator] = buildCatalog(withChat).find((spec) => spec.key === 'trial-ending')?.steps ?? [];

    assert.equal(search?.kind, 'search');
    if (search?.kind !== 'search') return;
    assert.equal(search.ids, ref('trial-ending/find', 'subscriptionIds'));
    assert.equal(iterator?.kind, 'iterator');
    if (iterator?.kind !== 'iterator') return;
    assert.equal(iterator.items, ref('trial-ending/search', 'all'));
    assert.deepEqual(iterator.loop.map((step) => step.name), ['Mark reminder as sent', 'Describe the subscription', 'Warn the customer']);

    const quiet = buildCatalog({ chat: { inboxId: null, paymentTemplate: null, reminderTemplate: null } });
    const quietLoop = quiet.find((spec) => spec.key === 'expiring-soon')?.steps[2];

    assert.equal(quietLoop?.kind, 'iterator');
    if (quietLoop?.kind !== 'iterator') return;
    assert.deepEqual(quietLoop.loop.map((step) => step.name), ['Mark reminder as sent', 'Put the customer up for renewal']);
  });

  test("no workflow is manual: the agent's forms and the owner's payment are the app's own", () => {
    const specs = buildCatalog(withChat);

    // Running a manual workflow takes the Workflows permission, which neither
    // the Agent nor, since #227, the Owner has: their forms are front components.
    assert.deepEqual(
      specs.filter((spec) => spec.trigger.type === 'MANUAL').map((spec) => spec.key),
      [],
    );
    for (const key of ['new-customer', 'enroll', 'register-payment', 'quote-sent', 'mark-lost', 'follow-up-task', 'pay-team']) {
      assert.equal(specs.some((spec) => spec.key === key), false, `${key} is a form of the app now`);
    }
  });

  test('no workflow asks anyone anything: there is no form step left', () => {
    const forms = buildCatalog(withChat).flatMap((spec) => spec.steps.filter((step) => step.kind === 'form').map((step) => `${spec.key}/${step.key}`));

    assert.deepEqual(forms, []);
  });

  test('expiry is an event, and the trial workflows exist only with the Chat app', () => {
    const specs = buildCatalog(withChat);
    const expired = specs.find((spec) => spec.key === 'expired');

    assert.equal(expired?.trigger.type, 'DATABASE_EVENT');
    if (expired?.trigger.type !== 'DATABASE_EVENT') return;
    assert.equal(expired.trigger.eventName, 'subscription.updated');
    assert.deepEqual(expired.trigger.fields, ['status']);
    assert.deepEqual(expired.steps.map((step) => step.kind), ['function', 'filter', 'function', 'function', 'function']);

    const task = expired.steps[4];

    assert.equal(task.kind, 'function');
    if (task.kind !== 'function') return;
    assert.equal(task.functionName, 'create-task');
    assert.equal(task.input.title, `Recuperar: ${ref('expired/describe', 'record.customerName')}`, 'the placeholder is filled, not shipped');
    assert.equal(task.input.subscription, '{{trigger.properties.after.id}}');
    assert.equal(task.input.dueAt, '{{trigger.properties.after.updatedAt}}', 'dated, so it shows among the tasks for today (#244)');

    const trialEnding = specs.find((spec) => spec.key === 'trial-ending');

    assert.deepEqual(trialEnding?.trigger, { type: 'CRON', name: 'Every 5 minutes', everyMinutes: 5 });
    assert.equal(specs.some((spec) => spec.key === 'trial-ended'), true);

    const trialStarted = specs.find((spec) => spec.key === 'trial-started');

    assert.equal(trialStarted?.trigger.type, 'DATABASE_EVENT');
    if (trialStarted?.trigger.type !== 'DATABASE_EVENT') return;
    assert.equal(trialStarted.trigger.eventName, 'payment.updated');
    assert.deepEqual(trialStarted.trigger.fields, ['appliedAt']);
    assert.deepEqual(trialStarted.steps.map((step) => step.kind), ['function', 'filter', 'function']);

    const withoutChat = buildCatalog({ chat: null }).map((spec) => spec.key);

    assert.equal(withoutChat.includes('trial-ending'), false);
    assert.equal(withoutChat.includes('trial-ended'), false);
    assert.equal(withoutChat.includes('trial-started'), false);
    assert.equal(withoutChat.includes('expired'), true, 'the funnel still moves without a chat');

    const expiredWithoutChat = buildCatalog({ chat: null }).find((spec) => spec.key === 'expired');

    assert.deepEqual(expiredWithoutChat?.steps.map((step) => step.kind), ['function', 'filter', 'function', 'function']);
  });

  test('the funnel workflows: chat events only with the Chat app, the rest always', () => {
    const keysWith = buildCatalog(withChat).map((spec) => spec.key);
    const keysWithout = buildCatalog({ chat: null }).map((spec) => spec.key);

    for (const key of ['lead-from-chat', 'lead-from-chat-created', 'labels-move-stage']) {
      assert.ok(keysWith.includes(key), `${key} missing with chat`);
      assert.equal(keysWithout.includes(key), false, `${key} needs the chat`);
    }
    for (const key of ['payment-applied', 'stale-leads', 'churn', 'pay-commissions-reminder']) {
      assert.ok(keysWithout.includes(key), `${key} missing without chat`);
    }

    const lead = buildCatalog(withChat).find((spec) => spec.key === 'lead-from-chat');

    assert.equal(lead?.trigger.type, 'DATABASE_EVENT');
    if (lead?.trigger.type !== 'DATABASE_EVENT') return;
    assert.equal(lead.trigger.eventName, 'chatConversation.updated');
    assert.deepEqual(lead.trigger.fields, ['personId']);
    assert.deepEqual(lead.trigger.filter, [{ path: '{{trigger.properties.after.personId}}', type: 'UUID', operand: 'IS_NOT_EMPTY' }]);

    const payment = buildCatalog({ chat: null }).find((spec) => spec.key === 'payment-applied');

    assert.equal(payment?.trigger.type, 'DATABASE_EVENT');
    if (payment?.trigger.type !== 'DATABASE_EVENT') return;
    assert.deepEqual(payment.trigger.fields, ['appliedAt']);

    const monthly = buildCatalog({ chat: null }).find((spec) => spec.key === 'pay-commissions-reminder');

    assert.deepEqual(monthly?.trigger, { type: 'CRON', name: 'The 1st of the month at 08:00 (UTC)', pattern: '0 8 1 * *' });
  });

  // #242: Twenty runs a cron in UTC, and «Every day at 08:00» was 04:00 in Caracas.
  test('the scheduled workflows run at their hour in the business’s zone, and say which', () => {
    const caracas = buildCatalog({ chat: null, schedule: { timeZone: 'America/Caracas', offsetMinutes: -240 } });
    const trigger = (key: string) => caracas.find((spec) => spec.key === key)?.trigger;

    assert.deepEqual(trigger('stale-leads'), { type: 'CRON', name: 'Every day at 08:00 (America/Caracas)', hour: 12, minute: 0 });
    assert.deepEqual(trigger('churn'), { type: 'CRON', name: 'Every day at 08:30 (America/Caracas)', hour: 12, minute: 30 });
    assert.deepEqual(trigger('expiring-soon'), { type: 'CRON', name: 'Every day at 09:00 (America/Caracas)', hour: 13, minute: 0 });
    assert.deepEqual(trigger('pay-commissions-reminder'), {
      type: 'CRON',
      name: 'The 1st of the month at 08:00 (America/Caracas)',
      pattern: '0 12 1 * *',
    });

    // Far east, the 1st's morning is still the month before in UTC: a cron cannot say «the last day», so the 2nd there.
    const sydney = buildCatalog({ chat: null, schedule: { timeZone: 'Australia/Sydney', offsetMinutes: 600 } });

    assert.deepEqual(sydney.find((spec) => spec.key === 'pay-commissions-reminder')?.trigger, {
      type: 'CRON',
      name: 'The 1st of the month at 08:00 (Australia/Sydney)',
      pattern: '0 22 1 * *',
    });
  });

  test('a workflow says it talks to the customer only when it can (#242)', () => {
    const purpose = (context: Parameters<typeof buildCatalog>[0], key: string) => buildCatalog(context).find((spec) => spec.key === key)?.purpose ?? '';
    const quiet = { chat: { inboxId: null, paymentTemplate: null, reminderTemplate: null } };

    for (const key of ['payment-received', 'expiring-soon', 'expired']) {
      assert.doesNotMatch(purpose(quiet, key), /tell|remind/i, `${key} promises a notice it cannot send`);
      assert.doesNotMatch(purpose({ chat: null }, key), /tell|remind/i, `${key} without Chat`);
    }

    assert.match(purpose(withChat, 'payment-received'), /It also tells the customer\.$/);
    assert.match(purpose(withChat, 'expired'), /It also tells the customer how to come back\.$/);
  });

  test('a workflow that is only there to talk is not built when it cannot (#242)', () => {
    const talkers = ['trial-ending', 'trial-started', 'trial-ended', 'welcome'];
    const quiet = buildCatalog({ chat: { inboxId: null, paymentTemplate: null, reminderTemplate: null } }).map((spec) => spec.key);
    const talking = buildCatalog(withChat).map((spec) => spec.key);

    for (const key of talkers) {
      assert.equal(quiet.includes(key), false, `${key} would run for nothing`);
      assert.equal(talking.includes(key), true, `${key} missing with an inbox`);
    }

    for (const key of ['payment-received', 'expired', 'expiring-soon', 'stale-leads', 'churn']) {
      assert.ok(quiet.includes(key), `${key} still does its work without notices`);
    }
  });

  test('«Trial started» runs only for a free payment, and not for an empty amount (#242)', () => {
    const trialStarted = buildCatalog(withChat).find((spec) => spec.key === 'trial-started');

    assert.equal(trialStarted?.trigger.type, 'DATABASE_EVENT');
    if (trialStarted?.trigger.type !== 'DATABASE_EVENT') return;
    assert.deepEqual(trialStarted.trigger.filter?.slice(1), [
      { path: '{{trigger.properties.after.amount.amountMicros}}', type: 'NUMBER', operand: 'IS_NOT_EMPTY' },
      { path: '{{trigger.properties.after.amount.amountMicros}}', type: 'NUMBER', operand: 'IS', value: '0' },
    ]);
  });

  test('every function the catalog needs is listed once', () => {
    const names = functionNamesOf(buildCatalog(withChat));

    assert.deepEqual(new Set(names).size, names.length);
    for (const expected of ['apply-payment', 'accrue-commission', 'find-expiring-subscriptions', 'mark-reminder-sent', 'describe-subscription', 'chat-notify-template', 'chat-notify-message', 'funnel-open-lead', 'funnel-sync-labels', 'funnel-apply-payment', 'funnel-stale-leads', 'funnel-open-renewal', 'funnel-move-by-subscription', 'funnel-churn', 'create-task', 'remind-commissions']) {
      assert.ok(names.includes(expected), `${expected} missing`);
    }
  });
});

// #196: Twenty 2.41 compares a SELECT «IS» by substring, so IS ["ACTIVE"] also
// lets INACTIVE through (twentyhq/twenty#25827, fixed in main, unreleased). A
// trigger filter on an option that is part of another option of its field
// would run the workflow on the wrong records, in silence.
describe('SELECT filters and the substring trap (#196)', () => {
  type FieldDef = { name: string; options?: { value: string }[] };

  const fieldsOf: Record<string, FieldDef[]> = {
    payment: (payment.config as unknown as { fields: FieldDef[] }).fields,
    subscription: (subscription.config as unknown as { fields: FieldDef[] }).fields,
    person: [customerStatus.config, personPriceTier.config] as unknown as FieldDef[],
  };

  const optionsOf = (object: string, field: string): string[] =>
    (fieldsOf[object] ?? []).find((row) => row.name === field)?.options?.map((option) => option.value) ?? [];

  const clashes = (options: string[], value: string): string[] => options.filter((other) => other !== value && other.includes(value));

  test('no trigger compares a SELECT option that is part of another option of its field', () => {
    let checked = 0;

    for (const context of [{ chat: null }, withChat]) {
      for (const spec of buildCatalog(context)) {
        if (spec.trigger.type !== 'DATABASE_EVENT') continue;

        const object = spec.trigger.eventName.split('.')[0];

        for (const filter of spec.trigger.filter ?? []) {
          if (filter.type !== 'SELECT' || (filter.operand !== 'IS' && filter.operand !== 'IS_NOT')) continue;

          const field = filter.path.match(/^\{\{trigger\.properties\.(?:after|before)\.(\w+)\}\}$/)?.[1] ?? '';
          const options = optionsOf(object, field);

          assert.ok(options.length > 0, `${spec.key}: the options of ${object}.${field} are not known to this test`);

          for (const value of JSON.parse(filter.value ?? '[]') as string[]) {
            assert.deepEqual(clashes(options, value), [], `${spec.key}: ${object}.${field} IS ${value} would also match those`);
            checked += 1;
          }
        }
      }
    }

    assert.ok(checked >= 3, `only ${checked} SELECT filters checked: the test no longer sees them`);
  });

  test('and it would see the trap: ACTIVE is part of INACTIVE', () => {
    assert.deepEqual(clashes(optionsOf('person', 'customerStatus'), 'ACTIVE'), ['INACTIVE']);
  });
});
