import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { CoreApiClient } from 'twenty-client-sdk/core';

import type { Gql } from 'src/logic-functions/handlers/home';
import { inventoryOf, listMembers, memberOfRecord, offboardMember } from 'src/logic-functions/handlers/offboard';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { usd } from './fixtures';

// #228: cuando alguien se va, sus tareas y sus conversaciones se quedaban sin
// nadie, y nada lo decía. «Dar de baja» enseña lo que deja, lo pasa a otra
// persona o a nadie, y desactiva sus filas de empleado. Lo que se prueba: qué
// cuenta, qué cambia y con qué, y que sin Chat no se rompe nada. Los clientes
// no son suyos, son de la plataforma (#312): la baja no los toca.

const LEO = { id: 'member-leo', name: 'Leo QA', email: 'leo@example.com' };
const ANA = { id: 'member-ana', name: 'Ana QA', email: 'ana@example.com' };

type Filter = Record<string, unknown>;
const filterOf = (selection: Record<string, unknown>) => ((selection.__args as { filter?: Filter } | undefined)?.filter ?? {}) as Filter;
const has = (filter: Filter, text: string) => JSON.stringify(filter).includes(text);
const asClient = (fake: FakeCoreApiClient) => fake as unknown as CoreApiClient;

type GqlCall = { query: string; variables: Record<string, unknown> | undefined };

/** Chat, con las conversaciones abiertas de Leo: cuántas hay y la primera tanda. */
const chat = (ids: string[], total = ids.length) => {
  const calls: GqlCall[] = [];
  const gql: Gql = async (query, variables) => {
    calls.push({ query, variables });

    return query.startsWith('mutation')
      ? { updateChatConversations: ids.map((id) => ({ id })) }
      : { chatConversations: { totalCount: total, edges: ids.map((id) => ({ node: { id } })) } };
  };

  return { gql, calls };
};

const noChat: Gql = async () => {
  throw new Error('Cannot query field "chatConversations" on type "Query".');
};

/** Una tanda con filas y la siguiente vacía: lo que se pasa ya no casa con el filtro. */
const pages = (...batches: string[][]) => {
  let call = 0;

  return () => connection((batches[call++] ?? []).map((id) => ({ id })));
};

describe('lo que deja', () => {
  const client = () =>
    new FakeCoreApiClient({
      tasks: { totalCount: 5, edges: [] },
      employees: (selection: Record<string, unknown>) =>
        has(filterOf(selection), 'workspaceMemberId')
          ? connection([{ id: 'emp-leo', teamId: 'team-qa', team: { name: 'QA Team' } }])
          : connection([{ id: 'emp-1' }, { id: 'emp-2' }, { id: 'emp-3' }]),
      commissions: connection([
        { teamId: 'team-qa', team: { name: 'QA Team' }, amount: usd(10) },
        { teamId: 'team-qa', team: { name: 'QA Team' }, amount: usd(2.5) },
        { teamId: 'team-otro', team: { name: 'Otro' }, amount: usd(99) },
      ]),
    });

  test('tareas abiertas, conversaciones y equipos; clientes, ninguno: son de la plataforma', async () => {
    const fake = client();
    const inventory = await inventoryOf(asClient(fake), chat(['c1', 'c2', 'c3', 'c4']).gql, LEO, 'USD');

    assert.equal('customers' in inventory, false);
    assert.equal(fake.queries.some((entry) => entry.name === 'people'), false);
    assert.equal(inventory.openTasks, 5);
    assert.equal(inventory.openConversations, 4);
    assert.deepEqual(inventory.employees, [{ id: 'emp-leo', teamId: 'team-qa', teamName: 'QA Team' }]);

    const tasks = fake.queries.find((entry) => entry.name === 'tasks');

    assert.deepEqual((tasks?.args.filter as { and: unknown[] }).and[1], { status: { in: ['TODO', 'IN_PROGRESS'] } }, 'las hechas no cuentan');
  });

  test('las comisiones pendientes solo de sus equipos, y entre cuántos activos se repartirían hoy', async () => {
    const inventory = await inventoryOf(asClient(client()), chat([]).gql, LEO, 'USD');

    assert.deepEqual(inventory.pools, [
      { teamId: 'team-qa', name: 'QA Team', count: 2, totals: [usd(12.5)], activeEmployees: 3 },
    ]);
  });

  test('sin Chat, las conversaciones no están (null), no son cero', async () => {
    const inventory = await inventoryOf(asClient(client()), noChat, LEO, 'USD');

    assert.equal(inventory.openConversations, null);
  });
});

