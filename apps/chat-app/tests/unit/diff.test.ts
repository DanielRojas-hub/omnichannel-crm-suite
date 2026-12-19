import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { onlyChanged } from 'src/logic-functions/handlers/chatwoot-webhook/diff';

// `onlyChanged` es lo que evita que cada webhook de Chatwoot deje una entrada
// «actualizó 3 campos» en el timeline con los mismos valores de antes. Y hace
// algo más caro de lo que parece: el estado de entrega usa «este evento no
// cambió nada» como señal para salir a buscar el estado por REST, así que un
// falso «cambió» **enmascara el tic de entrega**. Ya pasó una vez, con
// `content_attributes` vacío.

describe('onlyChanged', () => {
  test('sin fila previa, todo es nuevo', () => {
    assert.deepEqual(onlyChanged({ a: 1 }, null), { a: 1 });
  });

  test('lo que no cambia no viaja', () => {
    assert.deepEqual(onlyChanged({ a: 1, b: 2 }, { a: 1, b: 9 }), { b: 2 });
  });

  test('null y undefined son el mismo vacío', () => {
    assert.deepEqual(onlyChanged({ a: null }, { a: undefined }), {});
    assert.deepEqual(onlyChanged({ a: undefined }, { a: null }), {});
  });

  test('pero vacío frente a un valor sí es un cambio', () => {
    assert.deepEqual(onlyChanged({ a: null }, { a: 1 }), { a: null });
    assert.deepEqual(onlyChanged({ a: 1 }, { a: null }), { a: 1 });
  });

  test('las fechas se comparan por instante, no por cómo estén escritas', () => {
    // Vuelven de Postgres con otra precisión; como cadenas darían siempre
    // «cambió», y entonces el espejo escribiría en cada webhook.
    assert.deepEqual(
      onlyChanged(
        { at: '2026-09-09T10:00:00.000Z' },
        { at: '2026-09-09T10:00:00.000+00:00' },
      ),
      {},
    );
  });

  test('una fecha distinta sí cambia', () => {
    assert.deepEqual(
      onlyChanged({ at: '2026-09-09T10:00:01.000Z' }, { at: '2026-09-09T10:00:00.000Z' }),
      { at: '2026-09-09T10:00:01.000Z' },
    );
  });

  test('un texto que parece fecha pero no lleva T se compara como texto', () => {
    assert.deepEqual(onlyChanged({ a: 'hola' }, { a: 'hola' }), {});
    assert.deepEqual(onlyChanged({ a: 'hola' }, { a: 'adiós' }), { a: 'hola' });
  });

  test('los arrays se comparan por contenido', () => {
    assert.deepEqual(onlyChanged({ labels: ['a', 'b'] }, { labels: ['a', 'b'] }), {});
    assert.deepEqual(
      onlyChanged({ labels: ['a'] }, { labels: ['a', 'b'] }),
      { labels: ['a'] },
    );
  });

  test('y los objetos también', () => {
    assert.deepEqual(onlyChanged({ o: { x: 1 } }, { o: { x: 1 } }), {});
    assert.deepEqual(onlyChanged({ o: { x: 1 } }, { o: { x: 2 } }), { o: { x: 1 } });
  });

  test('un campo que la fila previa no tiene cuenta como cambio', () => {
    assert.deepEqual(onlyChanged({ nuevo: 1 }, { otro: 2 }), { nuevo: 1 });
  });

  test("'' y [] son el vacío que devuelve Twenty por un nulo, no un cambio (#111)", () => {
    assert.deepEqual(onlyChanged({ phoneNumber: null }, { phoneNumber: '' }), {});
    assert.deepEqual(onlyChanged({ assigneeName: null }, { assigneeName: '' }), {});
    assert.deepEqual(onlyChanged({ labels: null }, { labels: [] }), {});
    assert.deepEqual(onlyChanged({ labels: [] }, { labels: null }), {});
    assert.deepEqual(onlyChanged({ attrs: {} }, { attrs: null }), {});
  });

  test('pero vaciar un texto que tenía valor sigue siendo un cambio', () => {
    assert.deepEqual(onlyChanged({ externalError: '' }, { externalError: 'rechazado' }), { externalError: '' });
    assert.deepEqual(onlyChanged({ labels: [] }, { labels: ['vip'] }), { labels: [] });
  });

  test('el mismo objeto con las claves en otro orden no es un cambio', () => {
    assert.deepEqual(onlyChanged({ o: { b: 2, a: { d: 4, c: 3 } } }, { o: { a: { c: 3, d: 4 }, b: 2 } }), {});
  });

  test('ni 0 ni false cuentan como vacío', () => {
    assert.deepEqual(onlyChanged({ unreadCount: 0 }, { unreadCount: null }), { unreadCount: 0 });
    assert.deepEqual(onlyChanged({ canReply: false }, { canReply: null }), { canReply: false });
  });
});
