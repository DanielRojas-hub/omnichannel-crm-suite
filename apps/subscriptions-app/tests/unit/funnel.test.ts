import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  type Gql,
  applyPaymentToFunnel,
  churn,
  moveAfterPayment,
  moveBySubscription,
  moveStage,
  openLead,
  openRenewal,
  staleLeads,
  syncLabels,
} from 'src/logic-functions/handlers/funnel';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { NOW, payment, paymentNodes, person, subscription, usd } from './fixtures';

// El embudo del cliente, sobre la persona: las mismas funciones que llaman los
// workflows, con el cuerpo cambiado. Cada prueba mira qué escribe en la
// persona —o que no escribe nada— a partir de la tabla de handlers/stages.ts.

type Filter = Record<string, unknown>;

/** A root answered by filter: the funnel asks the same object for different things. */
const by = (pick: (filter: Filter) => unknown[]) => (selection: Record<string, unknown>) =>
  connection(pick(((selection.__args as { filter?: Filter } | undefined)?.filter ?? {}) as Filter));

const has = (filter: Filter, text: string) => JSON.stringify(filter).includes(text);

const conversation = (patch: Record<string, unknown> = {}) => ({
  id: 'conv-1',
  personId: 'person-1',
  assigneeMemberId: 'member-2',
  labels: [] as string[],
  createdAt: '2026-09-09T10:00:00.000Z',
  ...patch,
});

/**
 * The chat side, through raw GraphQL: one conversation and, when given, the
 * brand of its inbox. Without one, the inbox query fails, as it does against a
 * Chat app older than the field.
 */
const fakeGql = (row: ReturnType<typeof conversation> | null, inbox?: { brand: string | null }, asked: string[] = []): Gql => async (query) => {
  asked.push(query);
  if (query.includes('chatConversations')) return { chatConversations: { edges: row ? [{ node: row }] : [] } };
  if (query.includes('chatInboxes') && inbox) return { chatInboxes: { edges: [{ node: inbox }] } };

  throw new Error(`unexpected chat query: ${query}`);
};

/** The two companies of the client, as platforms. */
const platforms = connection([
  { id: 'plat-enlinea', name: 'ENLINEA', code: 'ENLINEA' },
  { id: 'plat-mv', name: 'MV PLAY', code: 'STREAMBOX' },
]);

const personWrites = (client: FakeCoreApiClient) => client.mutationsNamed('updatePerson').map((entry) => entry.args.data as Record<string, unknown>);

/** Someone who is not in the funnel yet. */
const stranger = (patch = {}) => person({ customerStatus: null, customerSince: null, platformId: null, stageChangedAt: null, ...patch });

