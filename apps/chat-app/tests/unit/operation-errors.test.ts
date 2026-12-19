import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { OPERATION_ERROR_CODES } from 'src/shared/operation-errors';
import { conversationName, sayPreview, senderLabel } from 'src/ui/chat-format';
import { sayOperationError } from 'src/ui/operation-errors';

// #194: la bandeja enseñaba el `error` de una operación tal cual, en español para
// cualquiera y a veces con voseo. Ahora lo dice por su código, con `t()`: sin
// catálogo cargado, en su inglés, que es lo que se ve aquí.

describe('sayOperationError', () => {
  test('cada código tiene su frase, distinta del texto de los registros', () => {
    for (const code of OPERATION_ERROR_CODES) {
      const said = sayOperationError({ code, error: 'for the logs', params: {} }, 'fallback');

      assert.notEqual(said, 'for the logs', `${code} dice el texto de los registros`);
      assert.notEqual(said, 'fallback', `${code} no tiene frase`);
    }
  });

  test('con sus valores', () => {
    assert.equal(
      sayOperationError({ code: 'CHATWOOT_REJECTED', error: 'x', params: { reason: 'Contenido no válido' } }, ''),
      'Chatwoot refused it: Contenido no válido',
    );
    assert.equal(sayOperationError({ code: 'NOT_FOUND', params: { thing: 'TEMPLATE' } }, ''), 'The template no longer exists.');
    assert.equal(
      sayOperationError({ code: 'TEMPLATE_VALUE_LIQUID' }, ''),
      'A value has «{{» / «{%»: Chatwoot would read it as a variable and it would arrive empty.',
    );
  });

  test('sin código, el texto que vino; sin nada, el de reserva', () => {
    assert.equal(sayOperationError({ error: 'Chatwoot is down' }, 'fallback'), 'Chatwoot is down');
    assert.equal(sayOperationError({}, 'fallback'), 'fallback');
    assert.equal(sayOperationError({ code: 'SOMETHING_NEW', error: 'raw' }, 'fallback'), 'raw');
  });
});

describe('lo que la integración escribió para leerse', () => {
  test('los marcadores de la vista previa, en cualquiera de los dos idiomas, salen en el de quien mira', () => {
    assert.equal(sayPreview('Sin contenido'), 'No content');
    assert.equal(sayPreview('Nota de voz'), 'Voice note');
    assert.equal(sayPreview('Voice note'), 'Voice note');
    assert.equal(sayPreview('Hola, ¿tienen el plan de 3 meses?'), 'Hola, ¿tienen el plan de 3 meses?');
  });

  test('el eco de coexistence se firma «desde el móvil» en la bandeja, no en el dato', () => {
    assert.equal(senderLabel({ senderName: null, contentAttributes: { external_echo: true } }), 'from the phone');
    assert.equal(senderLabel({ senderName: ' Luis ', contentAttributes: null }), 'Luis');
    assert.equal(senderLabel({ senderName: null }), '');
  });
});

// #243: Chatwoot le inventa un nombre a un contacto que no lo tiene, «old-water-287».
describe('el nombre de una conversación', () => {
  test('el nombre al azar de Chatwoot no es un nombre', () => {
    assert.equal(conversationName({ contactName: 'old-water-287', title: null }), 'Unnamed contact');
    assert.equal(conversationName({ contactName: 'old-water-287', title: 'Pedido 12' }), 'Pedido 12');
    assert.equal(conversationName({ contactName: 'Ana Pérez', title: 'x' }), 'Ana Pérez');
    assert.equal(conversationName({ contactName: 'ana-maria-2', title: null }), 'Unnamed contact', 'con cifras al final, es el de Chatwoot');
    assert.equal(conversationName({ contactName: 'Ana-María', title: null }), 'Ana-María');
    assert.equal(conversationName({ contactName: null, title: '  ' }), null);
  });
});
