import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { WhatsappTemplate } from 'src/ui/chat-types';
import {
  type PickerItem,
  mergeFilledValues,
  pickerItems,
  pickerModeOf,
  withCanned,
} from 'src/ui/composer-menu';

// EL SELECTOR DEL COMPOSER (2026-09-26)
//
// Un botón junto a «Enviar» en lugar de los menús `/` y `#`: con la ventana
// abierta, o en una nota, las respuestas rápidas; con la de WhatsApp cerrada,
// las plantillas aprobadas, que es lo único que saldría. Elegir no envía.

const canned = [
  { id: 'c1', short_code: 'saludo', content: 'Hola, ¿en qué te ayudo?' },
  { id: 'c2', short_code: 'pago', content: 'Te paso los datos de pago.' },
];

const plantilla = (parciales: Partial<WhatsappTemplate> = {}): WhatsappTemplate => ({
  id: 't1',
  name: 'payment_received',
  language: 'es',
  category: 'utility',
  status: 'APPROVED',
  parameterFormat: 'NAMED',
  provider: 'TWILIO',
  bodyText: 'Hola {{customer_name}}, hemos recibido tu pago.',
  footerText: '',
  variableNames: ['customer_name'],
  exampleValues: ['Ana'],
  sendLimitation: '',
  chatInboxId: 'inbox-3',
  ...parciales,
});

const templates = [plantilla(), plantilla({ id: 't2', name: 'expired', bodyText: 'Tu servicio venció.' })];

const abierta = { closed: false, reason: null, templatesAvailable: true } as const;
const cerradaWhatsapp = { closed: true, reason: 'expired', templatesAvailable: true } as const;
const cerradaTelegram = { closed: true, reason: 'flag', templatesAvailable: false } as const;
const borrada = { closed: true, reason: 'gone', templatesAvailable: false } as const;

const ids = (items: PickerItem[]) => items.map((item) => `${item.kind}:${item.id}`);

describe('pickerModeOf — qué abre el botón', () => {
  test('con la ventana abierta, las respuestas rápidas, también en WhatsApp', () => {
    assert.deepEqual(pickerModeOf({ isNote: false, replyWindow: abierta, templateCount: 2 }), { kind: 'canned' });
  });

  test('en una nota, las respuestas rápidas aunque la ventana esté cerrada: la nota no sale al cliente', () => {
    assert.deepEqual(pickerModeOf({ isNote: true, replyWindow: cerradaWhatsapp, templateCount: 2 }), { kind: 'canned' });
  });

  test('con la ventana de WhatsApp cerrada, las plantillas aprobadas', () => {
    assert.deepEqual(pickerModeOf({ isNote: false, replyWindow: cerradaWhatsapp, templateCount: 2 }), { kind: 'templates' });
  });

  test('sin plantillas, o fuera de WhatsApp con la ventana cerrada, nada, y dice por qué', () => {
    const sinPlantillas = pickerModeOf({ isNote: false, replyWindow: cerradaWhatsapp, templateCount: 0 });
    const telegram = pickerModeOf({ isNote: false, replyWindow: cerradaTelegram, templateCount: 0 });

    assert.equal(sinPlantillas.kind, 'none');
    assert.match(sinPlantillas.kind === 'none' ? sinPlantillas.reason : '', /no approved templates/);
    assert.equal(telegram.kind, 'none');
    assert.match(telegram.kind === 'none' ? telegram.reason : '', /wait for the customer/);
  });

  test('una conversación que ya no está en Chatwoot no ofrece nada, ni en una nota', () => {
    for (const isNote of [false, true]) {
      const modo = pickerModeOf({ isNote, replyWindow: borrada, templateCount: 2 });

      assert.equal(modo.kind, 'none');
      assert.match(modo.kind === 'none' ? modo.reason : '', /no longer in Chatwoot/);
    }
  });
});

describe('pickerItems — lo que lista', () => {
  test('las respuestas rápidas, con su nombre corto y sin la barra', () => {
    const items = pickerItems({ mode: { kind: 'canned' }, term: '', cannedResponses: canned, templates });

    assert.deepEqual(ids(items), ['canned:c1', 'canned:c2']);
    assert.equal(items[0].title, 'saludo');
    assert.equal(items[0].preview, 'Hola, ¿en qué te ayudo?');
  });

  test('las plantillas, con su idioma', () => {
    const items = pickerItems({ mode: { kind: 'templates' }, term: '', cannedResponses: canned, templates });

    assert.deepEqual(ids(items), ['template:t1', 'template:t2']);
    assert.equal(items[0].title, 'payment_received · es');
  });

  test('filtra por nombre y por texto, sin distinguir mayúsculas', () => {
    assert.deepEqual(ids(pickerItems({ mode: { kind: 'canned' }, term: 'DATOS', cannedResponses: canned, templates })), ['canned:c2']);
    assert.deepEqual(ids(pickerItems({ mode: { kind: 'templates' }, term: 'venci', cannedResponses: canned, templates })), ['template:t2']);
    assert.deepEqual(ids(pickerItems({ mode: { kind: 'templates' }, term: 'PAYMENT', cannedResponses: canned, templates })), ['template:t1']);
  });

  test('una plantilla que Twenty no sabe mandar sale apagada, con el motivo', () => {
    const [item] = pickerItems({
      mode: { kind: 'templates' },
      term: '',
      cannedResponses: canned,
      templates: [plantilla({ sendLimitation: 'necesita una imagen en la cabecera' })],
    });

    // Dicho con `t()` (#194): sin catálogo cargado, en su inglés.
    assert.equal(item.kind === 'template' ? item.disabled : null, 'It cannot be sent from Twenty: necesita una imagen en la cabecera.');
    assert.equal(item.preview, 'It cannot be sent from Twenty: necesita una imagen en la cabecera.');
  });

  test('sin modo, nada', () => {
    assert.deepEqual(pickerItems({ mode: { kind: 'none', reason: 'x' }, term: '', cannedResponses: canned, templates }), []);
  });
});

describe('withCanned — la respuesta rápida en el cuadro', () => {
  test('sola si estaba vacío', () => {
    assert.equal(withCanned('', 'Hola'), 'Hola');
    assert.equal(withCanned('  \n', 'Hola'), 'Hola');
  });

  test('debajo de lo escrito, en una línea nueva: no pisa nada', () => {
    assert.equal(withCanned('Buenas', 'Hola'), 'Buenas\nHola');
    assert.equal(withCanned('Buenas\n', 'Hola'), 'Buenas\nHola');
  });
});

describe('mergeFilledValues — lo que se sabe del cliente', () => {
  test('rellena lo vacío', () => {
    assert.deepEqual(mergeFilledValues({}, { customer_name: 'Ana', amount: '10 USD' }), { customer_name: 'Ana', amount: '10 USD' });
  });

  test('nunca pisa lo que el agente ya escribió', () => {
    assert.deepEqual(mergeFilledValues({ customer_name: 'Ana María' }, { customer_name: 'Ana', amount: '10 USD' }), {
      customer_name: 'Ana María',
      amount: '10 USD',
    });
  });

  test('un valor vacío no borra nada', () => {
    assert.deepEqual(mergeFilledValues({ amount: '' }, { amount: '  ' }), { amount: '' });
  });
});