describe('openLead', () => {
  // #312: nobody owns a customer. Whoever has the conversation is who talks to
  // them now; the lead is the platform team's.
  test('a conversation makes a stranger a lead, dated today, and its assignee does not become their owner', async () => {
    const client = new FakeCoreApiClient({ people: connection([stranger()]) });

    const result = await openLead(client.asClient(), fakeGql(conversation({ assigneeMemberId: 'member-2' })), { conversationId: 'conv-1', now: NOW });

    assert.deepEqual(result, { ok: true, personId: 'person-1', stage: 'LEAD', moved: true });
    assert.deepEqual(personWrites(client), [{ customerStatus: 'LEAD', stageChangedAt: NOW }]);
  });

  test('a lead keeps their date: the chat reassigning them moves nothing', async () => {
    const lead = person({ customerStatus: 'LEAD', customerSince: null, stageChangedAt: '2026-09-01T00:00:00.000Z' });
    const client = new FakeCoreApiClient({ people: connection([lead]) });

    const result = await openLead(client.asClient(), fakeGql(conversation({ assigneeMemberId: 'member-9' })), { conversationId: 'conv-1', now: NOW });

    assert.equal(result.moved, false);
    assert.deepEqual(personWrites(client), []);
  });

  test('a lost lead comes back with a conversation that began after the loss', async () => {
    const lost = person({ customerStatus: 'LOST', customerSince: null, stageChangedAt: '2026-09-05T00:00:00.000Z' });
    const client = new FakeCoreApiClient({ people: connection([lost]) });

    const result = await openLead(client.asClient(), fakeGql(conversation({ createdAt: '2026-09-09T10:00:00.000Z' })), { conversationId: 'conv-1', now: NOW });

    assert.equal(result.stage, 'LEAD');
    assert.deepEqual(personWrites(client), [{ customerStatus: 'LEAD', stageChangedAt: NOW, lostReason: null }], 'no longer lost: the reason goes');
  });

  test('an old conversation linked late does not bring a lost lead back', async () => {
    const lost = person({ customerStatus: 'LOST', customerSince: null, stageChangedAt: '2026-09-05T00:00:00.000Z' });
    const client = new FakeCoreApiClient({ people: connection([lost]) });

    const result = await openLead(client.asClient(), fakeGql(conversation({ createdAt: '2026-08-20T10:00:00.000Z' })), { conversationId: 'conv-1', now: NOW });

    assert.equal(result.moved, false);
    assert.deepEqual(personWrites(client), []);
  });

  test('a customer who writes stays a customer, and nothing is written', async () => {
    const client = new FakeCoreApiClient({ people: connection([person()]) });

    const result = await openLead(client.asClient(), fakeGql(conversation({ assigneeMemberId: 'member-2' })), { conversationId: 'conv-1', now: NOW });

    assert.deepEqual(result, { ok: true, personId: 'person-1', stage: 'ACTIVE', moved: false });
    assert.deepEqual(personWrites(client), []);
  });

  // Where they buy, from the chat, while nobody has said it yet: the inbox's
  // brand, or a label naming a platform, which wins (platform-from-chat.ts).
  test('a stranger who writes to an inbox with a brand gets that platform', async () => {
    const client = new FakeCoreApiClient({ people: connection([stranger()]), platforms });

    await openLead(client.asClient(), fakeGql(conversation({ chatInboxId: 'inbox-1' }), { brand: 'MV PLAY' }), { conversationId: 'conv-1', now: NOW });

    assert.deepEqual(personWrites(client), [{ platformId: 'plat-mv', customerStatus: 'LEAD', stageChangedAt: NOW }]);
  });

  test('a label naming a platform beats the inbox brand', async () => {
    const client = new FakeCoreApiClient({ people: connection([stranger()]), platforms });
    const labelled = conversation({ chatInboxId: 'inbox-1', labels: ['enlinea'] });

    await openLead(client.asClient(), fakeGql(labelled, { brand: 'MV PLAY' }), { conversationId: 'conv-1', now: NOW });

    assert.equal(personWrites(client)[0].platformId, 'plat-enlinea');
  });

  test('a Chat app without brands opens the lead anyway, without a platform', async () => {
    const client = new FakeCoreApiClient({ people: connection([stranger()]), platforms });

    const result = await openLead(client.asClient(), fakeGql(conversation({ chatInboxId: 'inbox-1' })), { conversationId: 'conv-1', now: NOW });

    assert.equal(result.stage, 'LEAD');
    assert.equal('platformId' in personWrites(client)[0], false);
  });

  test('a person who has a platform keeps it, and nothing is looked up for it', async () => {
    const asked: string[] = [];
    const client = new FakeCoreApiClient({ people: connection([person()]), platforms });

    await openLead(client.asClient(), fakeGql(conversation({ chatInboxId: 'inbox-1', labels: ['enlinea'] }), { brand: 'MV PLAY' }, asked), { conversationId: 'conv-1', now: NOW });

    assert.deepEqual(personWrites(client), []);
    assert.equal(asked.some((query) => query.includes('chatInboxes')), false);
    assert.equal(client.queries.some((query) => query.name === 'platforms'), false);
  });

  test('without a person there is nothing to open, and an unknown conversation is an error', async () => {
    const client = new FakeCoreApiClient();

    assert.equal((await openLead(client.asClient(), fakeGql(conversation({ personId: null })), { conversationId: 'conv-1' })).skipped, 'the conversation has no person yet');
    assert.equal((await openLead(client.asClient(), fakeGql(null), { conversationId: 'conv-1' })).ok, false);
    assert.equal(client.mutations.length, 0);
  });
});

