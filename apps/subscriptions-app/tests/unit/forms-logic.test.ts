import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  type Catalog,
  type OnboardDraft,
  type PaymentDraft,
  amountPreview,
  dayOf,
  dayToIso,
  followUpBody,
  followUpProblems,
  formatMoney,
  formatTotals,
  fullName,
  phoneText,
  lostBody,
  lostProblems,
  onboardBody,
  onboardProblems,
  openSubscriptionFor,
  otherTier,
  outcomeOf,
  peopleQuery,
  packageLabel,
  packagesFor,
  parseAmount,
  draftFromQuote,
  pathOfPackage,
  paymentBody,
  paymentProblems,
  plansOf,
  quoteBody,
  quoteProblems,
  searchWords,
  servicesOf,
} from 'src/ui/forms-logic';

const usd = (units: number) => ({ amountMicros: units * 1_000_000, currencyCode: 'USD' });

const catalog: Catalog = {
  services: [
    { id: 'svc-b', name: 'B', isActive: true, sortOrder: 2, platform: { id: 'p', name: 'MV' } },
    { id: 'svc-a', name: 'A', isActive: true, sortOrder: 1, platform: { id: 'p', name: 'MV' } },
    { id: 'svc-off', name: 'Old', isActive: false, sortOrder: 0, platform: null },
  ],
  plans: [
    { id: 'plan-2', name: '2 devices', serviceId: 'svc-a', isActive: true, sortOrder: 2 },
    { id: 'plan-1', name: '1 device', serviceId: 'svc-a', isActive: true, sortOrder: 1 },
    { id: 'plan-x', name: 'Other', serviceId: 'svc-b', isActive: true, sortOrder: 1 },
  ],
  packages: [
    { id: 'std-12', name: '12 months', servicePlanId: 'plan-1', priceTier: 'STANDARD', price: usd(60), isActive: true, sortOrder: 2 },
    { id: 'std-1', name: '1 month', servicePlanId: 'plan-1', priceTier: 'STANDARD', price: usd(6), isActive: true, sortOrder: 1 },
    { id: 'dis-1', name: '1 month', servicePlanId: 'plan-1', priceTier: 'DISCOUNT', price: usd(5.5), isActive: true, sortOrder: 1 },
    { id: 'off', name: 'Retired', servicePlanId: 'plan-1', priceTier: 'STANDARD', price: null, isActive: false, sortOrder: 0 },
    { id: 'p2', name: '1 month', servicePlanId: 'plan-2', priceTier: 'STANDARD', price: usd(9), isActive: true, sortOrder: 1 },
  ],
};

const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

const onboard = (patch: Partial<OnboardDraft> = {}): OnboardDraft => ({
  personId: 'person-1',
  serviceId: 'svc-a',
  planId: '',
  packageId: '',
  amount: '',
  method: '',
  reference: '',
  accessUser: '',
  accessPassword: '',
  ...patch,
});

const payment = (patch: Partial<PaymentDraft> = {}): PaymentDraft => ({
  packageId: 'std-1',
  amount: '',
  method: 'ZELLE',
  reference: '',
  paidOn: '',
  notes: '',
  ...patch,
});

// A fixed "now" so the date rules do not depend on the day the suite runs.
const now = new Date(2026, 8, 15, 10, 30);

