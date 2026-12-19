import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  afterMarkRead,
  afterMarkUnread,
  readStateOf,
  writeReadState,
} from 'src/logic-functions/handlers/chatwoot/read-state';

import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// Marcar leída o no leída no dispara webhook (`update_columns`), así que la
// operación escribe el espejo ella misma (#13).

describe('afterMarkRead', () => {
  const ahora = new Date('2026-09-16T12:00:00.000Z');

  test('con algo sin leer: a cero y visto ahora', () => {
    assert.deepEqual(afterMarkRead({ unreadCount: 3 }, ahora), {
      unreadCount: 0,
      agentLastSeenAt: '2026-09-16T12:00:00.000Z',
    });
  });

  test('ya a cero: nada, para no llenar el timeline', () => {
    assert.equal(afterMarkRead({ unreadCount: 0 }, ahora), null);
  });

  test('sin contador conocido, se escribe', () => {
    assert.notEqual(afterMarkRead({ unreadCount: null }, ahora), null);
  });
});

describe('readStateOf — la respuesta de POST …/unread', () => {
  test('el contador y la última lectura, de segundos a ISO', () => {
    assert.deepEqual(readStateOf({ id: 4, unread_count: 1, agent_last_seen_at: 1789245339 }), {
      unreadCount: 1,
      agentLastSeenAt: '2026-09-12T20:35:39.000Z',
    });
  });

  test('sin entrantes Chatwoot la deja vacía, y `nil.to_i` llega como 0', () => {
    assert.deepEqual(readStateOf({ unread_count: 0, agent_last_seen_at: 0 }), {
      unreadCount: 0,
      agentLastSeenAt: null,
    });
  });

  test('sin contador en la respuesta, nada: no se inventa un cero', () => {
    assert.equal(readStateOf({ agent_last_seen_at: 1789245339 }), null);
    assert.equal(readStateOf(null), null);
    assert.equal(readStateOf('ok'), null);
  });
});

describe('afterMarkUnread', () => {
  const siguiente = { unreadCount: 1, agentLastSeenAt: '2026-09-12T20:35:39.000Z' };

  test('si cambia algo, lo de Chatwoot', () => {
    assert.deepEqual(
      afterMarkUnread({ unreadCount: 0, agentLastSeenAt: '2026-09-16T12:00:00.000Z' }, siguiente),
      siguiente,
    );
  });

  test('si ya estaba así, nada, aunque la fecha venga escrita de otra forma', () => {
    assert.equal(
      afterMarkUnread({ unreadCount: 1, agentLastSeenAt: '2026-09-12T20:35:39Z' }, siguiente),
      null,
    );
  });

  test('una fecha que pasa a vacía también es un cambio', () => {
    assert.deepEqual(
      afterMarkUnread(
        { unreadCount: 0, agentLastSeenAt: '2026-09-16T12:00:00.000Z' },
        { unreadCount: 0, agentLastSeenAt: null },
      ),
      { unreadCount: 0, agentLastSeenAt: null },
    );
    assert.equal(
      afterMarkUnread({ unreadCount: 0, agentLastSeenAt: null }, { unreadCount: 0, agentLastSeenAt: null }),
      null,
    );
  });
});

describe('writeReadState', () => {
  test('busca la fila por el id de Chatwoot y escribe lo que se decida', async () => {
    const client = new FakeCoreApiClient({
      chatConversations: connection([{ id: 'fila-4', unreadCount: 0, agentLastSeenAt: null }]),
    });
    const vistas: unknown[] = [];

    const resultado = await writeReadState(client.asClient(), 4, (fila) => {
      vistas.push(fila);

      return { unreadCount: 1, agentLastSeenAt: '2026-09-12T20:35:39.000Z' };
    });

    assert.equal(resultado, 'actualizado');
    assert.deepEqual(client.queries[0].args.filter, { chatwootConversationId: { eq: 4 } });
    assert.deepEqual(vistas, [{ id: 'fila-4', unreadCount: 0, agentLastSeenAt: null }]);
    assert.deepEqual(client.mutationsNamed('updateChatConversation').map((entry) => entry.args), [
      { id: 'fila-4', data: { unreadCount: 1, agentLastSeenAt: '2026-09-12T20:35:39.000Z' } },
    ]);
  });

  test('si no hay nada que cambiar, no escribe', async () => {
    const client = new FakeCoreApiClient({
      chatConversations: connection([{ id: 'fila-4', unreadCount: 0 }]),
    });

    assert.equal(await writeReadState(client.asClient(), 4, () => null), 'ya estaba así');
    assert.equal(client.mutations.length, 0);
  });

  test('sin fila en el espejo, no escribe', async () => {
    const client = new FakeCoreApiClient();

    assert.equal(
      await writeReadState(client.asClient(), 4, () => ({ unreadCount: 1, agentLastSeenAt: null })),
      'sin fila que actualizar',
    );
    assert.equal(client.mutations.length, 0);
  });
});
