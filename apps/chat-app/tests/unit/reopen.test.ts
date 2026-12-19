import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import { type IntentStore, expectAssignees, isExpectedAssignee } from 'src/logic-functions/handlers/chatwoot/assignment-intent';
import { notifyOnce } from 'src/logic-functions/handlers/chatwoot/notify';
import { toggleStatus } from 'src/logic-functions/handlers/chatwoot/operations';

import { FakeCoreApiClient } from './fake-core-api-client.ts';
import { contexto, fakeChatwoot } from './fake-chatwoot.ts';

// #222: «Reabrir» se llevaba la conversación de un compañero sin avisar, también
// en lote. Chatwoot 4.18 se la da a quien reabre si tiene rol de agente
// (`handle_human_open`); la app se la devuelve a quien la tenía, o a nadie. Todo
// con el Chatwoot falso: estas operaciones escriben en Chatwoot.

afterEach(() => mock.restoreAll());

/** Una nota en memoria, en lugar del `kv` del SDK. */
const memoria = () => {
  const data = new Map<string, unknown>();
  const store: IntentStore = {
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => {
      data.set(key, value);
    },
    delete: async (key) => data.delete(key),
  };

  return { data, store };
};

/**
 * La conversación 9, con su asignado. Quien llama es el usuario 3 de Chatwoot, y
 * al reabrir se la queda si `seLaQueda` (un agente; un administrador, no).
 */
const chatwoot = (inicial: number | null, { seLaQueda = true } = {}) => {
  let asignado = inicial;
  const calls = fakeChatwoot((call) => {
    if (call.method === 'GET' && call.path === '/conversations/9') {
      return { body: { id: 9, meta: { assignee: asignado === null ? null : { id: asignado } } } };
    }
    if (call.method === 'GET' && call.path === '/api/v1/profile') return { body: { id: 3 } };
    if (call.method === 'POST' && call.path === '/conversations/9/toggle_status') {
      if (seLaQueda) asignado = 3;

      return { body: { payload: { success: true, current_status: 'open', conversation_id: 9 } } };
    }
    if (call.method === 'POST' && call.path === '/conversations/9/assignments') {
      asignado = (call.body as { assignee_id: number | null }).assignee_id;

      return { body: {} };
    }

    return undefined;
  });

  return { calls, asignado: () => asignado };
};

const asignaciones = (calls: { method: string; path: string; body: unknown }[]) =>
  calls.filter((call) => call.path === '/conversations/9/assignments').map((call) => call.body);

describe('reabrir no cambia de dueño (#222)', () => {
  test('la de un compañero vuelve a ser suya, y ninguno de los dos cambios avisa', async () => {
    const { store } = memoria();
    const { calls, asignado } = chatwoot(7);

    const result = await toggleStatus(contexto(), { conversationId: 9, status: 'open' }, { intents: store });

    assert.equal(result.ok, true);
    assert.equal(asignado(), 7, 'sigue siendo del compañero');
    assert.deepEqual(asignaciones(calls), [{ assignee_id: 7 }]);
    assert.equal(await isExpectedAssignee(9, 3, { store }), true, 'la vuelta por quien reabre no le avisa a él');
    assert.equal(await isExpectedAssignee(9, 7, { store }), true, 'ni al compañero, que ya la tenía');
    assert.equal(await isExpectedAssignee(9, 5, { store }), false, 'otra asignación sí se avisa');
  });

  test('la de nadie sigue sin asignar', async () => {
    const { calls, asignado } = chatwoot(null);

    await toggleStatus(contexto(), { conversationId: 9, status: 'open' }, { intents: memoria().store });

    assert.equal(asignado(), null);
    assert.deepEqual(asignaciones(calls), [{ assignee_id: null }]);
  });

  test('la propia, o si Chatwoot no la reasigna (un administrador): ni una asignación de más', async () => {
    const propia = chatwoot(3);

    await toggleStatus(contexto(), { conversationId: 9, status: 'open' }, { intents: memoria().store });
    assert.deepEqual(asignaciones(propia.calls), []);
    mock.restoreAll();

    const administrador = chatwoot(7, { seLaQueda: false });

    await toggleStatus(contexto(), { conversationId: 9, status: 'open' }, { intents: memoria().store });
    assert.deepEqual(asignaciones(administrador.calls), []);
  });

  test('si no se puede leer el asignado, se reabre igual y no se toca nada más', async () => {
    const calls = fakeChatwoot((call) =>
      call.method === 'POST' && call.path === '/conversations/9/toggle_status' ? { body: { payload: { success: true } } } : undefined,
    );

    const result = await toggleStatus(contexto(), { conversationId: 9, status: 'open' }, { intents: memoria().store });

    assert.equal(result.ok, true);
    assert.deepEqual(
      calls.map((call) => `${call.method} ${call.path}`),
      ['GET /conversations/9', 'POST /conversations/9/toggle_status'],
    );
  });

  test('los demás estados van directos, sin leer ni devolver nada', async () => {
    const { calls } = chatwoot(7);

    await toggleStatus(contexto(), { conversationId: 9, status: 'pending' }, { intents: memoria().store });

    assert.deepEqual(
      calls.map((call) => `${call.method} ${call.path}`),
      ['POST /conversations/9/toggle_status'],
    );
  });
});

describe('la nota de asignaciones previstas', () => {
  test('pasado un minuto ya no silencia nada, y se quita', async () => {
    const { data, store } = memoria();

    await expectAssignees(9, [3], { store, now: 0 });

    assert.equal(await isExpectedAssignee(9, 3, { store, now: 59_000 }), true);
    assert.equal(await isExpectedAssignee(9, 3, { store, now: 61_000 }), false);
    assert.equal(data.size, 0);
  });

  test('sin nota, o si no se puede leer, el webhook avisa como siempre', async () => {
    const roto: IntentStore = {
      get: async () => {
        throw new Error('kv caído');
      },
      set: async () => {},
      delete: async () => false,
    };

    assert.equal(await isExpectedAssignee(9, 3, { store: memoria().store }), false);
    assert.equal(await isExpectedAssignee(9, 3, { store: roto }), false);
  });
});

// S-12: el «asignada» sin leer de quien la tuvo antes tapaba el de quien la
// recibía. Un aviso es único por conversación, tipo **y destinatario**.
describe('notifyOnce, por destinatario', () => {
  test('busca el aviso sin leer de ese miembro, o el que no es de nadie', async () => {
    const client = new FakeCoreApiClient();
    const filtro = () => (client.queries.at(-1)?.args.filter as { and: unknown[] }).and.at(-1);

    await notifyOnce(client as never, { kind: 'ASSIGNED', conversationId: 'conv-1', workspaceMemberId: 'member-2', title: 't' });
    assert.deepEqual(filtro(), { workspaceMemberId: { eq: 'member-2' } });

    await notifyOnce(client as never, { kind: 'SLA_BREACHED', conversationId: 'conv-1', title: 't' });
    assert.deepEqual(filtro(), { workspaceMemberId: { is: 'NULL' } });
  });
});
