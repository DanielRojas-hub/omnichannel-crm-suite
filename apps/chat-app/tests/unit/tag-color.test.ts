import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { labelChipColors } from 'src/ui/tag-color';

// El chip de una etiqueta en su color de Chatwoot, con el texto que mejor se lee.

describe('labelChipColors', () => {
  test('texto blanco sobre un color oscuro, negro sobre uno claro', () => {
    assert.deepEqual(labelChipColors('#1f2937'), { background: '#1f2937', text: '#ffffff' });
    assert.deepEqual(labelChipColors('#FDE68A'), { background: '#fde68a', text: '#000000' });
  });

  test('el azul de Chatwoot, y el hex corto o sin almohadilla', () => {
    assert.equal(labelChipColors('#1f93ff')?.background, '#1f93ff');
    assert.deepEqual(labelChipColors('fff'), { background: '#ffffff', text: '#000000' });
  });

  test('lo que no es un hex no pinta nada', () => {
    assert.equal(labelChipColors(null), null);
    assert.equal(labelChipColors('blue'), null);
    assert.equal(labelChipColors('#12345'), null);
  });
});
