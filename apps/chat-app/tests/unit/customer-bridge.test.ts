import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { stageColor } from 'src/ui/customer-bridge';

// De la bandeja al cliente: el chip con la etapa del cliente en la cabecera del
// hilo. El botón «Cliente» / «Nuevo cliente» salió de la cabecera el
// 2026-09-26.

describe('stageColor', () => {
  test('cada etapa de Subscriptions con el color de su opción', () => {
    assert.equal(stageColor('RENEWAL'), 'yellow');
    assert.equal(stageColor('BLOCKED'), 'red');
  });

  test('sin etapa, o una que la bandeja no conoce, sin chip', () => {
    assert.equal(stageColor(null), null);
    assert.equal(stageColor('SOMETHING_NEW'), null);
    assert.equal(stageColor('toString'), null);
  });
});
