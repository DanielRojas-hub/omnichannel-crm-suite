import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  buildTemplateParams,
  renderTemplate,
  toE164,
  validateTemplateValues,
} from 'src/logic-functions/handlers/chatwoot/outbound';

const template = {
  name: 'renewal_reminder',
  language: 'es',
  category: 'UTILITY',
  status: 'APPROVED',
  parameterFormat: 'POSITIONAL' as const,
  provider: 'META' as const,
  bodyText: 'Hola {{1}}, tu servicio {{2}} vence el {{3}}.',
  variableNames: ['1', '2', '3'],
};

// La plantilla Twilio real de la bandeja local, tal cual la espeja
// `normalizeTwilioTemplate`: variables con nombre, en orden de aparición.
const paymentReceived = {
  name: 'payment_received',
  language: 'es',
  category: 'utility',
  status: 'APPROVED',
  parameterFormat: 'POSITIONAL' as const,
  provider: 'TWILIO' as const,
  bodyText:
    'Hola {{customer_name}}, hemos recibido tu pago de ${{amount}} para el servicio {{service_name}}.\n\nGracias por el pago.',
  variableNames: ['customer_name', 'amount', 'service_name'],
};

describe('toE164', () => {
  test('compone prefijo y número, y respeta un número que ya lleva +', () => {
    assert.equal(toE164('+58', '123'), '+58123');
    assert.equal(toE164('+58', '+99123'), '+99123');
    assert.equal(toE164('58', '1 2-3'), '+58123');
  });

  test('sin prefijo no hay E.164', () => {
    assert.equal(toE164(null, '123'), null);
    assert.equal(toE164('+58', ''), null);
  });
});

describe('renderTemplate y buildTemplateParams', () => {
  test('rellena los huecos en orden', () => {
    assert.equal(renderTemplate(template, ['Ana', 'MV PLAY', '10 de octubre']), 'Hola Ana, tu servicio MV PLAY vence el 10 de octubre.');
  });

  test('Meta los quiere por componentes, bajo `body`: por posición o por nombre', () => {
    assert.deepEqual(buildTemplateParams(template, ['Ana', 'MV PLAY', '10/10']), {
      name: 'renewal_reminder',
      language: 'es',
      category: 'UTILITY',
      content_mode: 'rendered',
      processed_params: { body: { '1': 'Ana', '2': 'MV PLAY', '3': '10/10' } },
    });

    const named = { ...template, parameterFormat: 'NAMED' as const, bodyText: 'Hola {{name}}', variableNames: ['name'] };

    assert.deepEqual(buildTemplateParams(named, ['Ana']).processed_params, { body: { name: 'Ana' } });
  });

  test('Twilio los quiere planos, con el nombre de cada variable como clave', () => {
    const values = ['Ana QA', '40', 'ENLINEA IPTV'];

    // Anidados bajo `body`, Twilio recibía una sola variable llamada `body`
    // (`Twilio::TemplateProcessorService#process_key_value_params`).
    assert.deepEqual(buildTemplateParams(paymentReceived, values), {
      name: 'payment_received',
      language: 'es',
      category: 'utility',
      content_mode: 'rendered',
      processed_params: { customer_name: 'Ana QA', amount: '40', service_name: 'ENLINEA IPTV' },
    });
    assert.equal(
      renderTemplate(paymentReceived, values),
      'Hola Ana QA, hemos recibido tu pago de $40 para el servicio ENLINEA IPTV.\n\nGracias por el pago.',
    );
  });

  test('Twilio posicional también va plano, y el idioma viaja tal cual porque Twilio lo casa exacto', () => {
    const positional = {
      ...paymentReceived,
      name: 'pending_expiration',
      language: 'es_ES',
      bodyText: 'Hola {{1}}, tu servicio {{2}} vence pronto.',
      variableNames: ['1', '2'],
    };
    const params = buildTemplateParams(positional, ['Ana', 'MV PLAY']);

    assert.deepEqual(params.processed_params, { '1': 'Ana', '2': 'MV PLAY' });
    assert.equal(params.language, 'es_ES');
  });

  test('sin proveedor sigue bajo `body`, que es lo que se mandaba antes', () => {
    assert.deepEqual(buildTemplateParams({ ...template, provider: null }, ['a', 'b', 'c']).processed_params, {
      body: { '1': 'a', '2': 'b', '3': 'c' },
    });
  });
});

describe('validateTemplateValues', () => {
  test('acepta cuando no falta nada', () => {
    assert.equal(validateTemplateValues(template, ['Ana', 'MV PLAY', '10/10']), null);
  });

  test('dice qué falta', () => {
    assert.match(validateTemplateValues(template, ['Ana', '', ' ']) ?? '', /needs 3 value\(s\); missing: 2, 3/);
  });

  test('una retirada no se envía', () => {
    assert.match(validateTemplateValues({ ...template, status: 'REMOVED' }, ['a', 'b', 'c']) ?? '', /REMOVED/);
  });
});
