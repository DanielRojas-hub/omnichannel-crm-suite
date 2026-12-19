import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { callbackOriginOf, checkSenderOwner, senderOwnerError } from 'src/shared/twilio-sender';

// #165: desde Chatwoot 4.18.0, dar de alta una bandeja de Twilio con medio
// WhatsApp reescribe el `callback_url` del remitente en la cuenta de Twilio, con
// la URL que esta instancia tenga en su `FRONTEND_URL`. La misma URL viaja en
// `callback_webhook_url` de las bandejas ya apuntadas, así que se lee antes.

const bandeja = (callback: unknown) => ({ id: 1, name: 'WhatsApp', callback_webhook_url: callback });

describe('callbackOriginOf — leer el origen de las bandejas', () => {
  test('lo saca de la primera bandeja que lo declare', () => {
    assert.equal(
      callbackOriginOf([bandeja(null), bandeja('https://chat.example.com/twilio/callback')]),
      'https://chat.example.com',
    );
  });

  test('acepta la forma envuelta en payload, que es como responde Chatwoot', () => {
    assert.equal(
      callbackOriginOf({ payload: [bandeja('https://chat.example.com/twilio/callback')] }),
      'https://chat.example.com',
    );
  });

  test('sin bandejas apuntadas no inventa nada', () => {
    assert.equal(callbackOriginOf([bandeja(null), bandeja(undefined)]), null);
    assert.equal(callbackOriginOf([]), null);
    assert.equal(callbackOriginOf(undefined), null);
  });

  test('una URL que no lo es no cuenta', () => {
    assert.equal(callbackOriginOf([bandeja('/twilio/callback')]), null);
  });
});

describe('checkSenderOwner — quién se quedaría con el remitente', () => {
  test('la instancia pública: es justo lo que se quiere', () => {
    const check = checkSenderOwner(
      [bandeja('https://chat.example.com/twilio/callback')],
      'https://chat.example.com',
    );

    assert.deepEqual(check, { verdict: 'ok', origin: 'https://chat.example.com' });
  });

  test('un túnel de desarrollo, con la pública en otro sitio: no pasa', () => {
    const check = checkSenderOwner(
      [bandeja('https://algo.trycloudflare.com/twilio/callback')],
      'http://localhost:3001',
    );

    assert.deepEqual(check, {
      verdict: 'mismatch',
      origin: 'https://algo.trycloudflare.com',
      expected: 'http://localhost:3001',
    });
  });

  test('localhost no es una dirección a la que Twilio pueda llegar', () => {
    const check = checkSenderOwner([bandeja('http://localhost:3001/twilio/callback')], 'http://localhost:3001');

    assert.deepEqual(check, { verdict: 'insecure', origin: 'http://localhost:3001' });
  });

  test('sin bandejas apuntadas, no se puede saber de antemano', () => {
    assert.deepEqual(checkSenderOwner([], 'https://chat.example.com'), { verdict: 'unknown' });
  });

  test('sin CHATWOOT_PUBLIC_URL no hay con qué comparar, y https se acepta', () => {
    assert.deepEqual(checkSenderOwner([bandeja('https://chat.example.com/twilio/callback')], undefined), {
      verdict: 'ok',
      origin: 'https://chat.example.com',
    });
  });
});

describe('senderOwnerError — qué se le dice a quien da el alta', () => {
  test('el mensaje nombra las dos direcciones, para que se vea cuál manda', () => {
    const problema = senderOwnerError({
      verdict: 'mismatch',
      origin: 'https://algo.trycloudflare.com',
      expected: 'https://chat.example.com',
    });

    assert.ok(problema?.error.includes('https://algo.trycloudflare.com/twilio/callback'));
    assert.ok(problema?.error.includes('https://chat.example.com'));
    // El panel lo dice por su código, con las dos direcciones (#194).
    assert.equal(problema?.code, 'TWILIO_SENDER_ELSEWHERE');
    assert.deepEqual(problema?.params, { origin: 'https://algo.trycloudflare.com', expected: 'https://chat.example.com' });
  });

  test('«no se pudo saber» NO bloquea: es el primer alta de una cuenta nueva', () => {
    assert.equal(senderOwnerError({ verdict: 'unknown' }), null);
  });

  test('la instancia pública tampoco', () => {
    assert.equal(senderOwnerError({ verdict: 'ok', origin: 'https://chat.example.com' }), null);
  });
});