describe('syncLabels', () => {
  test('the "cotizado" label moves a lead to Quoted', async () => {
    const client = new FakeCoreApiClient({ people: connection([person({ customerStatus: 'LEAD', customerSince: null })]) });

    const result = await syncLabels(client.asClient(), fakeGql(conversation({ labels: ['vip', 'Cotizado'] })), { conversationId: 'conv-1', now: NOW });

    assert.equal(result.stage, 'QUOTED');
    assert.deepEqual(personWrites(client), [{ customerStatus: 'QUOTED', stageChangedAt: NOW }]);
  });

  test('the "perdido" label loses a prospect, with the reason "other"', async () => {
    const client = new FakeCoreApiClient({ people: connection([person({ customerStatus: 'TRIAL', customerSince: null })]) });

    await syncLabels(client.asClient(), fakeGql(conversation({ labels: ['perdido'] })), { conversationId: 'conv-1', now: NOW });

    assert.deepEqual(personWrites(client), [{ lostReason: 'OTHER', customerStatus: 'LOST', stageChangedAt: NOW }]);
  });

  test('labels never move a customer who buys', async () => {
    const client = new FakeCoreApiClient({ people: connection([person()]) });

    const result = await syncLabels(client.asClient(), fakeGql(conversation({ labels: ['prueba'] })), { conversationId: 'conv-1', now: NOW });

    assert.equal(result.moved, false);
    assert.match(result.skipped ?? '', /ACTIVE/);
    assert.deepEqual(personWrites(client), []);
  });

  test('a conversation without labels moves nobody, and reads nobody', async () => {
    const client = new FakeCoreApiClient();

    assert.equal((await syncLabels(client.asClient(), fakeGql(conversation({ labels: [] })), { conversationId: 'conv-1' })).skipped, 'no funnel label on the conversation');
    assert.equal(client.queries.length, 0);
  });

  test('a label that means nothing here moves nobody; for a person with a platform, not even the platforms are read', async () => {
    const client = new FakeCoreApiClient({ people: connection([person()]), platforms });

    const result = await syncLabels(client.asClient(), fakeGql(conversation({ labels: ['vip'] })), { conversationId: 'conv-1' });

    assert.equal(result.skipped, 'no funnel label on the conversation');
    assert.equal(client.queries.some((query) => query.name === 'platforms'), false);
    assert.equal(client.mutations.length, 0);
  });

  test('a label naming a platform gives it to a person without one, whatever their stage', async () => {
    const client = new FakeCoreApiClient({ people: connection([person({ platformId: null })]), platforms });

    const result = await syncLabels(client.asClient(), fakeGql(conversation({ labels: ['mv-play'] })), { conversationId: 'conv-1', now: NOW });

    assert.deepEqual(result, { ok: true, personId: 'person-1', stage: 'ACTIVE', moved: false });
    assert.deepEqual(personWrites(client), [{ platformId: 'plat-mv' }]);
  });

  test('a funnel label and a platform label together: the lead moves and gets the platform', async () => {
    const client = new FakeCoreApiClient({ people: connection([stranger({ customerStatus: 'LEAD' })]), platforms });

    await syncLabels(client.asClient(), fakeGql(conversation({ labels: ['cotizado', 'ENLINEA'] })), { conversationId: 'conv-1', now: NOW });

    assert.deepEqual(personWrites(client), [{ platformId: 'plat-enlinea', customerStatus: 'QUOTED', stageChangedAt: NOW }]);
  });
});

