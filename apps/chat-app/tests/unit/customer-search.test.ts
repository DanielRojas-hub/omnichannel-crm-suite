import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { filterFor } from 'src/ui/conversation-filter';
import { customerSearchOf } from 'src/ui/customer-search';

// #241 (L-23): la bandeja no buscaba por la persona del CRM, ni por el teléfono o
// el correo del cliente. Las cifras aquí son pocas a propósito: ninguna prueba
// lleva algo con forma de teléfono (CLAUDE.md), así que la cola se prueba corta.

describe('customerSearchOf', () => {
  test('un teléfono se busca por sus cifras, con prefijo, guiones o espacios', () => {
    assert.deepEqual(customerSearchOf(' 12-34 '), { kind: 'phone', digits: '1234' });
    assert.deepEqual(customerSearchOf('+1 23-45', 3), { kind: 'phone', digits: '345' }, 'uno largo, por su cola');
  });

  test('el resto es texto; con menos de tres, nada', () => {
    assert.deepEqual(customerSearchOf('ana@'), { kind: 'text', text: 'ana@' });
    assert.equal(customerSearchOf('an'), null);
    assert.equal(customerSearchOf('12'), null);
  });
});

describe('filterFor con clientes que casan', () => {
  const base = { tab: 'all' as const, status: 'all' as const, sort: 'lastActivityDesc' as const, label: null, inboxName: null, myMemberId: null };

  test('sus conversaciones entran, por contacto y por persona', () => {
    const filter = filterFor({ ...base, search: 'ana', customerMatches: { contactIds: ['c-1'], personIds: ['p-1'] } }) as {
      and: { or: unknown[] }[];
    };
    // La primera condición es «sigue en Chatwoot» (#243); la búsqueda, la última.
    const or = filter.and[filter.and.length - 1].or;

    assert.deepEqual(or.slice(-2), [{ chatContactId: { in: ['c-1'] } }, { personId: { in: ['p-1'] } }]);
  });

  test('sin coincidencias, el filtro es el de siempre', () => {
    const sin = filterFor({ ...base, search: 'ana', customerMatches: { contactIds: [], personIds: [] } });
    const antes = filterFor({ ...base, search: 'ana' });

    assert.deepEqual(sin, antes);
  });
});
