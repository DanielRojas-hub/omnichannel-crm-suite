import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { firstUnreadId, unreadLabel, unreadMarkOf } from 'src/ui/unread';

import { conversacion, mensaje } from './fixtures.ts';

// #13: el separador de «sin leer», con la regla de Chatwoot
// (`getUnreadMessages`): encima del primer mensaje posterior a la última
// lectura, y solo si el contador dice que hay algo.

const hilo = [
  mensaje({ id: 'a', sentAt: '2026-09-12T10:00:00.000Z' }),
  mensaje({ id: 'b', sentAt: '2026-09-12T10:05:00.000Z', messageType: 'INCOMING' }),
  mensaje({ id: 'c', sentAt: '2026-09-12T10:06:00.000Z', messageType: 'INCOMING' }),
];

describe('unreadMarkOf', () => {
  test('sin nada sin leer, sin separador', () => {
    assert.equal(unreadMarkOf(conversacion({ unreadCount: 0 })), null);
    assert.equal(unreadMarkOf(conversacion({ unreadCount: null })), null);
  });

  test('con algo sin leer, la última lectura y el contador', () => {
    assert.deepEqual(
      unreadMarkOf(conversacion({ unreadCount: 2, agentLastSeenAt: '2026-09-12T10:01:00.000Z' })),
      { since: '2026-09-12T10:01:00.000Z', count: 2 },
    );
  });
});

describe('firstUnreadId', () => {
  test('el primero posterior a la última lectura', () => {
    assert.equal(firstUnreadId(hilo, { since: '2026-09-12T10:01:00.000Z', count: 2 }), 'b');
  });

  test('marcada como no leída: un segundo antes del último entrante', () => {
    // Lo que deja `POST …/unread`: `created_at - 1.second` del último entrante.
    assert.equal(firstUnreadId(hilo, { since: '2026-09-12T10:05:59.000Z', count: 1 }), 'c');
  });

  test('sin última lectura, todo lo cargado es nuevo, como en Chatwoot', () => {
    assert.equal(firstUnreadId(hilo, { since: null, count: 3 }), 'a');
  });

  test('sin marca, ninguno', () => {
    assert.equal(firstUnreadId(hilo, null), null);
  });

  test('si nada es posterior, ninguno: el contador iba por delante del hilo cargado', () => {
    assert.equal(firstUnreadId(hilo, { since: '2026-09-12T11:00:00.000Z', count: 1 }), null);
  });

  test('las burbujas que el agente acaba de mandar no cuentan', () => {
    const conPendiente = [
      mensaje({ id: 'viejo', sentAt: '2026-09-12T10:00:00.000Z' }),
      mensaje({ id: 'mio', sentAt: '2026-09-12T10:10:00.000Z', localState: 'sending' }),
      mensaje({ id: 'nuevo', sentAt: '2026-09-12T10:11:00.000Z', messageType: 'INCOMING' }),
    ];

    assert.equal(firstUnreadId(conPendiente, { since: '2026-09-12T10:05:00.000Z', count: 1 }), 'nuevo');
  });

  test('un mensaje sin hora no se compara', () => {
    const sinHora = [mensaje({ id: 'x', sentAt: null }), ...hilo];

    assert.equal(firstUnreadId(sinHora, { since: '2026-09-12T10:01:00.000Z', count: 2 }), 'b');
  });

  test('una última lectura ilegible no pinta nada en vez de marcarlo todo', () => {
    assert.equal(firstUnreadId(hilo, { since: 'ayer', count: 2 }), null);
  });
});

describe('unreadLabel', () => {
  test('singular, plural y el tope de Chatwoot', () => {
    assert.equal(unreadLabel(1), '1 unread message');
    assert.equal(unreadLabel(3), '3 unread messages');
    assert.equal(unreadLabel(9), '9 unread messages');
    // `unread_incoming_messages` son los diez últimos: diez quiere decir «diez o más».
    assert.equal(unreadLabel(10), '9+ unread messages');
  });
});
