import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  extractVariables,
  metaSendLimitation,
  normalizeMetaTemplate,
  normalizeTemplate,
  normalizeTwilioTemplate,
  twilioSendLimitation,
} from 'src/logic-functions/handlers/chatwoot/templates';

describe('extractVariables', () => {
  test('posicionales, en orden numérico y sin repetir', () => {
    assert.deepEqual(extractVariables('Hola {{2}}, tu pedido {{1}} sale el {{2}}.'), ['1', '2']);
  });

  test('con nombre, en orden de aparición', () => {
    assert.deepEqual(extractVariables('Hola {{ name }}, ticket {{ticket_id}}'), ['name', 'ticket_id']);
  });

  test('sin huecos', () => {
    assert.deepEqual(extractVariables('Gracias por escribir.'), []);
    assert.deepEqual(extractVariables(undefined), []);
  });
});

describe('normalizeMetaTemplate', () => {
  const approved = {
    name: 'renewal_reminder',
    language: 'es',
    category: 'UTILITY',
    status: 'APPROVED',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Recordatorio' },
      { type: 'BODY', text: 'Hola {{1}}, tu servicio {{2}} vence el {{3}}.', example: { body_text: [['Ana', 'MV PLAY', '10/10']] } },
      { type: 'FOOTER', text: 'Responde para renovar.' },
    ],
  };

  test('aplana una plantilla posicional aprobada', () => {
    const result = normalizeMetaTemplate(approved, 7);

    assert.deepEqual(result, {
      chatwootKey: '7:renewal_reminder:es',
      name: 'renewal_reminder',
      language: 'es',
      category: 'UTILITY',
      status: 'APPROVED',
      parameterFormat: 'POSITIONAL',
      provider: 'META',
      bodyText: 'Hola {{1}}, tu servicio {{2}} vence el {{3}}.',
      headerFormat: 'TEXT',
      footerText: 'Responde para renovar.',
      sendLimitation: '',
      variableNames: ['1', '2', '3'],
      variableCount: 3,
      exampleValues: ['Ana', 'MV PLAY', '10/10'],
    });
  });

  test('con nombre: toma los ejemplos de body_text_named_params', () => {
    const result = normalizeMetaTemplate(
      {
        name: 'ticket', language: 'en', status: 'approved', parameter_format: 'NAMED',
        components: [{ type: 'BODY', text: 'Hi {{name}}, ticket {{ticket_id}}', example: { body_text_named_params: [{ param_name: 'name', example: 'John' }, { param_name: 'ticket_id', example: '2332' }] } }],
      },
      7,
    );

    assert.equal(result?.parameterFormat, 'NAMED');
    assert.deepEqual(result?.variableNames, ['name', 'ticket_id']);
    assert.deepEqual(result?.exampleValues, ['John', '2332']);
  });

  test('una no aprobada no se espeja, y el estado se compara sin mayúsculas', () => {
    assert.equal(normalizeMetaTemplate({ ...approved, status: 'PENDING' }, 7), null);
    assert.equal(normalizeMetaTemplate({ ...approved, status: 'approved' }, 7)?.status, 'APPROVED');
  });
});

describe('normalizeTwilioTemplate', () => {
  test('friendly_name, cuerpo y variables del mapa', () => {
    const result = normalizeTwilioTemplate(
      { content_sid: 'HX1', friendly_name: 'aviso_pago', language: 'es', status: 'approved', body: 'Hola {{1}}, pago de {{2}} recibido.', variables: { '1': 'Ana', '2': '$30' } },
      3,
    );

    assert.equal(result?.provider, 'TWILIO');
    assert.equal(result?.chatwootKey, '3:aviso_pago:es');
    assert.deepEqual(result?.variableNames, ['1', '2']);
    assert.deepEqual(result?.exampleValues, ['Ana', '$30']);
  });

  test('el cuerpo puede venir dentro de types', () => {
    const result = normalizeTwilioTemplate(
      { content_sid: 'HX2', friendly_name: 'x', language: 'es', status: 'approved', types: { 'twilio/text': { body: 'Hola {{1}}' } }, variables: { '1': 'Ana' } },
      3,
    );

    assert.equal(result?.bodyText, 'Hola {{1}}');
  });

  test('normalizeTemplate distingue el proveedor por content_sid', () => {
    assert.equal(normalizeTemplate({ content_sid: 'HX', friendly_name: 'x', language: 'es', status: 'approved', body: 'hola' }, 1)?.provider, 'TWILIO');
    assert.equal(normalizeTemplate({ name: 'x', language: 'es', status: 'approved', components: [] }, 1)?.provider, 'META');
  });
});

