import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { isRefund, refundAssignee, refundTaskBody, settleRefund } from 'src/logic-functions/handlers/refund';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { NOW, payment, paymentNodes, subscription } from './fixtures';

// #195: a refunded payment kept its PENDING commission, which the next "Pay team
// commissions" shared out, and the month it had added. Decided on 2026-09-24:
// the pending commission is voided; a paid one and the service time are the
// owner's to decide, in a task due today.

const commission = (status: string) =>
  connection([{ id: 'com-1', name: '10% · $8.50 · MV PLAY', status, employeeId: 'emp-1', teamId: 'team-1', amount: { amountMicros: '8500000', currencyCode: 'USD' } }]);

const refunded = (patch: Parameters<typeof payment>[0] = {}) =>
  payment({
    name: '12 months · $85 · 2026-09-10',
    status: 'REFUNDED',
    appliedAt: NOW,
    extendedUntil: '2027-10-01T00:00:00.000Z',
    subscription: subscription({ expiresAt: '2027-10-01T00:00:00.000Z' }),
    ...patch,
  });

const taskOf = (client: FakeCoreApiClient) => client.mutationsNamed('createTask')[0]?.args.data as Record<string, unknown> | undefined;

describe('settleRefund', () => {
  test('a pending commission is voided, and the owner gets the time to decide on, due today', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(refunded()), commissions: commission('PENDING') });

    const result = await settleRefund(client.asClient(), { paymentId: 'pay-1', assigneeId: 'owner-1', now: NOW });

    assert.equal(result.commission, 'voided');
    assert.deepEqual(client.mutationsNamed('updateCommission')[0].args, { id: 'com-1', data: { status: 'VOID' } });

    const task = taskOf(client);

    assert.equal(task?.title, 'Reembolso: 12 months · $85 · 2026-09-10 (pay-1)', 'the name of an older payment stays as it was');
    assert.equal(task?.assigneeId, 'owner-1');
    assert.equal(task?.dueAt, NOW, 'due today: a task without a date never showed on Home');
    assert.match((task?.bodyV2 as { markdown: string }).markdown, /queda anulada/);
    assert.match((task?.bodyV2 as { markdown: string }).markdown, /hasta el 2027-10-01/);
    assert.deepEqual(
      client.mutationsNamed('createTaskTarget').map((entry) => entry.args.data),
      [{ taskId: 'createTask-id', targetPersonId: 'person-1' }, { taskId: 'createTask-id', targetSubscriptionId: 'sub-1' }],
    );
  });

  test('a paid commission is left alone: taking it back is the owner’s call', async () => {
    const client = new FakeCoreApiClient({
      ...paymentNodes(refunded()),
      commissions: commission('PAID'),
      teams: connection([{ id: 'team-1', name: 'Ventas', platformId: null }]),
    });

    const result = await settleRefund(client.asClient(), { paymentId: 'pay-1', assigneeId: 'owner-1', now: NOW });

    assert.equal(result.commission, 'paid');
    assert.equal(client.mutationsNamed('updateCommission').length, 0);
    assert.match((taskOf(client)?.bodyV2 as { markdown: string }).markdown, /ya estaba pagada a Ventas\. Decide si la recuperas/);
  });

  test('two payments with one name get a task each: a double charge refunded twice', async () => {
    const first = new FakeCoreApiClient({ ...paymentNodes(refunded({ id: 'aaaaaaaa-1111' })), commissions: commission('PENDING') });
    const second = new FakeCoreApiClient({ ...paymentNodes(refunded({ id: 'bbbbbbbb-2222' })), commissions: commission('PAID') });

    await settleRefund(first.asClient(), { paymentId: 'aaaaaaaa-1111', assigneeId: null, now: NOW });
    await settleRefund(second.asClient(), { paymentId: 'bbbbbbbb-2222', assigneeId: null, now: NOW });

    assert.notEqual(taskOf(first)?.title, taskOf(second)?.title);
  });

  test('a paid commission asks for a decision even when the payment added no time', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(refunded({ appliedAt: null, extendedUntil: null })), commissions: commission('PAID') });

    const result = await settleRefund(client.asClient(), { paymentId: 'pay-1', assigneeId: null, now: NOW });

    assert.notEqual(result.taskId, null);
  });

  test('nothing to decide, no task: no time added and nobody paid', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(refunded({ appliedAt: null, extendedUntil: null })), commissions: commission('PENDING') });

    const result = await settleRefund(client.asClient(), { paymentId: 'pay-1', assigneeId: 'owner-1', now: NOW });

    assert.equal(result.commission, 'voided');
    assert.equal(result.taskId, null);
    assert.equal(client.mutationsNamed('createTask').length, 0);
  });

  test('a payment that is not refunded, by the time this runs, is left as it is', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(refunded({ status: 'CONFIRMED' })), commissions: commission('PENDING') });

    const result = await settleRefund(client.asClient(), { paymentId: 'pay-1', assigneeId: 'owner-1', now: NOW });

    assert.match(result.skipped ?? '', /CONFIRMED/);
    assert.equal(client.mutations.length, 0);
  });
});

describe('refundTaskBody', () => {
  test('says what the refund did and what is left to decide', () => {
    const body = refundTaskBody({
      paymentName: '1 mes · 15 USD · 2026-09-24',
      amount: '15 USD',
      outcome: 'none',
      commission: null,
      teamName: '',
      subscriptionName: 'Ana Pérez · MV PLAY',
      extendedUntil: '2026-10-24T12:00:00.000Z',
      expiresAt: '2026-10-24T12:00:00.000Z',
    });

    assert.equal(
      body,
      [
        'Se reembolsó 1 mes · 15 USD · 2026-09-24 (15 USD).',
        '',
        '- Comisión: no tenía.',
        '- Tiempo de servicio: este pago había alargado Ana Pérez · MV PLAY hasta el 2026-10-24, y ahora termina el 2026-10-24. No se quitó nada: acórtala a mano si el cliente debe perder ese tiempo.',
      ].join('\n'),
    );
  });
});

describe('who and when', () => {
  test('only a change to REFUNDED counts', () => {
    assert.equal(isRefund({ properties: { before: { status: 'CONFIRMED' }, after: { status: 'REFUNDED' } } }), true);
    assert.equal(isRefund({ properties: { before: { status: 'PENDING' }, after: { status: 'CONFIRMED' } } }), false);
    assert.equal(isRefund({}), false);
  });

  test('the task is for whoever refunded when they handle money, else for the owner by email', () => {
    const owner = { workspaceMemberId: 'owner-2', canManageMoney: true, canInstall: false };
    const agent = { workspaceMemberId: 'agent-1', canManageMoney: false, canInstall: false };

    assert.equal(refundAssignee(owner, 'owner-by-email'), 'owner-2');
    assert.equal(refundAssignee(agent, 'owner-by-email'), 'owner-by-email');
    assert.equal(refundAssignee(agent, null), null);
  });
});
