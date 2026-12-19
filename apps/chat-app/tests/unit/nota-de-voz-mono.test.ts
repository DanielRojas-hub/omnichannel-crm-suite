import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { isOgg, withMonoOutput } from 'src/logic-functions/handlers/chatwoot/opus-mono';

import { oggOpus, readOpusHead, webmOpus } from './opus-fixtures.ts';

// UNA NOTA DE VOZ SALE SIEMPRE MONO (2026-09-27)
//
// WhatsApp no reproduce un Ogg/Opus estéreo, y la grabadora no puede pedir mono
// porque el puente de Twenty no le pasa las opciones al micrófono. La nota se
// declara mono al mandarla, sin recodificar: un byte de la cabecera y su CRC.

describe('withMonoOutput', () => {
  test('una nota estéreo sale declarada mono: solo cambian ese byte y el CRC de la página', () => {
    const mono = withMonoOutput(oggOpus({ channels: 2 }));

    assert.deepEqual(mono, oggOpus({ channels: 1 }));
    assert.deepEqual(readOpusHead(mono), { channels: 1, family: 0, crcOk: true });
  });

  test('no toca el original', () => {
    const stereo = oggOpus({ channels: 2 });

    withMonoOutput(stereo);

    assert.equal(readOpusHead(stereo).channels, 2);
  });

  test('lo que ya es mono vuelve tal cual', () => {
    const mono = oggOpus({ channels: 1 });

    assert.equal(withMonoOutput(mono), mono);
  });

  test('lo que no entiende vuelve tal cual: otra familia de canales, otro formato, una página cortada', () => {
    for (const bytes of [
      oggOpus({ channels: 2, family: 1 }),
      webmOpus({ channels: 2 }),
      oggOpus({ channels: 2 }).subarray(0, 30),
      new Uint8Array(10),
      new Uint8Array(0),
    ]) {
      assert.equal(withMonoOutput(bytes), bytes);
    }
  });

  test('isOgg mira la firma, no la extensión', () => {
    assert.equal(isOgg(oggOpus({ channels: 1 })), true);
    assert.equal(isOgg(webmOpus({ channels: 1 })), false);
    assert.equal(isOgg(new Uint8Array(3)), false);
  });
});