describe('forms-logic', () => {
  test('the pickers offer only what is active, in the order of the price list', () => {
    assert.deepEqual(ids(servicesOf(catalog)), ['svc-a', 'svc-b']);
    assert.deepEqual(ids(plansOf(catalog, 'svc-a')), ['plan-1', 'plan-2']);
    assert.deepEqual(ids(plansOf(catalog, 'nothing')), []);
  });

  test("the customer's price list comes first, and the other one stays", () => {
    assert.deepEqual(ids(packagesFor(catalog, { planId: 'plan-1' }, 'DISCOUNT')), ['dis-1', 'std-1', 'std-12']);
    assert.deepEqual(ids(packagesFor(catalog, { planId: 'plan-1' }, 'STANDARD')), ['std-1', 'std-12', 'dis-1']);
    assert.deepEqual(ids(packagesFor(catalog, { planId: 'plan-1' }, null)), ['std-1', 'dis-1', 'std-12'], 'no list: the owner order');
  });

  test('without a plan, the packages of every plan of the service; without either, none', () => {
    assert.deepEqual(ids(packagesFor(catalog, { serviceId: 'svc-a' }, 'STANDARD')), ['std-1', 'p2', 'std-12', 'dis-1']);
    assert.deepEqual(ids(packagesFor(catalog, {}, 'STANDARD')), []);
  });

  test('a package knows its plan and service, to preselect the pickers', () => {
    assert.deepEqual(pathOfPackage(catalog, 'p2'), { serviceId: 'svc-a', planId: 'plan-2' });
    assert.equal(pathOfPackage(catalog, 'missing'), null);
    assert.equal(pathOfPackage(catalog, null), null);
  });

  test('a quoted customer starts from the quote; its amount only when it is not the package price', () => {
    assert.deepEqual(draftFromQuote(catalog, { quotedPackageId: 'p2', quotedAmount: usd(9) }), {
      serviceId: 'svc-a',
      planId: 'plan-2',
      packageId: 'p2',
      amount: '',
    });
    assert.equal(draftFromQuote(catalog, { quotedPackageId: 'p2', quotedAmount: usd(8) })?.amount, '8', 'an amount agreed in the chat');
    assert.equal(draftFromQuote(catalog, { quotedPackageId: 'p2', quotedAmount: null })?.amount, '');
    assert.equal(draftFromQuote(catalog, { quotedPackageId: null, quotedAmount: usd(8) }), null, 'no quote, nothing to start from');
    assert.equal(draftFromQuote(catalog, { quotedPackageId: 'missing', quotedAmount: null }), null, 'a package no longer in the list');
  });

  test('money and labels', () => {
    assert.equal(formatMoney(usd(60)), '60 USD');
    assert.equal(formatMoney(usd(5.5)), '5.50 USD');
    assert.equal(formatMoney(null), '');
    assert.equal(formatTotals([usd(377), { amountMicros: 14_000_000, currencyCode: 'EUR' }]), '377 USD · 14 EUR');

    const std1 = catalog.packages[1];

    assert.equal(packageLabel(std1), '1 month', 'the name already carries price, bonus and list');
    assert.equal(packageLabel({ ...std1, name: ' ' }), '6 USD', 'without a name, the price');
    assert.equal(fullName({ firstName: ' Ana ', lastName: null }), 'Ana');
    assert.equal(fullName(null), '');
  });

  // Sin números de teléfono en las pruebas (CLAUDE.md): marcadores.
  test('phoneText: el prefijo delante del número, y nada sin número', () => {
    assert.equal(phoneText({ primaryPhoneCallingCode: '+CC', primaryPhoneNumber: 'NUMERO' }), '+CC NUMERO');
    assert.equal(phoneText({ primaryPhoneCallingCode: null, primaryPhoneNumber: ' NUMERO ' }), 'NUMERO');
    assert.equal(phoneText({ primaryPhoneCallingCode: '+CC', primaryPhoneNumber: '  ' }), null);
    assert.equal(phoneText(null), null);
  });

  test('a person search is its words, each one looked for on its own', () => {
    assert.deepEqual(searchWords('  QA   Chat '), ['QA', 'Chat'], 'first and last name live in two fields');
    assert.deepEqual(searchWords(''), []);
    assert.deepEqual(searchWords('a b c d'), ['a', 'b', 'c'], 'three at most');
  });

  test('an empty amount is the package price; a typo is an error, never a zero', () => {
    assert.deepEqual(parseAmount(''), { ok: true, value: null });
    assert.deepEqual(parseAmount(' 12 '), { ok: true, value: 12 });
    assert.deepEqual(parseAmount('30,5'), { ok: true, value: 30.5 });
    assert.deepEqual(parseAmount('0'), { ok: true, value: 0 });
    assert.deepEqual(parseAmount('abc'), { ok: false });
    assert.deepEqual(parseAmount('-3'), { ok: false });
  });

  test('a thousand typed the Spanish way is a thousand, not one (#220)', () => {
    assert.deepEqual(parseAmount('1.000'), { ok: true, value: 1000 });
    assert.deepEqual(parseAmount('1.000,50'), { ok: true, value: 1000.5 });
    assert.deepEqual(parseAmount('15 USD'), { ok: true, value: 15 });
  });

  test('under the amount field: what will be saved, and a warning when it is far from the price', () => {
    const price = { amountMicros: 15_000_000, currencyCode: 'USD' };

    assert.deepEqual(amountPreview('', price), { kind: 'empty' });
    assert.deepEqual(amountPreview('abc', price), { kind: 'unreadable' });
    assert.deepEqual(amountPreview('1.000', price), { kind: 'reads', text: '1.000,00 USD', far: true, price: '15,00 USD' });
    assert.deepEqual(amountPreview('12', price), { kind: 'reads', text: '12,00 USD', far: false, price: '15,00 USD' });
    assert.deepEqual(amountPreview('12', null), { kind: 'reads', text: '12,00', far: false, price: '' });
  });

  test('a day from a date input is noon of that day, where the agent is', () => {
    const iso = dayToIso('2026-09-15');

    assert.ok(iso);
    const back = new Date(iso);

    assert.equal(dayOf(back), '2026-09-15');
    assert.equal(back.getHours(), 12);
    assert.equal(dayToIso('2026-02-30'), null, 'an impossible day');
    assert.equal(dayToIso('15/09/2026'), null);
    assert.equal(dayToIso(''), null);
  });

  test('new subscription: person and service always; method and amount only with a package', () => {
    assert.deepEqual(onboardProblems(onboard({ personId: null, serviceId: '' })), ['person', 'service']);
    assert.deepEqual(onboardProblems(onboard()), [], 'without a package the subscription waits for its payment');
    assert.deepEqual(onboardProblems(onboard({ packageId: 'std-1', amount: 'x' })), ['method', 'amount']);
    assert.deepEqual(onboardProblems(onboard({ packageId: 'std-1', method: 'CASH' })), []);
  });

  test('new subscription: the payment keys travel only with a package, the password as typed', () => {
    assert.deepEqual(onboardBody(onboard({ amount: '30', method: 'CASH', reference: 'r' })), { person: 'person-1', service: 'svc-a' });
    assert.deepEqual(
      onboardBody(onboard({ planId: 'plan-1', packageId: 'std-1', amount: '5,5', method: 'CASH', reference: ' tx ', accessUser: ' ana ', accessPassword: ' pw 1 ' })),
      {
        person: 'person-1',
        service: 'svc-a',
        servicePlan: 'plan-1',
        accessUser: 'ana',
        accessPassword: ' pw 1 ',
        pricePackage: 'std-1',
        amount: 5.5,
        method: 'CASH',
        reference: 'tx',
      },
    );
    assert.equal('amount' in onboardBody(onboard({ packageId: 'std-1', method: 'CASH' })), false, 'the route uses the package price');
  });

  test('register payment: package and method; a day ahead is a typo', () => {
    assert.deepEqual(paymentProblems(payment(), now), []);
    assert.deepEqual(paymentProblems(payment({ packageId: '', method: '' }), now), ['package', 'method']);
    assert.deepEqual(paymentProblems(payment({ paidOn: '2026-09-16' }), now), ['date']);
    assert.deepEqual(paymentProblems(payment({ paidOn: '2026-09-14' }), now), []);
  });

  test('register payment: today is "now" for the route, another day is its noon', () => {
    assert.equal('paidAt' in paymentBody('sub-1', payment({ paidOn: '2026-09-15' }), now), false);
    assert.equal(paymentBody('sub-1', payment({ paidOn: '2026-09-14' }), now).paidAt, dayToIso('2026-09-14'));
    assert.deepEqual(paymentBody('sub-1', payment({ notes: '  ' }), now), { subscription: 'sub-1', pricePackage: 'std-1', method: 'ZELLE' });
  });

  test('quote sent: the package is the point of it', () => {
    assert.deepEqual(quoteProblems({ packageId: '', amount: '' }), ['package']);
    assert.deepEqual(quoteBody('person-1', { packageId: 'std-1', amount: '' }), { person: 'person-1', stage: 'QUOTED', pricePackage: 'std-1' });
    assert.equal(quoteBody('person-1', { packageId: 'std-1', amount: '7' }).amount, 7);
  });

  test('mark lost: one of the reasons of the field', () => {
    assert.deepEqual(lostProblems(''), ['reason']);
    assert.deepEqual(lostProblems('NO_RESPONSE'), []);
    assert.deepEqual(lostBody('person-1', 'PRICE'), { person: 'person-1', stage: 'LOST', lostReason: 'PRICE' });
  });

  test('follow-up: a title, and the task goes to whoever presses the button', () => {
    assert.deepEqual(followUpProblems({ title: ' ', dueOn: '', details: '' }), ['title']);
    assert.deepEqual(followUpProblems({ title: 'Call', dueOn: 'tomorrow', details: '' }), ['date']);
    assert.deepEqual(followUpBody('person-1', { title: ' Call back ', dueOn: '2026-09-16', details: '' }), {
      person: 'person-1',
      title: 'Call back',
      dueAt: dayToIso('2026-09-16'),
      assignTo: 'caller',
    });
  });

  test('follow-up from a conversation: linked to it too (2026-09-26)', () => {
    assert.deepEqual(followUpBody('person-1', { title: 'Call back', dueOn: '', details: '' }, 'conversation-1'), {
      person: 'person-1',
      conversation: 'conversation-1',
      title: 'Call back',
      assignTo: 'caller',
    });
  });

  test("a route's answer: refused, done with a warning, or done with nothing to do", () => {
    assert.deepEqual(outcomeOf({ ok: false, error: 'person and service are required' }), {
      kind: 'failed',
      error: 'person and service are required',
      message: null,
    });
    assert.deepEqual(outcomeOf({ ok: false }), { kind: 'failed', error: null, message: null });
    assert.deepEqual(outcomeOf('nope'), { kind: 'failed', error: null, message: null });

    const warned = outcomeOf({ ok: true, warning: 'Second subscription', subscriptionId: 's' });

    assert.equal(warned.kind, 'done');
    if (warned.kind !== 'done') return;
    assert.equal(warned.warning, 'Second subscription');
    assert.equal(warned.body.subscriptionId, 's');

    const skipped = outcomeOf({ ok: true, skipped: 'already lost', warning: '' });

    assert.equal(skipped.kind === 'done' && skipped.skipped, 'already lost');
    assert.equal(skipped.kind === 'done' && skipped.warning, null, 'an empty warning is none');
  });

  test('and the same answer as codes, for the page to say it in the viewer\'s language', () => {
    assert.deepEqual(outcomeOf({ ok: false, error: 'Package p-1 not found', errorMessage: { code: 'NOT_FOUND', params: { thing: 'PACKAGE' } } }), {
      kind: 'failed',
      error: 'Package p-1 not found',
      message: { code: 'NOT_FOUND', params: { thing: 'PACKAGE' } },
    });

    const done = outcomeOf({
      ok: true,
      warning: 'a · b',
      warningMessages: [{ code: 'PENDING_REUSED', params: { customer: 'Ana', service: 'IPTV' } }, 'noise', { code: '' }],
      skipped: 'only a lead can be lost',
      skippedMessage: { code: 'ONLY_LEAD_CAN_BE_LOST', params: { stage: 'ACTIVE', odd: 3 } },
    });

    assert.equal(done.kind, 'done');
    if (done.kind !== 'done') return;
    assert.deepEqual(done.warnings, [{ code: 'PENDING_REUSED', params: { customer: 'Ana', service: 'IPTV' } }], 'what is not a code is dropped');
    assert.deepEqual(done.skippedMessage, { code: 'ONLY_LEAD_CAN_BE_LOST', params: { stage: 'ACTIVE' } }, 'only text values travel');
  });
});

