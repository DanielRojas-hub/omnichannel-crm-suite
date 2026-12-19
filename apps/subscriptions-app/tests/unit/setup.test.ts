import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { VIEW_CUSTOMERS, VIEW_CUSTOMER_FUNNEL } from 'src/constants/universal-identifiers';
import { platformViewId } from 'src/logic-functions/handlers/automations/platform-views';
import { createEmployeeForMember, memberName, syncEmployeeNames } from 'src/logic-functions/handlers/setup';
import { platformLabelTitle, setupStatus } from 'src/logic-functions/handlers/setup-status';

import { FakeCoreApiClient, connection } from './fake-core-api-client';

// #240: poner en marcha a un miembro o una plataforma dependía de pasos que solo veía el Admin.

const member = (id: string, firstName: string | null, lastName: string | null = null) => ({ id, userEmail: null, name: { firstName, lastName } });
const employee = (id: string, patch: Record<string, unknown> = {}) => ({
  id,
  name: 'x',
  workspaceMemberId: null as string | null,
  teamId: 'team-1' as string | null,
  isActive: true as boolean | null,
  ...patch,
});
const defaults = { rate: 10, methods: ['CARD', 'PAYPAL'] as const };

describe('what is still to set up', () => {
  test('members without an employee, employees without a team, and names that drifted', () => {
    const status = setupStatus({
      members: [member('m-ana', 'Ana', 'Pérez'), member('m-luis', 'Luis'), member('m-sin-nombre', null)],
      employees: [
        employee('e-ana', { name: 'Agente QA', workspaceMemberId: 'm-ana' }),
        employee('e-suelto', { name: 'Suelto', teamId: null }),
        employee('e-baja', { name: 'De baja', teamId: null, isActive: false }),
        employee('e-sin-nombre', { name: 'Tal cual', workspaceMemberId: 'm-sin-nombre' }),
      ],
      platforms: [],
      views: [],
      labelTitles: [],
      defaults,
    });

    assert.deepEqual(status.membersWithoutEmployee, [{ id: 'm-luis', name: 'Luis' }]);
    assert.deepEqual(status.employeesWithoutTeam, [{ id: 'e-suelto', name: 'Suelto' }], 'an inactive one is not counted');
    assert.deepEqual(status.namesOutOfSync, [{ id: 'e-ana', name: 'Agente QA', memberName: 'Ana Pérez' }], 'a member with no name is not a name to copy');
  });

  test('the commission a platform really applies, its views and its chat label', () => {
    const own = { id: 'p-mv', code: 'STREAMBOX', name: 'MV PLAY', commissionRate: 15, commissionMethods: ['ZELLE'] };
    const empty = { id: 'p-en', code: 'ENLINEA', name: 'ENLINEA', commissionRate: null, commissionMethods: [] };
    const status = setupStatus({
      members: [],
      employees: [],
      platforms: [own, empty],
      views: [
        { id: platformViewId(VIEW_CUSTOMERS, 'p-mv'), name: 'Clientes · STREAMBOX' },
        { id: platformViewId(VIEW_CUSTOMER_FUNNEL, 'p-mv'), name: 'Customer funnel · STREAMBOX' },
        { id: platformViewId(VIEW_CUSTOMERS, 'p-en'), name: 'Customers · ENLINEA' },
      ],
      labelTitles: ['cotizado', 'Trial', 'mv-play'],
      defaults,
    });

    assert.deepEqual(
      status.platforms.map(({ code, rate, rateIsDefault, methods, methodsAreDefault, viewsMissing, labelMissing }) => ({
        code,
        rate,
        rateIsDefault,
        methods,
        methodsAreDefault,
        viewsMissing,
        labelMissing,
      })),
      [
        { code: 'STREAMBOX', rate: 15, rateIsDefault: false, methods: ['ZELLE'], methodsAreDefault: false, viewsMissing: false, labelMissing: false },
        { code: 'ENLINEA', rate: 10, rateIsDefault: true, methods: ['CARD', 'PAYPAL'], methodsAreDefault: true, viewsMissing: true, labelMissing: true },
      ],
    );
    // «Trial» counts as «prueba»: the funnel reads both languages.
    assert.deepEqual(status.funnelLabelsMissing, ['perdido']);
    assert.equal(status.viewsInEnglish, 2, 'the two copies still named in English by the app');
    // #282: what the admin's button creates — titles Chatwoot accepts, and the note of what each does.
    assert.deepEqual(status.labelsToCreate, [
      { title: 'perdido', description: 'Etapa · Stage → Perdido · Lost (leads)' },
      { title: 'enlinea', description: 'Plataforma · Platform → ENLINEA' },
    ]);
  });

  test('a platform label title is its code as a key: what Chatwoot accepts, and names only that platform (#282)', () => {
    const mv = { id: 'p-mv', code: null, name: 'MV PLAY' };
    const other = { id: 'p-x', code: 'STREAMBOX', name: 'Otra' };
    const funnelWord = { id: 'p-f', code: 'PRUEBA', name: 'Prueba' };
    const short = { id: 'p-s', code: 'X', name: 'X' };

    assert.equal(platformLabelTitle(mv, [mv]), 'streambox', '«mv play» would be refused by Chatwoot');
    assert.equal(platformLabelTitle(mv, [mv, other]), null, 'the key would name two platforms');
    assert.equal(platformLabelTitle(funnelWord, [funnelWord]), null, 'a funnel word moves the stage instead');
    assert.equal(platformLabelTitle(short, [short]), null, 'Chatwoot needs two characters');
  });

  test('what could not be read says nothing', () => {
    const status = setupStatus({
      members: [],
      employees: [],
      platforms: [{ id: 'p-en', code: 'ENLINEA', name: 'ENLINEA' }],
      views: null,
      labelTitles: null,
      defaults,
    });

    assert.equal(status.platforms[0].viewsMissing, false);
    assert.equal(status.platforms[0].labelMissing, null);
    assert.equal(status.funnelLabelsMissing, null);
    assert.equal(status.labelsToCreate, null);
    assert.equal(status.viewsInEnglish, 0);
  });

  test('a member’s name is their full name, never their email', () => {
    assert.equal(memberName(member('m', ' Ana ', 'Pérez')), 'Ana Pérez');
    assert.equal(memberName({ id: 'm', userEmail: 'ana@example.com', name: { firstName: '', lastName: null } }), null);
    assert.equal(memberName(undefined), null);
  });
});