describe('moveStage', () => {
  const pricePackage = {
    id: 'pkg-1',
    name: '1 month',
    servicePlanId: 'plan-1',
    duration: 1,
    durationUnit: 'MONTH',
    bonus: 0,
    priceTier: 'STANDARD',
    price: { amountMicros: '20000000', currencyCode: 'USD' },
    servicePlan: { id: 'plan-1', name: '1 device', serviceId: 'svc-1' },
  };
  const catalog = {
    pricePackages: connection([pricePackage]),
    services: connection([{ id: 'svc-1', name: 'MV PLAY IPTV', platformId: 'plat-9' }]),
  };

  test('"Quote sent" moves a lead to Quoted with the package, its price and its platform', async () => {
    const client = new FakeCoreApiClient({ people: connection([stranger({ customerStatus: 'LEAD' })]), ...catalog });

    const result = await moveStage(client.asClient(), { personId: 'person-1', stage: 'QUOTED', pricePackageId: 'pkg-1', currencyCode: 'USD', now: NOW });

    assert.equal(result.stage, 'QUOTED');
    assert.deepEqual(personWrites(client), [
      { quotedPackageId: 'pkg-1', quotedAmount: usd(20), platformId: 'plat-9', customerStatus: 'QUOTED', stageChangedAt: NOW },
    ]);
  });

  test('a quote to a customer who buys is kept, and they do not move', async () => {
    const client = new FakeCoreApiClient({ people: connection([person()]), ...catalog });

    const result = await moveStage(client.asClient(), { personId: 'person-1', stage: 'QUOTED', pricePackageId: 'pkg-1', amount: 18, currencyCode: 'USD', now: NOW });

    assert.deepEqual(result, { ok: true, personId: 'person-1', stage: 'ACTIVE', moved: false });
    assert.deepEqual(personWrites(client), [{ quotedPackageId: 'pkg-1', quotedAmount: usd(18) }]);
  });

  // #224: the stage stayed Blocked, but the quote was written on them all the same.
  test('a blocked customer is not quoted: refused, and nothing is written', async () => {
    const client = new FakeCoreApiClient({ people: connection([person({ customerStatus: 'BLOCKED' })]), ...catalog });

    const result = await moveStage(client.asClient(), { personId: 'person-1', stage: 'QUOTED', pricePackageId: 'pkg-1', currencyCode: 'USD', now: NOW });

    assert.equal(result.ok, false);
    assert.deepEqual(result.errorMessage, { code: 'CUSTOMER_BLOCKED', params: { customer: 'Ana Pérez' } });
    assert.deepEqual(personWrites(client), []);
  });

  test('"Mark lost" loses a prospect with the reason, and refuses a customer', async () => {
    const lead = new FakeCoreApiClient({ people: connection([person({ customerStatus: 'QUOTED', customerSince: null })]) });

    await moveStage(lead.asClient(), { personId: 'person-1', stage: 'LOST', lostReason: 'PRICE', currencyCode: 'USD', now: NOW });

    assert.deepEqual(personWrites(lead), [{ lostReason: 'PRICE', customerStatus: 'LOST', stageChangedAt: NOW }]);

    const customer = new FakeCoreApiClient({ people: connection([person()]) });
    const refused = await moveStage(customer.asClient(), { personId: 'person-1', stage: 'LOST', lostReason: 'PRICE', currencyCode: 'USD', now: NOW });

    assert.match(refused.skipped ?? '', /only a lead can be lost/);
    assert.deepEqual(refused.skippedMessage, { code: 'ONLY_LEAD_CAN_BE_LOST', params: { stage: 'ACTIVE' } }, 'the page says it with the stage\'s name');
    assert.deepEqual(personWrites(customer), []);
  });

  test('any other stage is set as asked, by hand — Blocked included', async () => {
    const client = new FakeCoreApiClient({ people: connection([person()]) });

    await moveStage(client.asClient(), { personId: 'person-1', stage: 'BLOCKED', currencyCode: 'USD', now: NOW });

    assert.deepEqual(personWrites(client), [{ customerStatus: 'BLOCKED', stageChangedAt: NOW }]);
  });

  test('a form still open on a card sends its opportunity, and its person is moved', async () => {
    const client = new FakeCoreApiClient({
      opportunities: connection([{ pointOfContactId: 'person-1' }]),
      people: connection([person({ customerStatus: 'LEAD', customerSince: null })]),
    });

    const result = await moveStage(client.asClient(), { opportunityId: 'opp-1', stage: 'LOST', lostReason: 'NO_RESPONSE', currencyCode: 'USD', now: NOW });

    assert.equal(result.stage, 'LOST');
    assert.equal(personWrites(client)[0].lostReason, 'NO_RESPONSE');
  });
});

