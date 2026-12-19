import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import { findOrCreateConversation, openConversationsFilter } from 'src/logic-functions/handlers/chatwoot/outbound';

import { contexto, fakeChatwoot } from './fake-chatwoot.ts';

// #169: la conversación a la que escribe un aviso se buscaba entre las 25
// últimas del contacto, ordenadas por creación y sin página. Una abierta más
// vieja no salía, y se abría otra encima. Ahora se le pide al filtro de
// Chatwoot, que devuelve solo las que casan. Todo con el Chatwoot falso: estas
// funciones escriben a clientes y no se prueban de punta a punta.

afterEach(() => mock.restoreAll());

describe('findOrCreateConversation', () => {
  test('la encuentra con el filtro (ese contacto, esa bandeja, sin resolver), sin crear nada', async () => {
    const calls = fakeChatwoot((call) =>
      call.method === 'POST' && call.path === '/conversations/filter'
        ? { body: { meta: { all_count: 2 }, payload: [{ id: 3, inbox_id: 2, status: 'open' }, { id: 41, inbox_id: 2, status: 'pending' }] } }
        : undefined,
    );

    const result = await findOrCreateConversation(contexto(), { contactId: 7, inboxId: 2 });

    assert.deepEqual(result, { conversationId: 41, created: false }, 'entre varias abiertas, la más nueva');
    assert.deepEqual(calls[0].body, openConversationsFilter(7, 2));
    assert.deepEqual(
      calls.map((call) => `${call.method} ${call.path}`),
      ['POST /conversations/filter'],
      'ni vínculo nuevo ni conversación nueva',
    );
  });

  test('la última condición va sin operador y el estado como texto: si no, Chatwoot rechaza el filtro', () => {
    const { payload } = openConversationsFilter(7, 2);
    const last = payload[payload.length - 1];

    assert.equal('query_operator' in last, false);
    assert.ok(payload.slice(0, -1).every((row) => row.query_operator === 'and'));
    assert.deepEqual(last.values, ['resolved']);
  });

  test('una de otra bandeja o resuelta no vale: sin ninguna abierta, abre una con el vínculo del contacto', async () => {
    const calls = fakeChatwoot((call) => {
      if (call.method === 'POST' && call.path === '/conversations/filter') {
        return { body: { payload: [{ id: 9, inbox_id: 5, status: 'open' }, { id: 10, inbox_id: 2, status: 'resolved' }] } };
      }
      if (call.method === 'GET' && call.path === '/contacts/7/contactable_inboxes') {
        return { body: { payload: [{ source_id: 'source-1', inbox: { id: 2 } }] } };
      }
      if (call.method === 'POST' && call.path === '/conversations') return { body: { id: 55 } };

      return undefined;
    });

    const result = await findOrCreateConversation(contexto(), { contactId: 7, inboxId: 2 });

    assert.deepEqual(result, { conversationId: 55, created: true });
    assert.deepEqual(calls.find((call) => call.path === '/conversations')?.body, { inbox_id: 2, contact_id: 7, source_id: 'source-1' });
  });
});
