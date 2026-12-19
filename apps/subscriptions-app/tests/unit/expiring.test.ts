import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { findExpiringSubscriptions, needsReminder, sweepSubscriptions } from 'src/logic-functions/handlers/expiring';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { NOW, person, subscription } from './fixtures';

describe('needsReminder', () => {
  const soon = subscription({ expiresAt: '2026-09-12T00:00:00.000Z' });

  test('never reminded → yes', () => {
    assert.equal(needsReminder(soon, 3 * 1440), true);
  });

  test('reminded for this expiry → no', () => {
    assert.equal(needsReminder({ ...soon, reminderSentAt: '2026-09-10T09:00:00.000Z' }, 3 * 1440), false);
  });

  test('reminded for a previous expiry, renewed since → yes again', () => {
    assert.equal(needsReminder({ ...soon, reminderSentAt: '2026-06-01T09:00:00.000Z' }, 3 * 1440), true);
  });

  test('no expiry → nothing to remind', () => {
    assert.equal(needsReminder({ ...soon, expiresAt: null }, 3 * 1440), false);
  });
});

describe('findExpiringSubscriptions', () => {
  test('asks for the window and shapes each row for the notification step, in one query', async () => {
    const row = subscription({ expiresAt: '2026-09-12T12:00:00.000Z' });
    const client = new FakeCoreApiClient({ subscriptions: connection([row]) });
    const result = await findExpiringSubscriptions(client.asClient(), { windowMinutes: 3 * 1440, now: NOW });

    assert.equal(result.count, 1);
    assert.deepEqual(result.records[0], {
      subscriptionId: 'sub-1',
      subscriptionName: 'Ana Pérez · MV PLAY · MV PLAY IPTV',
      personId: 'person-1',
      customerName: 'Ana Pérez',
      serviceName: 'MV PLAY IPTV',
      platformName: 'MV PLAY',
      expiresAt: '2026-09-12T12:00:00.000Z',
      expiresOn: '2026-09-12',
      daysLeft: 2,
      minutesLeft: 2880,
      timeLeft: '2 d',
      isTrial: false,
    });
    assert.deepEqual(result.subscriptionIds, ['sub-1'], 'what the loops search by');
    assert.equal(client.queries.length, 1, 'person and platform ride along: no second hop');

    const filter = client.queries[0].args.filter as { and: Record<string, unknown>[] };

    assert.deepEqual(filter.and[0], { status: { eq: 'ACTIVE' } });
    assert.deepEqual(filter.and[1], { or: [{ isTrial: { eq: false } }, { isTrial: { is: 'NULL' } }] }, 'paid ones only by default');
    assert.deepEqual(filter.and[2], { expiresAt: { gte: NOW } });
    assert.deepEqual(filter.and[3], { expiresAt: { lte: '2026-09-13T12:00:00.000Z' } });
  });

  test('the trial pass asks for trials within minutes and says the time left in words', async () => {
    const row = subscription({ isTrial: true, expiresAt: '2026-09-10T12:25:00.000Z' });
    const client = new FakeCoreApiClient({ subscriptions: connection([row]) });
    const result = await findExpiringSubscriptions(client.asClient(), { windowMinutes: 30, trials: true, now: NOW });

    assert.equal(result.count, 1);
    assert.equal(result.records[0].timeLeft, '25 min');
    assert.equal(result.records[0].isTrial, true);

    const filter = client.queries[0].args.filter as { and: Record<string, unknown>[] };

    assert.deepEqual(filter.and[1], { isTrial: { eq: true } });
    assert.deepEqual(filter.and[3], { expiresAt: { lte: '2026-09-10T12:30:00.000Z' } });
  });

  test('the ids the loops search by are those of the records, in the same order', async () => {
    const rows = [
      subscription({ id: 'sub-a', expiresAt: '2026-09-11T12:00:00.000Z' }),
      subscription({ id: 'sub-b', expiresAt: '2026-09-12T12:00:00.000Z', reminderSentAt: '2026-09-10T09:00:00.000Z' }),
      subscription({ id: 'sub-c', expiresAt: '2026-09-12T18:00:00.000Z' }),
    ];
    const client = new FakeCoreApiClient({ subscriptions: connection(rows) });
    const result = await findExpiringSubscriptions(client.asClient(), { windowMinutes: 3 * 1440, now: NOW });

    assert.deepEqual(result.subscriptionIds, ['sub-a', 'sub-c'], 'the one already reminded is in neither');
    assert.deepEqual(result.records.map((record) => record.subscriptionId), result.subscriptionIds);
  });
});

describe('sweepSubscriptions', () => {
  test('expires what lapsed and reports it', async () => {
    const client = new FakeCoreApiClient({
      subscriptions: connection([subscription({ id: 'sub-old', expiresAt: '2026-09-01T00:00:00.000Z' })]),
    });
    const result = await sweepSubscriptions(client.asClient(), { now: NOW });

    assert.equal(result.expired, 1);
    assert.equal(result.expiredRecords[0].subscriptionId, 'sub-old');
    assert.deepEqual(client.mutationsNamed('updateSubscription')[0].args, { id: 'sub-old', data: { status: 'EXPIRED' } });
    assert.deepEqual(client.mutationsNamed('createTask'), [], 'a paid subscription leaves no task: the workflow leaves «Win back»');
  });

  // #229: the prospect whose trial ran out used to hang there, in silence, until the stale-leads sweep gave them up.
  // #312: the task is the platform team's, assigned to nobody.
  test('a trial that ends without a purchase leaves the team a task, dated that day, assigned to nobody', async () => {
    const onTrial = person({ customerStatus: 'TRIAL', customerSince: null });
    const client = new FakeCoreApiClient({
      subscriptions: connection([
        subscription({ id: 'trial-1', isTrial: true, expiresAt: '2026-09-10T10:00:00.000Z', person: onTrial }),
        subscription({ id: 'trial-2', isTrial: true, expiresAt: '2026-09-10T10:00:00.000Z', person: person({ id: 'person-2' }) }),
      ]),
    });

    await sweepSubscriptions(client.asClient(), { now: NOW });

    assert.deepEqual(
      client.mutations.map((m) => m.name),
      ['updateSubscription', 'updateSubscription', 'createTask', 'createTaskTarget', 'createTaskTarget'],
      'first every status, then the task; the one who bought during the trial gets none',
    );
    assert.deepEqual(client.mutationsNamed('createTask')[0].args.data, {
      title: 'Terminó la prueba: Ana Pérez',
      status: 'TODO',
      bodyV2: { markdown: 'La prueba gratuita de MV PLAY IPTV terminó y no ha comprado. Pregúntale cómo le fue y ofrécele un paquete.' },
      dueAt: NOW,
    });
    assert.deepEqual(client.mutationsNamed('createTaskTarget').map((m) => m.args.data), [
      { taskId: 'createTask-id', targetPersonId: 'person-1' },
      { taskId: 'createTask-id', targetSubscriptionId: 'trial-1' },
    ]);
  });
});
