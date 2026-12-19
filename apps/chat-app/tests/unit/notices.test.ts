import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { noticesLabel } from 'src/ui/notices';

// #12: el botón «Siguiente aviso» de la bandeja. Las fechas de posponer se
// prueban en snooze.test.ts.

describe('noticesLabel', () => {
  test('uno, o varios', () => {
    assert.equal(noticesLabel(1), '1 unread notice · open it');
    assert.equal(noticesLabel(3), '3 unread notices · open the next one');
  });
});