describe('moveAfterPayment', () => {
  const at = { now: NOW, expiryReminderDays: 3, graceDays: 7 };
  const paid = (who: ReturnType<typeof person>, amount = 85) => ({
    person: who,
    subscriptionId: 'sub-1',
    platformId: 'plat-1',
    amountMicros: amount * 1_000_000,
  });

  // #312: the seller is who earns the commission (accrue-commission.ts), not the
  // customer's owner: nobody owns one.
  test('money makes a customer of a prospect, dated, with the first paid day and the platform, and no owner', async () => {
    const client = new FakeCoreApiClient();

    const result = await moveAfterPayment(client.asClient(), paid(stranger({ customerStatus: 'TRIAL' })), at);

    assert.equal(result.becameCustomer, true);
    assert.deepEqual(personWrites(client), [{ platformId: 'plat-1', customerSince: '2026-09-10', customerStatus: 'ACTIVE', stageChangedAt: NOW }]);
  });

  test('a free payment puts a lead on trial and makes no customer', async () => {
    const client = new FakeCoreApiClient();

    const result = await moveAfterPayment(client.asClient(), paid(person({ customerStatus: 'LEAD', customerSince: null }), 0), at);

    assert.equal(result.becameCustomer, false);
    assert.deepEqual(personWrites(client), [{ customerStatus: 'TRIAL', stageChangedAt: NOW }]);
  });

  test('a customer up for renewal of something else too stays up for renewal', async () => {
    const due = new FakeCoreApiClient({ subscriptions: connection([{ id: 'sub-2' }]) });

    await moveAfterPayment(due.asClient(), paid(person({ customerStatus: 'RENEWAL' })), at);

    assert.deepEqual(personWrites(due), []);

    const settled = new FakeCoreApiClient({ subscriptions: connection([]) });
    const result = await moveAfterPayment(settled.asClient(), paid(person({ customerStatus: 'RENEWAL' })), at);

    assert.equal(result.becameCustomer, false, 'a renewal is not a new customer');
    assert.deepEqual(personWrites(settled), [{ customerStatus: 'ACTIVE', stageChangedAt: NOW }]);
  });

  test('a lost lead who pays is a customer, and no longer lost for any reason', async () => {
    const client = new FakeCoreApiClient();

    await moveAfterPayment(client.asClient(), paid(person({ customerStatus: 'LOST', customerSince: null })), at);

    assert.deepEqual(personWrites(client), [{ customerSince: '2026-09-10', customerStatus: 'ACTIVE', stageChangedAt: NOW, lostReason: null }]);
  });

  test('nothing moves a blocked customer', async () => {
    const client = new FakeCoreApiClient();

    await moveAfterPayment(client.asClient(), paid(person({ customerStatus: 'BLOCKED' })), at);

    assert.deepEqual(personWrites(client), []);
  });

  test('the workflow on appliedAt does the same for an applied payment, and waits for one that is not', async () => {
    const applied = payment({ appliedAt: NOW, subscription: subscription({ person: person({ customerStatus: 'QUOTED', customerSince: null }) }) });
    const client = new FakeCoreApiClient(paymentNodes(applied));

    const result = await applyPaymentToFunnel(client.asClient(), { paymentId: 'pay-1', expiryReminderDays: 3, graceDays: 7 });

    assert.equal(result.stage, 'ACTIVE');

    const pending = new FakeCoreApiClient(paymentNodes(payment()));

    assert.equal((await applyPaymentToFunnel(pending.asClient(), { paymentId: 'pay-1', expiryReminderDays: 3, graceDays: 7 })).skipped, 'the payment has not been applied yet');
  });
});

