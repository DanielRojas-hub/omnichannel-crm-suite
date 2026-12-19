import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { contentSearchTerm, conversationIdsOf } from 'src/ui/content-search';
import { type ConversationQuery, filterFor } from 'src/ui/conversation-filter';

// El filtro de la lista de la bandeja: lo comparten la carga y el latido, así
// que lo que se pruebe aquí vale para los dos.

const consulta = (parcial: Partial<ConversationQuery> = {}): ConversationQuery => ({
  tab: 'all',
  status: 'open',
  sort: 'lastActivityDesc',
  search: '',
  label: null,
  inboxName: null,
  myMemberId: 'yo',
  ...parcial,
});

const VIVAS = { isLive: { eq: true } };

/** Las condiciones de la consulta, sin la de «sigue en Chatwoot», que va siempre la primera (#243). */
const condiciones = (query: ConversationQuery) => {
  const and = (filterFor(query) as { and?: Record<string, unknown>[] }).and ?? [];

  assert.deepEqual(and[0], VIVAS, 'sin la condición de «sigue en Chatwoot»');

  return and.slice(1);
};

describe('filterFor — las pestañas', () => {
  test('«Todas» solo filtra por estado, y solo lo que sigue en Chatwoot (#243)', () => {
    assert.deepEqual(filterFor(consulta()), { and: [VIVAS, { status: { eq: 'OPEN' } }] });
  });

  test('«Sin atender»: abiertas sin primera respuesta, o esperando una, como Chatwoot', () => {
    // `Conversation.unattended`: first_reply_created_at IS NULL OR waiting_since IS NOT NULL.
    assert.deepEqual(condiciones(consulta({ status: 'unattended' })), [
      { status: { eq: 'OPEN' } },
      { or: [{ firstReplyAt: { is: 'NULL' } }, { waitingSince: { is: 'NOT_NULL' } }] },
    ]);
  });

  test('«Sin atender» se combina con «Mías»: mis conversaciones por contestar', () => {
    assert.deepEqual(condiciones(consulta({ status: 'unattended', tab: 'mine' }))[2], {
      assigneeMemberId: { eq: 'yo' },
    });
  });

  test('«Mías» sin saber quién soy no casa con nada, en vez de enseñarlo todo', () => {
    assert.deepEqual(condiciones(consulta({ tab: 'mine', myMemberId: null }))[1], { id: { is: 'NULL' } });
  });

  test('«Sin asignar» es «sin miembro», como la vista, el tablero y el Inicio (#228)', () => {
    // Por el nombre de Chatwoot, las de alguien que ya no estaba seguían pareciendo suyas.
    assert.deepEqual(condiciones(consulta({ tab: 'unassigned' }))[1], { assigneeMemberId: { is: 'NULL' } });
  });

  test('cada estado va en MAYÚSCULAS, como el SELECT (#72)', () => {
    assert.deepEqual(condiciones(consulta({ status: 'resolved' }))[0], { status: { eq: 'RESOLVED' } });
    assert.deepEqual(condiciones(consulta({ status: 'snoozed' }))[0], { status: { eq: 'SNOOZED' } });
    assert.deepEqual(condiciones(consulta({ status: 'pending' }))[0], { status: { eq: 'PENDING' } });
  });

  test('con «Todas» en el estado no se filtra por estado; lo que ya no está en Chatwoot, nunca', () => {
    assert.deepEqual(filterFor(consulta({ status: 'all' })), { and: [VIVAS] });
  });
});

describe('filterFor — la búsqueda', () => {
  test('por nombre y asunto; y por número si son cifras', () => {
    assert.deepEqual(condiciones(consulta({ search: ' daniel ' }))[1], {
      or: [{ contactName: { ilike: '%daniel%' } }, { title: { ilike: '%daniel%' } }],
    });
    assert.deepEqual(condiciones(consulta({ search: '4' }))[1], {
      or: [{ contactName: { ilike: '%4%' } }, { title: { ilike: '%4%' } }, { displayId: { eq: 4 } }],
    });
  });

  test('y por lo que se dijo, con las conversaciones ya resueltas', () => {
    assert.deepEqual(condiciones(consulta({ search: 'factura', contentMatches: ['c1', 'c2'] }))[1], {
      or: [
        { contactName: { ilike: '%factura%' } },
        { title: { ilike: '%factura%' } },
        { id: { in: ['c1', 'c2'] } },
      ],
    });
  });

  test('sin coincidencias en los mensajes, la búsqueda es la de antes', () => {
    const sinNada = condiciones(consulta({ search: 'factura', contentMatches: [] }))[1];
    const sinBuscar = condiciones(consulta({ search: 'factura', contentMatches: null }))[1];

    assert.deepEqual(sinNada, sinBuscar);
    // Un `in: []` no casaría con nada y, dentro de un `or`, no cambiaría el
    // resultado; pero es una condición más en cada latido.
    assert.equal(JSON.stringify(sinNada).includes('"in"'), false);
  });

  test('las coincidencias sin texto no filtran nada', () => {
    assert.deepEqual(filterFor(consulta({ search: '  ', contentMatches: ['c1'] })), {
      and: [VIVAS, { status: { eq: 'OPEN' } }],
    });
  });
});

describe('contentSearchTerm', () => {
  test('desde dos letras, sin los espacios de los lados', () => {
    assert.equal(contentSearchTerm(' fa '), 'fa');
    assert.equal(contentSearchTerm('f'), null);
    assert.equal(contentSearchTerm('   '), null);
  });
});

describe('conversationIdsOf', () => {
  test('sin repetir, en el orden en que llegan, y sin vacíos', () => {
    assert.deepEqual(
      conversationIdsOf([
        { chatConversationId: 'c2' },
        { chatConversationId: 'c1' },
        { chatConversationId: 'c2' },
        { chatConversationId: null },
        { chatConversationId: '' },
        {},
      ]),
      ['c2', 'c1'],
    );
  });
});