// #225: the alta said after saving what it now says before, beside the field.
describe('what the alta says before saving', () => {
  const open = [
    { id: 'sub-new', status: 'ACTIVE', serviceId: 'svc-1' },
    { id: 'sub-old', status: 'PENDING', serviceId: 'svc-1' },
    { id: 'sub-other', status: 'PENDING', serviceId: 'svc-2' },
  ];

  test('the subscription the route will find: the newest open one of that service', () => {
    assert.equal(openSubscriptionFor(open, 'svc-1')?.id, 'sub-new', 'newest first, as the route orders them');
    assert.equal(openSubscriptionFor(open, 'svc-2')?.status, 'PENDING');
    assert.equal(openSubscriptionFor(open, 'svc-3'), null);
    assert.equal(openSubscriptionFor(open, ''), null, 'no service picked yet: nothing to say');
    assert.equal(openSubscriptionFor([{ id: 'x', status: 'EXPIRED', serviceId: 'svc-1' }], 'svc-1'), null, 'an expired one is renewed, not reused');
  });

  test("a package of another price list than the customer's, and only against a list they have", () => {
    assert.equal(otherTier({ priceTier: 'DISCOUNT' }, 'STANDARD'), 'DISCOUNT');
    assert.equal(otherTier({ priceTier: 'STANDARD' }, 'STANDARD'), null);
    assert.equal(otherTier({ priceTier: 'DISCOUNT' }, null), null, 'the route does not warn without the customer\'s list either');
    assert.equal(otherTier(null, 'STANDARD'), null);
  });
});