describe('staleLeads', () => {
  const lead = (patch = {}) => ({
    id: 'person-1',
    name: { firstName: 'Ana', lastName: 'Pérez' },
    customerStatus: 'QUOTED',
    stageChangedAt: '2026-09-06T00:00:00.000Z',
    createdAt: '2026-08-01T00:00:00.000Z',
    ...patch,
  });

  test('asks for the prospects that did not move, counting from their creation when they have no date', async () => {
    const client = new FakeCoreApiClient();

    await staleLeads(client.asClient(), { staleDays: 3, now: NOW });

    const filter = client.queries.find((query) => query.name === 'people')?.args.filter as Filter;

    assert.ok(has(filter, '"customerStatus":{"in":["LEAD","QUOTED","TRIAL"]}'));
    assert.ok(has(filter, '"stageChangedAt":{"is":"NULL"}') && has(filter, '"createdAt"'));
  });

  test('a follow-up task for the team of a stale lead; at twice the delay, lost, and a task dated that day (#229, #312)', async () => {
    const client = new FakeCoreApiClient({
      people: connection([lead(), lead({ id: 'person-2', stageChangedAt: '2026-09-01T00:00:00.000Z' })]),
      taskTargets: connection([
        { id: 'target-1', task: { id: 'task-9', title: 'Follow up: Ana Pérez', status: 'TODO', createdBy: { source: 'APPLICATION' } } },
      ]),
    });

    const result = await staleLeads(client.asClient(), { staleDays: 3, now: NOW });

    // The first already has its open «Follow up» — the English title of before is the same task (#237): nothing new.
    // The second is lost, and the team of their platform is told.
    assert.deepEqual(result, { ok: true, checked: 2, tasks: 1, lost: 1 });
    assert.deepEqual(personWrites(client), [{ lostReason: 'NO_RESPONSE', customerStatus: 'LOST', stageChangedAt: NOW }]);
    assert.deepEqual(client.mutationsNamed('updatePerson')[0].args.id, 'person-2');
    assert.deepEqual(client.mutationsNamed('createTask')[0].args.data, {
      title: 'Perdido, sin respuesta: Ana Pérez',
      status: 'TODO',
      bodyV2: { markdown: 'Sin movimiento desde el 2026-09-01: el barrido diario lo dio por perdido (sin respuesta). Si vuelve a escribir, muévelo otra vez en el embudo.' },
      dueAt: NOW,
    });
    // Its follow-up closes with the move, in sync-person-stage (tasks.ts), not here.
    assert.deepEqual(client.mutationsNamed('updateTask'), []);
  });

  // #312: the task is nobody's, on the lead: the Home of every agent of their platform shows it.
  test('the task goes to nobody, and hangs off the lead', async () => {
    const client = new FakeCoreApiClient({ people: connection([lead()]) });

    await staleLeads(client.asClient(), { staleDays: 3, now: NOW });

    assert.equal('assigneeId' in (client.mutationsNamed('createTask')[0].args.data as Record<string, unknown>), false);
    assert.deepEqual(client.mutationsNamed('createTaskTarget')[0].args.data, { taskId: 'createTask-id', targetPersonId: 'person-1' });
    assert.equal(JSON.stringify(client.selections).includes('customerOwner'), false, 'nothing asks who looked after them');
  });
});

