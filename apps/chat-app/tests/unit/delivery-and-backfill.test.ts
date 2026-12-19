import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { toWebhookShape } from 'src/logic-functions/handlers/chatwoot/backfill';
import {
  OUTBOUND_MESSAGE_TYPES,
  deliveryFieldsOf,
} from 'src/logic-functions/handlers/chatwoot/delivery';

// Las dos traducciones entre la forma REST y la forma del webhook de un mensaje.
// Cada una tiene un fallo ya pagado detrás: el `''` frente a `null` que hacía
// que el estado de entrega escribiera para siempre sin converger, y el
// `message_type` que REST manda como entero y el webhook como cadena.

describe('deliveryFieldsOf', () => {
  test('el estado se normaliza a mayúsculas', () => {
    assert.equal(deliveryFieldsOf({ status: 'read' }).deliveryStatus, 'READ');
    assert.equal(deliveryFieldsOf({ status: 'failed' }).deliveryStatus, 'FAILED');
  });

  test('un estado desconocido queda en null y no se escribe', () => {
    assert.equal(deliveryFieldsOf({ status: 'queued' }).deliveryStatus, null);
  });

  test('el error del canal viaja tal cual cuando lo hay', () => {
    assert.equal(
      deliveryFieldsOf({ status: 'failed', content_attributes: { external_error: '63019' } })
        .externalError,
      '63019',
    );
  });

  test('y cuando no lo hay es la cadena vacía, NO null', () => {
    // Un TEXT de Twenty guarda ''. Con null, onlyChanged lo veía distinto en
    // cada pasada y el barrido escribía para siempre.
    assert.equal(deliveryFieldsOf({ status: 'sent' }).externalError, '');
    assert.equal(deliveryFieldsOf({ status: 'sent', content_attributes: null }).externalError, '');
    assert.equal(
      deliveryFieldsOf({ status: 'sent', content_attributes: { external_error: null } })
        .externalError,
      '',
    );
  });

  test('salientes son el 1 y el 3; los entrantes nacen en sent y ahí se quedan', () => {
    assert.equal(OUTBOUND_MESSAGE_TYPES.has(1), true);
    assert.equal(OUTBOUND_MESSAGE_TYPES.has(3), true);
    assert.equal(OUTBOUND_MESSAGE_TYPES.has(0), false);
    assert.equal(OUTBOUND_MESSAGE_TYPES.has(2), false);
  });
});

describe('toWebhookShape — el mensaje de REST con la forma del webhook', () => {
  test('el tipo numérico se traduce a la cadena del webhook', () => {
    assert.equal(toWebhookShape({ id: 1, message_type: 0 }).message_type, 'incoming');
    assert.equal(toWebhookShape({ id: 1, message_type: 1 }).message_type, 'outgoing');
    assert.equal(toWebhookShape({ id: 1, message_type: 2 }).message_type, 'activity');
    assert.equal(toWebhookShape({ id: 1, message_type: 3 }).message_type, 'template');
  });

  test('una cadena se deja como está', () => {
    assert.equal(toWebhookShape({ id: 1, message_type: 'outgoing' }).message_type, 'outgoing');
  });

  test('un número que no existe no se inventa', () => {
    assert.equal(toWebhookShape({ id: 1, message_type: 9 }).message_type, undefined);
  });

  test('lo demás viaja intacto', () => {
    const salida = toWebhookShape({
      id: 7,
      content: 'hola',
      status: 'read',
      message_type: 1,
      attachments: [{ id: 3, file_type: 'image' }],
    });

    assert.equal(salida.id, 7);
    assert.equal(salida.content, 'hola');
    assert.deepEqual(salida.attachments, [{ id: 3, file_type: 'image' }]);
  });
});
