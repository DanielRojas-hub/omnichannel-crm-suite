import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import { loadWorkspaceMembers, withMembers } from 'src/logic-functions/handlers/chatwoot/assignee';
import { listAgents } from 'src/logic-functions/handlers/chatwoot/operations';

import { contexto, fakeChatwoot } from './fake-chatwoot.ts';

// #238: «Asignar agente» ofrecía al usuario de la integración —el que firma cuando
// un miembro no tiene token propio— como un agente más.

afterEach(() => mock.restoreAll());

const agentes = () =>
  fakeChatwoot((call) =>
    call.method === 'GET' && call.path === '/agents'
      ? { body: [{ id: 1, name: 'Integración' }, { id: 2, name: 'Ana' }, { id: 3, name: 'Luis' }] }
      : undefined,
  );

describe('listAgents', () => {
  test('sin el usuario de la integración', async () => {
    agentes();

    const result = await listAgents(contexto(), { integrationUser: async () => 1 });

    assert.deepEqual((result.data as { id: number }[]).map((agent) => agent.id), [2, 3]);
  });

  test('si no se sabe cuál es, la lista entera: mejor uno de más que ninguno', async () => {
    agentes();

    const sinDato = await listAgents(contexto(), { integrationUser: async () => null });
    const roto = await listAgents(contexto(), {
      integrationUser: async () => {
        throw new Error('kv caído');
      },
    });

    assert.equal((sinDato.data as unknown[]).length, 3);
    assert.equal((roto.data as unknown[]).length, 3);
  });
});

// #276: «Asignar agente» nombra a cada agente como su miembro de Twenty. El
// criterio es el del espejo del asignado: primero `twenty_member_id` válido,
// después un correo que casa con un solo miembro; si no, sin miembro.
describe('withMembers', () => {
  const ANA = 'a1b2c3d4-0000-4000-8000-000000000001';
  const LUIS = 'a1b2c3d4-0000-4000-8000-000000000002';
  const LUISA = 'a1b2c3d4-0000-4000-8000-000000000003';
  const miembros = [
    { id: ANA, userEmail: 'ana@ejemplo.test', name: { firstName: 'Ana', lastName: 'Pérez' } },
    { id: LUIS, userEmail: 'compartido@ejemplo.test', name: { firstName: 'Luis', lastName: '' } },
    { id: LUISA, userEmail: 'compartido@ejemplo.test', name: { firstName: 'Luisa', lastName: null } },
  ];

  test('por el id que dejó el aprovisionamiento', () => {
    const [agente] = withMembers([{ id: 7, name: 'ana.p', custom_attributes: { twenty_member_id: ANA } }], miembros);

    assert.equal(agente.memberId, ANA);
    assert.equal(agente.memberName, 'Ana Pérez');
  });

  test('sin id, por un correo que casa con uno solo, sin distinguir mayúsculas', () => {
    const [agente] = withMembers([{ id: 7, name: 'Ana', email: ' ANA@ejemplo.test ' }], miembros);

    assert.equal(agente.memberId, ANA);
  });

  test('un correo de dos miembros no se adivina', () => {
    const [agente] = withMembers([{ id: 7, name: 'L', email: 'compartido@ejemplo.test' }], miembros);

    assert.equal(agente.memberId, null);
    assert.equal(agente.memberName, null);
  });

  test('un id que no es un UUID se ignora y cae al correo', () => {
    const [agente] = withMembers(
      [{ id: 7, name: 'Demo', email: 'ana@ejemplo.test', custom_attributes: { twenty_member_id: 'demo' } }],
      miembros,
    );

    assert.equal(agente.memberId, ANA);
  });

  test('un id de un miembro que ya no está tampoco vale', () => {
    const [agente] = withMembers(
      [{ id: 7, name: 'Ex', custom_attributes: { twenty_member_id: 'a1b2c3d4-0000-4000-8000-00000000dead' } }],
      miembros,
    );

    assert.equal(agente.memberId, null);
  });

  test('el nombre se arma con lo que haya', () => {
    const [agente] = withMembers([{ id: 7, name: 'L', custom_attributes: { twenty_member_id: LUISA } }], miembros);

    assert.equal(agente.memberName, 'Luisa');
  });

  test('conserva lo que venía de Chatwoot', () => {
    const [agente] = withMembers([{ id: 7, name: 'Ana', email: 'ana@ejemplo.test', availability_status: 'online' }], miembros);

    assert.equal(agente.id, 7);
    assert.equal(agente.name, 'Ana');
    assert.equal((agente as { availability_status?: string }).availability_status, 'online');
  });
});

describe('loadWorkspaceMembers', () => {
  test('si Twenty no responde, null: la lista sale sin nombres en vez de fallar', async () => {
    const roto = {
      query: async () => {
        throw new Error('caído');
      },
    } as unknown as Parameters<typeof loadWorkspaceMembers>[0];

    assert.equal(await loadWorkspaceMembers(roto), null);
  });

  test('los nodos, tal cual', async () => {
    const cliente = {
      query: async () => ({
        workspaceMembers: { edges: [{ node: { id: 'm1', userEmail: 'a@ejemplo.test', name: { firstName: 'A', lastName: 'B' } } }] },
      }),
    } as unknown as Parameters<typeof loadWorkspaceMembers>[0];

    assert.deepEqual(await loadWorkspaceMembers(cliente), [
      { id: 'm1', userEmail: 'a@ejemplo.test', name: { firstName: 'A', lastName: 'B' } },
    ]);
  });
});