describe('the renewals', () => {
  test('a paid subscription about to expire puts its customer up for renewal', async () => {
    const client = new FakeCoreApiClient({ subscriptions: connection([subscription()]) });

    const result = await openRenewal(client.asClient(), { subscriptionId: 'sub-1', now: NOW });

    assert.deepEqual(result, { ok: true, personId: 'person-1', stage: 'RENEWAL', moved: true });
    assert.deepEqual(personWrites(client), [{ customerStatus: 'RENEWAL', stageChangedAt: NOW }]);
  });

  // #312: the seller of the last payment no longer becomes the customer's owner.
  test('the renewal does not look for the last seller: nobody becomes the owner', async () => {
    const client = new FakeCoreApiClient({
      subscriptions: connection([subscription({ person: person({ platformId: null }) })]),
      payments: connection([{ id: 'pay-1', employee: { workspaceMemberId: 'member-7' } }]),
    });

    await openRenewal(client.asClient(), { subscriptionId: 'sub-1', now: NOW });

    assert.deepEqual(personWrites(client), [{ platformId: 'plat-1', customerStatus: 'RENEWAL', stageChangedAt: NOW }]);
    assert.equal(client.queries.some((query) => query.name === 'payments'), false);
  });

  test('a trial is not renewed', async () => {
    const client = new FakeCoreApiClient({ subscriptions: connection([subscription({ isTrial: true })]) });

    assert.equal((await openRenewal(client.asClient(), { subscriptionId: 'sub-1' })).skipped, 'trials are not renewed, they are sold');
    assert.equal((await moveBySubscription(client.asClient(), { subscriptionId: 'sub-1', stage: 'AT_RISK' })).moved, false);
    assert.deepEqual(personWrites(client), []);
  });

  test('an expired subscription keeps them up for renewal; churned, they are inactive', async () => {
    const expired = new FakeCoreApiClient({ subscriptions: connection([subscription()]) });

    await moveBySubscription(expired.asClient(), { subscriptionId: 'sub-1', stage: 'AT_RISK', now: NOW });

    assert.deepEqual(personWrites(expired), [{ customerStatus: 'RENEWAL', stageChangedAt: NOW }]);

    const churned = new FakeCoreApiClient({ subscriptions: connection([subscription({ person: person({ customerStatus: 'RENEWAL' }) })]) });

    await moveBySubscription(churned.asClient(), { subscriptionId: 'sub-1', stage: 'CHURNED', now: NOW });

    assert.deepEqual(personWrites(churned), [{ customerStatus: 'INACTIVE', stageChangedAt: NOW }]);
  });
});

describe('churn', () => {
  const expiredLongAgo = { id: 'sub-1', personId: 'person-1' };

  test('a customer up for renewal with nothing live past the grace days becomes inactive', async () => {
    const client = new FakeCoreApiClient({
      subscriptions: by((filter) => (has(filter, '"status":{"eq":"EXPIRED"}') ? [expiredLongAgo] : [])),
      people: connection([person({ customerStatus: 'RENEWAL' })]),
    });

    const result = await churn(client.asClient(), { graceDays: 7, now: NOW });

    assert.deepEqual(result, { ok: true, checked: 1, inactive: 1, tasks: 1 });
    assert.deepEqual(personWrites(client), [{ customerStatus: 'INACTIVE', stageChangedAt: NOW }]);
    // They leave the Home and the funnel: a task dated that day says so (#229), for the team of their platform (#312).
    const task = client.mutationsNamed('createTask')[0].args.data as Record<string, unknown>;

    assert.equal(task.title, 'Ahora inactivo: Ana Pérez');
    assert.equal(task.dueAt, NOW);
    assert.equal('assigneeId' in task, false);
    assert.deepEqual(client.mutationsNamed('createTaskTarget')[0].args.data, { taskId: 'createTask-id', targetPersonId: 'person-1' });
  });

  test('something live, or something that lapsed within the grace days, keeps them', async () => {
    const client = new FakeCoreApiClient({
      subscriptions: by((filter) => (has(filter, '"status":{"eq":"EXPIRED"}') ? [expiredLongAgo] : [{ id: 'sub-2' }])),
      people: connection([person({ customerStatus: 'RENEWAL' })]),
    });

    assert.deepEqual(await churn(client.asClient(), { graceDays: 7, now: NOW }), { ok: true, checked: 1, inactive: 0, tasks: 0 });
    assert.deepEqual(personWrites(client), []);
    assert.deepEqual(client.mutationsNamed('createTask'), []);
  });

  test('an inactive or blocked customer is not looked at again', async () => {
    const client = new FakeCoreApiClient({
      subscriptions: by((filter) => (has(filter, '"status":{"eq":"EXPIRED"}') ? [expiredLongAgo] : [])),
      people: connection([person({ customerStatus: 'INACTIVE' })]),
    });

    assert.deepEqual(await churn(client.asClient(), { graceDays: 7, now: NOW }), { ok: true, checked: 0, inactive: 0, tasks: 0 });
  });
});
