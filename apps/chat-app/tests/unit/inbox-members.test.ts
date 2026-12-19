import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import { addEveryAgentToInbox } from 'src/logic-functions/handlers/chatwoot/identity';
import { ensureInboxMembers } from 'src/logic-functions/handlers/chatwoot/reconcile';

import { contexto, fakeChatwoot } from './fake-chatwoot.ts';

// #76: una bandeja nace sin colaboradores. En Chatwoot un agente solo ve y
// escribe en una conversación si es miembro de su bandeja, así que responder
// desde una bandeja conectada después de su primer acceso le da 401 — y el
// mensaje ni siquiera llega a crearse.
//
// Dos puertas cubren el hueco: el alta desde los ajustes añade a los agentes al
// crear, y el barrido lo comprueba para las que se conectan desde el panel de
// Chatwoot, que nunca pasan por ahí.

const AGENTES = [
  { id: 7, name: 'Daniel', role: 'agent' },
  { id: 9, name: 'Sael', role: 'agent' },
];

/** Como lo devuelve Chatwoot: el usuario compartido de la app es administrador. */
const CON_ADMIN = [{ id: 1, name: 'Twenty Chat', role: 'administrator' }, ...AGENTES];

afterEach(() => mock.restoreAll());

describe('addEveryAgentToInbox — al crear la bandeja', () => {
  test('mete a todos los agentes de la cuenta, en un solo POST', async () => {
    const calls = fakeChatwoot((call) => {
      if (call.path === '/agents') return { body: AGENTES };
      if (call.path === '/inbox_members') return { body: { payload: AGENTES } };

      return undefined;
    });

    const added = await addEveryAgentToInbox('http://chatwoot.test', 'token', 1, 3);

    assert.equal(added, 2);
    assert.deepEqual(
      calls.map((call) => `${call.method} ${call.path}`),
      ['GET /agents', 'POST /inbox_members'],
    );
    assert.deepEqual(calls[1].body, { inbox_id: 3, user_ids: [7, 9] });
  });

  test('si no se puede leer la lista de agentes, no se inventa nada', async () => {
    const calls = fakeChatwoot((call) => (call.path === '/agents' ? { status: 500 } : undefined));

    assert.equal(await addEveryAgentToInbox('http://chatwoot.test', 'token', 1, 3), 0);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
  });

  test('el administrador compartido no entra: ya ve todo, y no tiene que salir como asignable', async () => {
    const calls = fakeChatwoot((call) => {
      if (call.path === '/agents') return { body: CON_ADMIN };
      if (call.path === '/inbox_members') return { body: { payload: AGENTES } };

      return undefined;
    });

    assert.equal(await addEveryAgentToInbox('http://chatwoot.test', 'token', 1, 3), 2);
    assert.deepEqual(calls[1].body, { inbox_id: 3, user_ids: [7, 9] });
  });

  test('una cuenta sin agentes no hace ninguna llamada de más', async () => {
    const calls = fakeChatwoot((call) => (call.path === '/agents' ? { body: [] } : undefined));

    assert.equal(await addEveryAgentToInbox('http://chatwoot.test', 'token', 1, 3), 0);
    assert.equal(calls.length, 1);
  });
});

describe('ensureInboxMembers — la red de seguridad del barrido', () => {
  test('añade solo a quien falta, y deja en paz la bandeja completa', async () => {
    const calls = fakeChatwoot((call) => {
      if (call.path === '/agents') return { body: { payload: AGENTES } };
      // La 2 está completa; a la 3 le falta Sael.
      if (call.path === '/inbox_members/2') return { body: { payload: AGENTES } };
      if (call.path === '/inbox_members/3') return { body: { payload: [AGENTES[0]] } };
      if (call.path === '/inbox_members') return { body: { payload: AGENTES } };

      return undefined;
    });

    const added = await ensureInboxMembers(contexto(), [{ id: 2 }, { id: 3 }]);

    assert.equal(added, 1);

    const posts = calls.filter((call) => call.method === 'POST');

    assert.equal(posts.length, 1, 'una sola bandeja necesitaba arreglo');
    assert.deepEqual(posts[0].body, { inbox_id: 3, user_ids: [9] });
  });

  test('una bandeja que no se puede consultar se salta, no se rellena a ciegas', async () => {
    const calls = fakeChatwoot((call) => {
      if (call.path === '/agents') return { body: AGENTES };
      if (call.path === '/inbox_members/4') return { status: 403 };

      return undefined;
    });

    assert.equal(await ensureInboxMembers(contexto(), [{ id: 4 }]), 0);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
  });

  test('el barrido tampoco mete al administrador', async () => {
    const calls = fakeChatwoot((call) => {
      if (call.path === '/agents') return { body: { payload: CON_ADMIN } };
      if (call.path === '/inbox_members/2') return { body: { payload: [] } };
      if (call.path === '/inbox_members') return { body: { payload: AGENTES } };

      return undefined;
    });

    assert.equal(await ensureInboxMembers(contexto(), [{ id: 2 }]), 2);
    assert.deepEqual(
      calls.find((call) => call.method === 'POST')?.body,
      { inbox_id: 2, user_ids: [7, 9] },
    );
  });

  test('sin agentes en la cuenta no se consulta ninguna bandeja', async () => {
    const calls = fakeChatwoot((call) => (call.path === '/agents' ? { body: [] } : undefined));

    assert.equal(await ensureInboxMembers(contexto(), [{ id: 2 }, { id: 3 }]), 0);
    assert.deepEqual(calls.map((call) => call.path), ['/agents']);
  });
});
