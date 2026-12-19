import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { accountMismatch } from 'src/logic-functions/handlers/chatwoot-webhook/account-guard';

// #42: un workspace sin aprovisionar aceptaba cualquier evento firmado con el
// secreto del entorno, porque no tenía cuenta con la que cruzarlo. Ahora lo rechaza.

describe('accountMismatch', () => {
  test('un evento de la cuenta del workspace pasa', () => {
    assert.equal(accountMismatch(2, 2), null);
    assert.equal(accountMismatch('2', 2), null);
  });

  test('un evento de otra cuenta se rechaza, y el motivo dice las dos', () => {
    assert.match(accountMismatch(2, 7) ?? '', /Chatwoot account 7 and this workspace is 2/);
  });

  test('un evento sin cuenta se rechaza', () => {
    assert.match(accountMismatch(2, undefined) ?? '', /account \?/);
  });

  test('un workspace sin aprovisionar rechaza todo, aunque la firma cuadre', () => {
    for (const sinCuenta of [null, undefined, '']) {
      assert.match(accountMismatch(sinCuenta, 1) ?? '', /is not provisioned/);
    }
  });
});