describe('the owner’s steps', () => {
  test('the employee of a member is created with the member’s name, active and without a team', async () => {
    const client = new FakeCoreApiClient({ workspaceMembers: connection([member('m-luis', 'Luis', 'Díaz')]) });

    assert.deepEqual(await createEmployeeForMember(client.asClient(), { memberId: 'm-luis' }), { ok: true, employeeId: 'createEmployee-id', created: true });
    assert.deepEqual(client.mutationsNamed('createEmployee')[0].args.data, { name: 'Luis Díaz', workspaceMemberId: 'm-luis', isActive: true });
  });

  test('a member who has one gets that one, and one who does not exist is said so', async () => {
    const has = new FakeCoreApiClient({
      workspaceMembers: connection([member('m-luis', 'Luis')]),
      employees: connection([employee('e-luis', { workspaceMemberId: 'm-luis' })]),
    });

    assert.deepEqual(await createEmployeeForMember(has.asClient(), { memberId: 'm-luis' }), { ok: true, employeeId: 'e-luis', created: false });
    assert.equal(has.mutations.length, 0);

    const none = new FakeCoreApiClient();

    assert.equal((await createEmployeeForMember(none.asClient(), { memberId: 'm-x' })).ok, false);
  });

  test('each employee takes their member’s name; a member without a name changes nothing', async () => {
    const client = new FakeCoreApiClient({
      employees: connection([
        employee('e-ana', { name: 'Agente QA', workspaceMemberId: 'm-ana' }),
        employee('e-luis', { name: 'Luis', workspaceMemberId: 'm-luis' }),
        employee('e-sin', { name: 'Tal cual', workspaceMemberId: 'm-sin' }),
      ]),
      workspaceMembers: connection([member('m-ana', 'Ana', 'Pérez'), member('m-luis', 'Luis'), member('m-sin', null)]),
    });

    assert.equal(await syncEmployeeNames(client.asClient()), 1);
    assert.deepEqual(client.mutationsNamed('updateEmployee').map((m) => m.args), [{ id: 'e-ana', data: { name: 'Ana Pérez' } }]);
    assert.deepEqual(client.queries[0].args.filter, { workspaceMemberId: { is: 'NOT_NULL' } });
  });

  test('on an event, only that employee; a deleted one is not found and nothing happens', async () => {
    const client = new FakeCoreApiClient();

    assert.equal(await syncEmployeeNames(client.asClient(), { employeeId: 'e-gone' }), 0);
    assert.deepEqual(client.queries[0].args.filter, { id: { eq: 'e-gone' } });
    assert.equal(client.queries.length, 1, 'no member is asked for');
  });
});
