import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { failLoudly } from 'src/logic-functions/handlers/chatwoot/run-operation';

// #100: un aviso al cliente que no salía dejaba el paso del workflow en verde,
// porque el motor solo marca como fallido lo que lanza. `failLoudly` convierte
// el `{ ok: false }` en una excepción con el mismo motivo.

describe('failLoudly', () => {
  test('un resultado con ok: false lanza, con el motivo como mensaje', async () => {
    const aviso = failLoudly(async () => ({ ok: false, error: 'The person has no phone number' }));

    await assert.rejects(aviso(), { message: 'The person has no phone number' });
  });

  test('sin motivo, lanza igual y lo dice', async () => {
    const aviso = failLoudly(async () => ({ ok: false }));

    await assert.rejects(aviso(), { message: 'la acción de chat falló' });
  });

  test('un resultado bueno pasa tal cual, con sus argumentos', async () => {
    const aviso = failLoudly(async (persona: string) => ({ ok: true, persona, messageId: 7 }));

    assert.deepEqual(await aviso('p-1'), { ok: true, persona: 'p-1', messageId: 7 });
  });

  test('lo que no es un objeto no se toca', async () => {
    assert.equal(await failLoudly(async () => 'hecho')(), 'hecho');
    assert.equal(await failLoudly(async () => null)(), null);
  });
});
