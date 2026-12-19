import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { DEFAULT_COMMISSION_METHODS, isCommissionableMethod, parseMethodList } from 'src/logic-functions/handlers/methods';

// Qué métodos comisionan: la variable COMMISSION_METHODS («CARD,PAYPAL») o la
// lista propia de una plataforma. Lo que no se entiende no cuenta, y sin nada
// válido manda el valor por defecto.
describe('commission methods', () => {
  test('the default is card and PayPal', () => {
    assert.deepEqual([...DEFAULT_COMMISSION_METHODS], ['CARD', 'PAYPAL']);
  });

  test('the variable is read however it was typed', () => {
    assert.deepEqual(parseMethodList('CARD,PAYPAL'), ['CARD', 'PAYPAL']);
    assert.deepEqual(parseMethodList(' card ; paypal  zelle '), ['CARD', 'PAYPAL', 'ZELLE']);
    assert.deepEqual(parseMethodList('CARD,CARD'), ['CARD'], 'no duplicates');
  });

  test('the multi-select of a platform comes as an array', () => {
    assert.deepEqual(parseMethodList(['ZELLE', 'CASH']), ['ZELLE', 'CASH']);
  });

  test('unknown values are dropped, and nothing valid means the fallback', () => {
    assert.deepEqual(parseMethodList('CARD,BITCOIN'), ['CARD']);
    assert.deepEqual(parseMethodList('BITCOIN'), ['CARD', 'PAYPAL']);
    assert.deepEqual(parseMethodList(''), ['CARD', 'PAYPAL']);
    assert.deepEqual(parseMethodList(undefined), ['CARD', 'PAYPAL']);
    assert.deepEqual(parseMethodList(null, ['CASH']), ['CASH']);
  });

  test('a payment earns a commission only with a method on the list', () => {
    assert.equal(isCommissionableMethod('CARD', ['CARD', 'PAYPAL']), true);
    assert.equal(isCommissionableMethod('paypal', ['CARD', 'PAYPAL']), true, 'case does not matter');
    assert.equal(isCommissionableMethod('ZELLE', ['CARD', 'PAYPAL']), false);
    assert.equal(isCommissionableMethod(null, ['CARD', 'PAYPAL']), false, 'no method yet: nothing');
    assert.equal(isCommissionableMethod('BITCOIN', ['CARD', 'PAYPAL']), false);
  });
});
