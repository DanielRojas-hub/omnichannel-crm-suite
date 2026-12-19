import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { CHATWOOT_STATUSES, chatwootStatusOf, mirrorStatusOf } from 'src/shared/conversation-status';

// #72: Chatwoot habla en minúsculas y el SELECT del espejo en MAYÚSCULAS, porque
// Twenty no admite otra cosa en el valor de una opción.

describe('mirrorStatusOf — hacia el espejo', () => {
  test('los cuatro de Chatwoot, en MAYÚSCULAS', () => {
    assert.deepEqual(CHATWOOT_STATUSES.map(mirrorStatusOf), ['OPEN', 'PENDING', 'SNOOZED', 'RESOLVED']);
  });

  test('acepta el valor que ya está en el espejo, y espacios alrededor', () => {
    assert.equal(mirrorStatusOf('RESOLVED'), 'RESOLVED');
    assert.equal(mirrorStatusOf(' Snoozed '), 'SNOOZED');
  });

  test('lo que no es uno de los cuatro no entra: el SELECT lo rechazaría', () => {
    assert.equal(mirrorStatusOf('archivada'), null);
    assert.equal(mirrorStatusOf(''), null);
    assert.equal(mirrorStatusOf(null), null);
    assert.equal(mirrorStatusOf(undefined), null);
    assert.equal(mirrorStatusOf(3), null);
  });
});

describe('chatwootStatusOf — hacia Chatwoot', () => {
  test('del espejo a minúsculas, y lo de Chatwoot tal cual', () => {
    assert.equal(chatwootStatusOf('RESOLVED'), 'resolved');
    assert.equal(chatwootStatusOf('pending'), 'pending');
  });

  test('lo desconocido es null: no se manda un estado inventado', () => {
    assert.equal(chatwootStatusOf('ARCHIVED'), null);
    assert.equal(chatwootStatusOf(null), null);
  });
});
