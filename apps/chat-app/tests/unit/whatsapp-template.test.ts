import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  buildTemplateParams,
  cleanTemplateValue,
  hasLiquid,
  missingTemplateValues,
  renderTemplate,
  templateBlocker,
} from 'src/shared/whatsapp-template';

// Lo puro de las plantillas, que comparten el envío y la vista previa de la
// bandeja: si dijeran cosas distintas, el agente vería un texto y el cliente
// recibiría otro.

const meta = {
  name: 'aviso',
  language: 'es',
  category: 'UTILITY',
  status: 'APPROVED',
  parameterFormat: 'POSITIONAL' as const,
  provider: 'META' as const,
  bodyText: 'Hola {{ 1 }}, tu pedido {{2}} sale hoy. Gracias, {{ 1 }}.',
  variableNames: ['1', '2'],
};

describe('renderTemplate', () => {
  test('sustituye con espacios dentro de las llaves, y cada vez que el hueco se repite', () => {
    assert.equal(renderTemplate(meta, ['Ana', 'A-17']), 'Hola Ana, tu pedido A-17 sale hoy. Gracias, Ana.');
  });
});

describe('cleanTemplateValue — lo que el cliente recibe de verdad', () => {
  test('Meta: fuera < > " \' y corte en mil, como sanitize_parameter de Chatwoot', () => {
    assert.equal(cleanTemplateValue('META', `  O'Brien <x> "y"  `), 'OBrien x y');
    assert.equal(cleanTemplateValue('META', 'a'.repeat(1200)).length, 1000);
  });

  test('Twilio lo manda tal cual, solo recortado', () => {
    assert.equal(cleanTemplateValue('TWILIO', `  O'Brien <x>  `), `O'Brien <x>`);
  });

  test('el content y los parámetros dicen lo mismo', () => {
    assert.deepEqual(buildTemplateParams(meta, [`O'Brien`, 'A-17']).processed_params, {
      body: { '1': 'OBrien', '2': 'A-17' },
    });
    assert.equal(
      renderTemplate(meta, [`O'Brien`, 'A-17']),
      'Hola OBrien, tu pedido A-17 sale hoy. Gracias, OBrien.',
    );
  });
});

describe('missingTemplateValues', () => {
  test('cuenta después de sanear: en Meta, una comilla sola es un hueco vacío', () => {
    assert.deepEqual(missingTemplateValues(meta, ["'", 'A-17']), ['1']);
    assert.deepEqual(missingTemplateValues({ ...meta, provider: 'TWILIO' as const }, ["'", 'A-17']), []);
  });

  test('dice qué hueco falta, por nombre', () => {
    assert.deepEqual(missingTemplateValues(meta, ['Ana']), ['2']);
    assert.deepEqual(missingTemplateValues(meta, ['Ana', 'A-17']), []);
  });
});

describe('templateBlocker', () => {
  test('aprobada y sin límite: se puede', () => {
    assert.equal(templateBlocker({ status: 'APPROVED', sendLimitation: '' }), null);
    assert.equal(templateBlocker({ status: 'APPROVED' }), null);
  });

  test('con límite: dice cuál', () => {
    assert.deepEqual(templateBlocker({ status: 'APPROVED', sendLimitation: 'necesita una imagen en la cabecera' }), {
      code: 'TEMPLATE_LIMITED',
      limitation: 'necesita una imagen en la cabecera',
    });
  });

  test('una retirada no se manda', () => {
    assert.deepEqual(templateBlocker({ status: 'REMOVED', sendLimitation: '' }), { code: 'TEMPLATE_NOT_APPROVED' });
  });
});

describe('hasLiquid', () => {
  test('`{{` y `{%` los lee Chatwoot como Liquid; una llave suelta no', () => {
    assert.equal(hasLiquid('Hola {{contact.name}}'), true);
    assert.equal(hasLiquid('{% if x %}sí{% endif %}'), true);
    assert.equal(hasLiquid('precio {oferta}'), false);
    assert.equal(hasLiquid('Ana'), false);
  });
});