describe('pasarlo todo', () => {
  const client = () =>
    new FakeCoreApiClient({
      tasks: pages(['t1']),
      updateEmployees: [{ id: 'emp-leo' }],
    });

  test('a otra persona: tareas abiertas y conversaciones; sus filas de empleado, desactivadas; los clientes, intactos', async () => {
    const fake = client();
    const { gql, calls } = chat(['c1', 'c2']);

    const result = await offboardMember(asClient(fake), gql, { member: LEO, passTo: ANA });

    assert.deepEqual(result, { ok: true, passedTo: ANA, tasks: 1, conversations: 2, conversationsLeft: 0, employees: 1 });

    assert.deepEqual(fake.mutationsNamed('updatePeople'), [], 'nobody owns a customer (#312)');
    assert.deepEqual(fake.mutationsNamed('updateTasks')[0].args, { filter: { id: { in: ['t1'] } }, data: { assigneeId: 'member-ana' } });
    assert.deepEqual(fake.mutationsNamed('updateEmployees')[0].args, {
      filter: { and: [{ workspaceMemberId: { eq: 'member-leo' } }, { isActive: { eq: true } }] },
      data: { isActive: false },
    });

    const pass = calls.find((call) => call.query.startsWith('mutation'));

    assert.deepEqual(pass?.variables, { ids: ['c1', 'c2'], to: 'member-ana' });
    assert.match(calls[0].query, /status: \{ in: \[OPEN, PENDING, SNOOZED\] \}/, 'las resueltas se quedan como están');
  });

  test('a nadie: tareas y conversaciones sin asignar, que es lo que sale al equipo en su Inicio', async () => {
    const fake = client();
    const { gql, calls } = chat(['c1']);

    const result = await offboardMember(asClient(fake), gql, { member: LEO, passTo: null });

    assert.equal(result.passedTo, null);
    assert.deepEqual(fake.mutationsNamed('updateTasks')[0].args.data, { assigneeId: null });
    assert.equal(calls.find((call) => call.query.startsWith('mutation'))?.variables?.to, null);
  });

  test('las tareas van de 200 en 200, hasta que no queda ninguna', async () => {
    const primera = Array.from({ length: 200 }, (_, index) => `t${index}`);
    const fake = new FakeCoreApiClient({ tasks: pages(primera, ['t200']), updateEmployees: [] });

    const result = await offboardMember(asClient(fake), chat([]).gql, { member: LEO, passTo: ANA });

    assert.equal(result.tasks, 201);
    assert.equal(fake.mutationsNamed('updateTasks').length, 2);
  });

  test('las conversaciones, en una sola tanda: lo que pasa de ella lo desasigna Chatwoot al quitarle', async () => {
    const ids = Array.from({ length: 200 }, (_, index) => `c${index}`);
    const { gql, calls } = chat(ids, 230);

    const result = await offboardMember(asClient(client()), gql, { member: LEO, passTo: ANA });

    assert.equal(result.conversations, 200);
    assert.equal(result.conversationsLeft, 30);
    assert.equal(calls.filter((call) => call.query.startsWith('mutation')).length, 1);
  });

  test('sin conversaciones no se escribe nada en Chat, y sin Chat tampoco', async () => {
    const { gql, calls } = chat([]);

    assert.equal((await offboardMember(asClient(client()), gql, { member: LEO, passTo: ANA })).conversations, 0);
    assert.equal(calls.filter((call) => call.query.startsWith('mutation')).length, 0);

    assert.equal((await offboardMember(asClient(client()), noChat, { member: LEO, passTo: ANA })).conversations, null);
  });
});

describe('los miembros', () => {
  test('por nombre, con el email si no hay nombre', async () => {
    const fake = new FakeCoreApiClient({
      workspaceMembers: connection([
        { id: 'm-2', name: { firstName: 'Zoe', lastName: 'QA' }, userEmail: 'zoe@example.com' },
        { id: 'm-1', name: { firstName: '', lastName: '' }, userEmail: 'sin-nombre@example.com' },
      ]),
    });

    assert.deepEqual(await listMembers(asClient(fake)), [
      { id: 'm-1', name: 'sin-nombre@example.com', email: 'sin-nombre@example.com' },
      { id: 'm-2', name: 'Zoe QA', email: 'zoe@example.com' },
    ]);
  });

  test('abierto sobre una fila de empleado, empieza por su miembro; sobre otra cosa, por nadie', async () => {
    const onEmployee = new FakeCoreApiClient({ employees: connection([{ workspaceMemberId: 'member-leo' }]) });
    const onMember = new FakeCoreApiClient({ workspaceMembers: connection([{ id: 'member-leo' }]) });

    assert.equal(await memberOfRecord(asClient(onEmployee), 'emp-leo'), 'member-leo');
    assert.equal(await memberOfRecord(asClient(onMember), 'member-leo'), 'member-leo');
    assert.equal(await memberOfRecord(asClient(new FakeCoreApiClient()), 'otra-cosa'), null);
  });
});
