import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { closeMootStageTasks, createTaskOnce, isMoot, pickAssignee } from 'src/logic-functions/handlers/tasks';

import { FakeCoreApiClient, connection } from './fake-core-api-client';

const openFollowUp = { id: 'tt-1', task: { id: 'task-1', title: 'Follow up: Ana', status: 'TODO' } };

describe('createTaskOnce', () => {
  test('creates the task and one target per record, with the morph column names', async () => {
    const client = new FakeCoreApiClient();

    const result = await createTaskOnce(client.asClient(), {
      title: 'Win back: Ana',
      body: 'Call her.',
      dueAt: '2026-09-11T12:00:00.000Z',
      assigneeId: 'member-1',
      targets: { personId: 'person-1', opportunityId: 'opp-1', subscriptionId: 'sub-1' },
    });

    assert.deepEqual(result, { ok: true, created: true, taskId: 'createTask-id' });
    assert.deepEqual(client.mutationsNamed('createTask')[0].args.data, {
      title: 'Win back: Ana',
      status: 'TODO',
      bodyV2: { markdown: 'Call her.' },
      dueAt: '2026-09-11T12:00:00.000Z',
      assigneeId: 'member-1',
    });
    assert.deepEqual(client.mutationsNamed('createTaskTarget').map((m) => m.args.data), [
      { taskId: 'createTask-id', targetPersonId: 'person-1' },
      { taskId: 'createTask-id', targetOpportunityId: 'opp-1' },
      { taskId: 'createTask-id', targetSubscriptionId: 'sub-1' },
    ]);
    // the lookup went through the most specific target
    assert.deepEqual(client.queries[0], { name: 'taskTargets', args: { filter: { targetOpportunityId: { eq: 'opp-1' } }, first: 100 } });
  });

  test('from a conversation, linked to it too, by Chat\'s morph column (2026-09-26)', async () => {
    const client = new FakeCoreApiClient();

    await createTaskOnce(client.asClient(), { title: 'Seguimiento: Ana', targets: { personId: 'person-1', conversationId: 'conv-1' } });

    assert.deepEqual(client.mutationsNamed('createTaskTarget').map((m) => m.args.data), [
      { taskId: 'createTask-id', targetPersonId: 'person-1' },
      { taskId: 'createTask-id', targetChatConversationId: 'conv-1' },
    ]);
  });

  test('an open task with the same title on the same target is reused; a done one is not', async () => {
    const open = new FakeCoreApiClient({ taskTargets: connection([openFollowUp]) });

    assert.deepEqual(await createTaskOnce(open.asClient(), { title: 'Follow up: Ana', targets: { opportunityId: 'opp-1' } }), { ok: true, created: false, taskId: 'task-1' });
    assert.equal(open.mutations.length, 0);

    const done = new FakeCoreApiClient({ taskTargets: connection([{ ...openFollowUp, task: { ...openFollowUp.task, status: 'DONE' } }]) });

    assert.equal((await createTaskOnce(done.asClient(), { title: 'Follow up: Ana', targets: { opportunityId: 'opp-1' } })).created, true);
  });

  test('a task with no target is found by title among the open ones', async () => {
    const client = new FakeCoreApiClient({ tasks: connection([{ id: 'task-5', title: 'Pay commissions: Ventas', status: 'IN_PROGRESS' }]) });

    const result = await createTaskOnce(client.asClient(), { title: 'Pay commissions: Ventas', targets: {} });

    assert.deepEqual(result, { ok: true, created: false, taskId: 'task-5' });
    assert.equal(client.queries[0].name, 'tasks');

    const other = await createTaskOnce(client.asClient(), { title: 'Pay commissions: Soporte', targets: {} });

    assert.equal(other.created, true);
    assert.equal(client.mutationsNamed('createTaskTarget').length, 0, 'nothing to link');
  });
});

describe('pickAssignee', () => {
  const base = { explicit: null, callerMemberId: 'agent-1' };

  test("the agent's own follow-up goes to whoever pressed the button", () => {
    assert.equal(pickAssignee({ ...base, assignTo: 'caller' }), 'agent-1');
  });

  // #312: nobody owns a customer; the workflows' tasks are the platform team's.
  test("the workflows' tasks go to nobody: the team of the customer's platform takes them", () => {
    assert.equal(pickAssignee({ ...base, assignTo: 'team' }), null);
  });

  test('a member named in the input wins, and a caller-less run (cron) leaves it to the team', () => {
    assert.equal(pickAssignee({ ...base, assignTo: 'caller', explicit: 'someone' }), 'someone');
    assert.equal(pickAssignee({ ...base, assignTo: 'team', explicit: 'someone' }), 'someone');
    assert.equal(pickAssignee({ ...base, assignTo: 'caller', callerMemberId: null }), null);
  });
});

// #229: a change of stage closes the app's tasks about the stage the customer left.
describe('the tasks about a stage', () => {
  test('each one stands only in its stage; a follow-up, in none once the lead moves', () => {
    assert.equal(isMoot('Follow up: Ana', 'QUOTED'), true);
    assert.equal(isMoot('Win back: Ana', 'RENEWAL'), false);
    assert.equal(isMoot('Win back: Ana', 'ACTIVE'), true);
    assert.equal(isMoot('Win back: Ana', 'INACTIVE'), true, '«Now inactive» takes over');
    assert.equal(isMoot('Now inactive: Ana', 'INACTIVE'), false);
    assert.equal(isMoot('Trial ended: Ana', 'TRIAL'), false);
    assert.equal(isMoot('Trial ended: Ana', 'LOST'), true);
    assert.equal(isMoot('Lost, no response: Ana', 'LOST'), false);
    assert.equal(isMoot('Lost, no response: Ana', 'LEAD'), true);
    assert.equal(isMoot('Call Ana back about the 12-month package', 'ACTIVE'), false, 'not one of the app’s');
  });

  test('closes only what the app left and nobody started, and looks on the person', async () => {
    const task = (id: string, title: string, patch = {}) => ({
      id: `tt-${id}`,
      task: { id, title, status: 'TODO', createdBy: { source: 'APPLICATION' }, ...patch },
    });
    const client = new FakeCoreApiClient({
      taskTargets: connection([
        task('auto', 'Follow up: Ana'),
        task('agent', 'Follow up: Ana', { createdBy: { source: 'MANUAL' } }),
        task('started', 'Win back: Ana', { status: 'IN_PROGRESS' }),
        task('done', 'Follow up: Ana', { status: 'DONE' }),
        task('stands', 'Now inactive: Ana'),
      ]),
    });

    const closed = await closeMootStageTasks(client.asClient(), { personId: 'person-1', stage: 'INACTIVE' });

    assert.equal(closed, 1);
    assert.deepEqual(client.mutationsNamed('updateTask').map((m) => m.args), [{ id: 'auto', data: { status: 'DONE' } }]);
    assert.deepEqual(client.queries[0].args.filter, { targetPersonId: { eq: 'person-1' } });
  });
});