describe('lo que Twenty no sabe mandar (sendLimitation)', () => {
  const base = { name: 'x', language: 'es', status: 'APPROVED', category: 'UTILITY' };
  const cuerpo = { type: 'BODY', text: 'Hola {{1}}' };

  test('Meta: solo el cuerpo con variables se puede', () => {
    assert.equal(metaSendLimitation({ ...base, components: [cuerpo] }), '');
    assert.equal(metaSendLimitation({ ...base, components: [{ type: 'HEADER', format: 'TEXT', text: 'Recordatorio' }, cuerpo] }), '');
    assert.equal(
      metaSendLimitation({ ...base, components: [cuerpo, { type: 'BUTTONS', buttons: [{ type: 'URL', url: 'https://x.test/fijo' }, { type: 'QUICK_REPLY', text: 'Sí' }] }] }),
      '',
    );
  });

  test('Meta: cabecera multimedia o con variable, botones con dato, autenticación y carrusel', () => {
    assert.equal(metaSendLimitation({ ...base, components: [{ type: 'HEADER', format: 'IMAGE' }, cuerpo] }), 'necesita una imagen en la cabecera');
    assert.equal(metaSendLimitation({ ...base, components: [{ type: 'HEADER', format: 'DOCUMENT' }, cuerpo] }), 'necesita un documento en la cabecera');
    assert.equal(metaSendLimitation({ ...base, components: [{ type: 'HEADER', format: 'TEXT', text: 'Hola {{1}}' }, cuerpo] }), 'la cabecera tiene variables');
    assert.equal(
      metaSendLimitation({ ...base, components: [cuerpo, { type: 'BUTTONS', buttons: [{ type: 'URL', url: 'https://x.test/{{1}}' }] }] }),
      'tiene un botón con enlace variable',
    );
    assert.equal(metaSendLimitation({ ...base, components: [cuerpo, { type: 'BUTTONS', buttons: [{ type: 'COPY_CODE' }] }] }), 'tiene un botón de código');
    assert.equal(metaSendLimitation({ ...base, category: 'AUTHENTICATION', components: [cuerpo] }), 'es de autenticación: lleva un código de un solo uso');
    assert.equal(metaSendLimitation({ ...base, components: [cuerpo, { type: 'CAROUSEL' }] }), 'es un carrusel');
  });

  test('llega a la fila espejada', () => {
    assert.equal(
      normalizeMetaTemplate({ ...base, components: [{ type: 'HEADER', format: 'VIDEO' }, cuerpo] }, 7)?.sendLimitation,
      'necesita un vídeo en la cabecera',
    );
  });

  test('Twilio: texto, quick reply y call to action sí; multimedia y el resto no', () => {
    // `suscripcion_registrada`, de la bandeja local, es quick_reply.
    assert.equal(twilioSendLimitation({ template_type: 'text' }), '');
    assert.equal(twilioSendLimitation({ template_type: 'quick_reply' }), '');
    assert.equal(twilioSendLimitation({ template_type: 'call_to_action' }), '');
    assert.equal(twilioSendLimitation({}), '');
    assert.equal(twilioSendLimitation({ template_type: 'media' }), 'lleva un fichero (plantilla multimedia)');
    assert.equal(twilioSendLimitation({ template_type: 'card' }), 'es de tipo «card», que Chatwoot no sabe rellenar');
    assert.equal(
      normalizeTwilioTemplate({ content_sid: 'HX3', friendly_name: 'foto', language: 'es', status: 'approved', template_type: 'media', body: 'Mirá {{1}}' }, 3)?.sendLimitation,
      'lleva un fichero (plantilla multimedia)',
    );
  });
});
