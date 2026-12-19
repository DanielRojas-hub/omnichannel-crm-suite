import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { remindCommissions } from 'src/logic-functions/handlers/remind-commissions';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { NOW } from './fixtures';

const pending = (id: string, micros: string) => ({
  id,
  teamId: 'team-1',
  amount: { amountMicros: micros, currencyCode: 'USD' },
  team: { id: 'team-1', name: 'Ventas' },
});

describe('remindCommissions', () => {
  test('one task per team with pending commissions, assigned to the owner found by OWNER_EMAIL', async () => {
    const client = new FakeCoreApiClient({
      commissions: connection([pending('c1', '5000000'), pending('c2', '2500000')]),
      workspaceMembers: connection([{ id: 'owner-1', userEmail: 'dueno@example.com', name: { firstName: 'Dueño', lastName: null } }]),
    });

    const result = await remindCommissions(client.asClient(), { ownerEmail: 'Dueno@Example.com ', now: NOW });

    assert.deepEqual(result, { ok: true, teams: 1, created: 1 });

    const data = client.mutationsNamed('createTask')[0].args.data as Record<string, unknown>;

    assert.equal(data.title, 'Pagar comisiones: Ventas');
    assert.match((data.bodyV2 as { markdown: string }).markdown, /^2 comisiones pendientes\./);
    assert.equal(data.assigneeId, 'owner-1');
    assert.equal(data.dueAt, NOW, 'dated the day it is left, so it shows in the owner\'s Home (#229)');
    assert.doesNotMatch((data.bodyV2 as { markdown: string }).markdown, /\$|USD|7\.5/, 'no amounts: every Agent reads the tasks');
    assert.deepEqual(client.queries.find((query) => query.name === 'workspaceMembers')?.args.filter, { userEmail: { eq: 'dueno@example.com' } });
  });

  test('without OWNER_EMAIL the task stays unassigned, as it always was', async () => {
    const client = new FakeCoreApiClient({ commissions: connection([pending('c1', '5000000')]) });

    await remindCommissions(client.asClient(), { ownerEmail: '' });

    assert.equal('assigneeId' in (client.mutationsNamed('createTask')[0].args.data as Record<string, unknown>), false);
    assert.equal(client.queries.some((query) => query.name === 'workspaceMembers'), false);
  });

  test('nothing pending, nobody looked up and nothing created', async () => {
    const client = new FakeCoreApiClient();

    assert.deepEqual(await remindCommissions(client.asClient(), { ownerEmail: 'dueno@example.com' }), { ok: true, teams: 0, created: 0 });
    assert.equal(client.mutations.length, 0);
    assert.equal(client.queries.some((query) => query.name === 'workspaceMembers'), false);
  });
});
