import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { cadenceOf, isLate, loadAutomationHealth } from 'src/logic-functions/handlers/automation-health';
import { buildCatalog } from 'src/logic-functions/handlers/automations/catalog';

import { FakeCoreApiClient, connection } from './fake-core-api-client';

// #242: the owner's Home says how the app's workflows are doing — they can no longer open them (#279).

const NOW = '2026-09-26T12:00:00.000Z';
const hoursAgo = (hours: number) => new Date(Date.parse(NOW) - hours * 3_600_000).toISOString();
const spec = (key: string) =>
  buildCatalog({ chat: { inboxId: 'inbox-1', paymentTemplate: null, reminderTemplate: null } }).find((entry) => entry.key === key);

describe('how often each workflow runs', () => {
  test('every five minutes, every day, every month, or on an event', () => {
    assert.equal(cadenceOf(spec('trial-ending')), 5);
    assert.equal(cadenceOf(spec('stale-leads')), 1440);
    assert.equal(cadenceOf(spec('pay-commissions-reminder')), 31 * 1440);
    assert.equal(cadenceOf(spec('payment-received')), null);
    assert.equal(cadenceOf(undefined), null);
  });
});

describe('a late schedule', () => {
  const base = { status: 'active' as const, cadenceMinutes: 1440, createdAt: hoursAgo(24 * 10), now: NOW };

  test('a daily one that missed more than a day and a half', () => {
    assert.equal(isLate({ ...base, lastRunAt: hoursAgo(30) }), false);
    assert.equal(isLate({ ...base, lastRunAt: hoursAgo(40) }), true);
  });

  test('one that never ran counts from the day it was built', () => {
    assert.equal(isLate({ ...base, lastRunAt: null }), true);
    assert.equal(isLate({ ...base, lastRunAt: null, createdAt: hoursAgo(2) }), false);
  });

  test('one that is off, or waits for an event, is never late', () => {
    assert.equal(isLate({ ...base, status: 'draft', lastRunAt: null }), false);
    assert.equal(isLate({ ...base, cadenceMinutes: null, lastRunAt: null }), false);
  });
});

describe('loadAutomationHealth', () => {
  test('each workflow of the app, with its last run, its last failure and whether it is late', async () => {
    const workflows = [
      { id: 'wf-stale', name: 'Subscriptions · Stale leads', statuses: ['ACTIVE'], createdAt: hoursAgo(24 * 10) },
      { id: 'wf-paid', name: 'Subscriptions · Payment received', statuses: ['ACTIVE'], createdAt: hoursAgo(24 * 10) },
      { id: 'wf-soon', name: 'Subscriptions · Subscription expiring soon', statuses: ['DRAFT'], createdAt: hoursAgo(24 * 10) },
      { id: 'wf-old', name: 'Subscriptions · Pay team commissions', statuses: ['ACTIVE'], createdAt: hoursAgo(24 * 10) },
    ];
    const lastRun: Record<string, string> = { 'wf-stale': hoursAgo(50), 'wf-paid': hoursAgo(1) };
    const client = new FakeCoreApiClient({
      workflows: connection(workflows),
      workflowRuns: (selection: Record<string, unknown>) => {
        const filter = (selection.__args as { filter: Record<string, unknown> }).filter;

        if ('and' in filter) return connection([{ workflowId: 'wf-paid', createdAt: hoursAgo(3) }]);

        const id = (filter.workflowId as { eq: string }).eq;

        return connection(lastRun[id] ? [{ workflowId: id, createdAt: lastRun[id] }] : []);
      },
    });

    const health = await loadAutomationHealth(client.asClient(), NOW);

    assert.deepEqual(health, [
      { key: null, name: 'Pay team commissions', status: 'active', lastRunAt: null, lastFailedAt: null, late: false },
      { key: 'payment-received', name: 'Payment received', status: 'active', lastRunAt: hoursAgo(1), lastFailedAt: hoursAgo(3), late: false },
      { key: 'stale-leads', name: 'Stale leads', status: 'active', lastRunAt: hoursAgo(50), lastFailedAt: null, late: true },
      { key: 'expiring-soon', name: 'Subscription expiring soon', status: 'draft', lastRunAt: null, lastFailedAt: null, late: false },
    ]);
    // Only the app's workflows, and the failures of the last week.
    assert.deepEqual(client.queries[0].args.filter, { name: { startsWith: 'Subscriptions · ' } });
    assert.ok(JSON.stringify(client.queries[1].args.filter).includes('"FAILED"'));
  });

  test('without workflows, nothing else is asked', async () => {
    const client = new FakeCoreApiClient();

    assert.deepEqual(await loadAutomationHealth(client.asClient(), NOW), []);
    assert.deepEqual(
      client.queries.map((query) => query.name),
      ['workflows', 'workflowRuns'],
    );
  });
});
