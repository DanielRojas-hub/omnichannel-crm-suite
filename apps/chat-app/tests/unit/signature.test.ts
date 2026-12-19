import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, test } from 'node:test';

import {
  sharedSecretIsValid,
  signatureHeadersLookValid,
  signatureIsValid,
} from 'src/logic-functions/handlers/chatwoot-webhook/signature';

// La puerta del receptor. Hasta ahora solo la probaban dos sondas de contrato
// que exigen el stack levantado; los casos de borde —desfase de 301 s, firma
// de otra longitud, timestamp que no es un número— no los miraba nadie.

const SECRET = 'un-secreto-de-prueba';
const BODY = '{"event":"message_created","id":1}';
const NOW = 1_800_000_000;

const firma = (secret: string, timestamp: number | string, body: string) =>
  `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;

describe('signatureIsValid — la firma de Chatwoot', () => {
  test('acepta la firma buena, calculada sobre "<timestamp>.<body>"', () => {
    assert.equal(signatureIsValid(BODY, firma(SECRET, NOW, BODY), String(NOW), SECRET, NOW), true);
  });

  test('rechaza la firma calculada solo sobre el cuerpo', () => {
    // Es lo que uno escribe por instinto, y acepta repeticiones indefinidas.
    const soloCuerpo = `sha256=${createHmac('sha256', SECRET).update(BODY).digest('hex')}`;

    assert.equal(signatureIsValid(BODY, soloCuerpo, String(NOW), SECRET, NOW), false);
  });

  test('rechaza otro secreto, y otro cuerpo', () => {
    assert.equal(signatureIsValid(BODY, firma('otro', NOW, BODY), String(NOW), SECRET, NOW), false);
    assert.equal(
      signatureIsValid(`${BODY} `, firma(SECRET, NOW, BODY), String(NOW), SECRET, NOW),
      false,
    );
  });

  test('la ventana son cinco minutos, en las dos direcciones', () => {
    const buena = (ts: number) => signatureIsValid(BODY, firma(SECRET, ts, BODY), String(ts), SECRET, NOW);

    assert.equal(buena(NOW - 300), true);
    assert.equal(buena(NOW + 300), true);
    assert.equal(buena(NOW - 301), false, 'un webhook de hace más de cinco minutos es una repetición');
    assert.equal(buena(NOW + 301), false);
  });

  test('el hexadecimal en mayúsculas también vale', () => {
    assert.equal(
      signatureIsValid(BODY, firma(SECRET, NOW, BODY).toUpperCase().replace('SHA256=', 'sha256='), String(NOW), SECRET, NOW),
      true,
    );
  });

  test('una firma de otra longitud no lanza: devuelve falso', () => {
    // `timingSafeEqual` lanza con longitudes distintas; la comprobación previa
    // de forma lo evita, y esto fija que siga siendo así.
    assert.equal(signatureIsValid(BODY, 'sha256=abc', String(NOW), SECRET, NOW), false);
  });
});

describe('signatureHeadersLookValid — lo que se rechaza sin tocar la base', () => {
  const HEX64 = 'a'.repeat(64);

  test('sin cabeceras', () => {
    assert.deepEqual(signatureHeadersLookValid(undefined, String(NOW), NOW), {
      ok: false,
      error: 'the signature headers are missing',
    });
    assert.equal(signatureHeadersLookValid(`sha256=${HEX64}`, undefined, NOW).ok, false);
    assert.equal(signatureHeadersLookValid('', '', NOW).ok, false);
  });

  test('una firma que no tiene forma de firma', () => {
    for (const mala of ['invalida', 'sha256=invalida', HEX64, `sha1=${HEX64}`, `sha256=${HEX64}0`]) {
      const salida = signatureHeadersLookValid(mala, String(NOW), NOW);

      assert.equal(salida.ok, false, mala);
      assert.ok(!salida.ok && /malformed/.test(salida.error), mala);
    }
  });

  test('un timestamp que no es un número', () => {
    const salida = signatureHeadersLookValid(`sha256=${HEX64}`, 'ayer', NOW);

    assert.ok(!salida.ok && /invalid timestamp/.test(salida.error));
  });

  test('un timestamp fuera de la ventana', () => {
    const salida = signatureHeadersLookValid(`sha256=${HEX64}`, String(NOW - 301), NOW);

    assert.ok(!salida.ok && /window/.test(salida.error));
  });

  test('con forma y a tiempo pasa la criba, que NO es verificar', () => {
    // Una firma inventada de sesenta y cuatro dígitos pasa aquí y cae en
    // `signatureIsValid`. Es lo que esta función promete: forma, no verdad.
    assert.deepEqual(signatureHeadersLookValid(`sha256=${HEX64}`, String(NOW), NOW), { ok: true });
    assert.equal(signatureIsValid(BODY, `sha256=${HEX64}`, String(NOW), SECRET, NOW), false);
  });
});

describe('sharedSecretIsValid — la firma de las rutas operativas', () => {
  const buena = createHmac('sha256', SECRET).update(BODY).digest('hex');

  test('acepta el HMAC del cuerpo en hexadecimal, sin prefijo', () => {
    assert.equal(sharedSecretIsValid(BODY, buena, SECRET), true);
  });

  test('rechaza sin cabecera, con otro secreto, y con otra longitud', () => {
    assert.equal(sharedSecretIsValid(BODY, undefined, SECRET), false);
    assert.equal(sharedSecretIsValid(BODY, '', SECRET), false);
    assert.equal(sharedSecretIsValid(BODY, buena, 'otro'), false);
    assert.equal(sharedSecretIsValid(BODY, buena.slice(0, 10), SECRET), false);
  });
});
