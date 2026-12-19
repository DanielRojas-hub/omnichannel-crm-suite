import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { WEBHOOK_EVENTS, isWebhookEvent } from 'src/constants/webhook-events';

// La lista se comparte entre el aprovisionamiento —que la manda a Chatwoot— y el
// receptor —que decide con ella qué atiende—. Que el `switch` del receptor las
// cubra todas lo garantiza el `never` del `default`, que es una comprobación de
// tipos y no cabe aquí. Lo que sí cabe es el guardián.

describe('isWebhookEvent', () => {
  test('acepta todos los que se suscriben, sin excepción', () => {
    for (const evento of WEBHOOK_EVENTS) {
      assert.equal(isWebhookEvent(evento), true, `rechaza uno suscrito: ${evento}`);
    }
  });

  test('sin evento devuelve falso, que es como llega de verdad', () => {
    // `payload.event` es `string | undefined`: un cuerpo malformado llega así.
    assert.equal(isWebhookEvent(undefined), false);
    assert.equal(isWebhookEvent(''), false);
  });

  test('un evento de Chatwoot que no se atiende no se cuela', () => {
    // Existen y Chatwoot los emite; simplemente no se suscriben.
    assert.equal(isWebhookEvent('webwidget_triggered'), false);
    assert.equal(isWebhookEvent('conversation_typing_on'), false);
  });

  test('la lista no lleva repetidos', () => {
    // Un duplicado no rompe nada, pero delata una edición a medias — que es
    // justo el fallo que esta constante existe para evitar.
    assert.equal(new Set(WEBHOOK_EVENTS).size, WEBHOOK_EVENTS.length);
  });
});