// #241: a phone written with a prefix, dashes or spaces found nobody. The
// digits here are a handful on purpose: no test carries anything shaped like a
// phone (CLAUDE.md), so the tail is tried short.
describe('what the people search reads', () => {
  test('digits with dashes, spaces, dots or brackets are one number, searched by its digits', () => {
    assert.deepEqual(peopleQuery('12-34'), { kind: 'phone', digits: '1234' });
    assert.deepEqual(peopleQuery(' (12) 3.4 '), { kind: 'phone', digits: '1234' });
  });

  test('a long number keeps its tail: the country code and the trunk 0 are not in the stored number', () => {
    assert.deepEqual(peopleQuery('+1 23-45', 3), { kind: 'phone', digits: '345' });
    assert.deepEqual(peopleQuery('0-12', 3), { kind: 'phone', digits: '012' }, 'no longer than the tail: all of it');
  });

  test('anything with letters is words, three at most; blank is nothing', () => {
    assert.deepEqual(peopleQuery('Ana 12'), { kind: 'words', words: ['Ana', '12'] });
    assert.deepEqual(peopleQuery('Ana María Pérez López'), { kind: 'words', words: ['Ana', 'María', 'Pérez'] });
    assert.deepEqual(peopleQuery('   '), { kind: 'none' });
  });
});
