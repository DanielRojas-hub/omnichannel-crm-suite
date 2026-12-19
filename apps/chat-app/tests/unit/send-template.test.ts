import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import { sendConversationTemplate } from 'src/logic-functions/handlers/chatwoot/outbound';

import { contexto, fakeChatwoot } from './fake-chatwoot.ts';
import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// El `/` de la bandeja. Todo lo que puede fallar se tiene que comprobar antes de
// llamar a Chatwoot: después, el fallo llega tarde, o no llega —una variable que
// falta la rellena Twilio con su ejemplo— y el envío ya está cobrado.

/** `payment_received`, la plantilla Twilio de la bandeja local, tal como la devuelve el espejo. */
const plantilla = (parciales: Record<string, unknown> = {}) => ({
  id: 'tpl-1',
  name: 'payment_received',
  language: 'es',
  category: 'utility',
  status: 'APPROVED',
  parameterFormat: 'POSITIONAL',
  provider: 'TWILIO',
  bodyText: 'Hola {{customer_name}}, hemos recibido tu pago de ${{amount}} para el servicio {{service_name}}.',
  variableNames: ['customer_name', 'amount', 'service_name'],
  sendLimitation: '',
  chatInbox: { chatwootInboxId: 3 },
  ...parciales,
});

const espejo = (fila: Record<string, unknown> | null) =>
  new FakeCoreApiClient({ chatWhatsappTemplates: connection(fila ? [fila] : []) }).asClient();

const valores = { customer_name: 'Ana QA', amount: '40', service_name: 'ENLINEA IPTV' };

const TEXTO = 'Hola Ana QA, hemos recibido tu pago de $40 para el servicio ENLINEA IPTV.';

/** Chatwoot con la conversación 6 en esa bandeja, y el POST del mensaje contestando con su id. */
const chatwootCon = (inboxId = 3) =>
  fakeChatwoot((call) => {
    if (call.method === 'GET' && call.path === '/conversations/6') {
      return { body: { id: 6, inbox_id: inboxId, can_reply: false } };
    }

    if (call.method === 'POST' && call.path === '/conversations/6/messages') return { body: { id: 501 } };

    return undefined;
  });

const enviar = (fila: Record<string, unknown> | null, values: unknown = valores) =>
  sendConversationTemplate(contexto(), espejo(fila), { conversationId: 6, templateId: 'tpl-1', values });

const errorDe = (result: { ok: boolean }) => (result as { error?: string }).error ?? '';
/** El código con el que la bandeja lo dice en el idioma de quien mira (#194). */
const codigoDe = (result: { ok: boolean }) => (result as { code?: string }).code;

afterEach(() => mock.restoreAll());

describe('sendConversationTemplate', () => {
  test('mira la conversación y manda la plantilla, con los parámetros planos de Twilio', async () => {
    const calls = chatwootCon();
    const result = await enviar(plantilla());

    assert.equal(result.ok, true);
    assert.deepEqual(
      calls.map((call) => `${call.method} ${call.path}`),
      ['GET /conversations/6', 'POST /conversations/6/messages'],
    );
    assert.deepEqual(calls[1].body, {
      content: TEXTO,
      message_type: 'outgoing',
      template_params: {
        name: 'payment_received',
        language: 'es',
        category: 'utility',
        content_mode: 'rendered',
        processed_params: valores,
      },
    });
    // El id es con lo que la bandeja casa el eco de su burbuja optimista.
    assert.equal((result as { data?: { id?: number } }).data?.id, 501);
    assert.equal((result as { content?: string }).content, TEXTO);
  });

  test('una plantilla de otra bandeja no se manda', async () => {
    const calls = chatwootCon(4);
    const result = await enviar(plantilla());

    assert.equal(result.ok, false);
    assert.equal(codigoDe(result), 'TEMPLATE_OTHER_INBOX');
    assert.deepEqual(calls.map((call) => call.method), ['GET']);
  });

  test('una que Twenty no sabe mandar no llega ni a preguntar', async () => {
    const calls = chatwootCon();
    const result = await enviar(plantilla({ sendLimitation: 'necesita una imagen en la cabecera' }));

    assert.equal(result.ok, false);
    assert.equal(codigoDe(result), 'TEMPLATE_LIMITED');
    assert.deepEqual((result as { params?: Record<string, string> }).params, { limitation: 'necesita una imagen en la cabecera' });
    assert.equal(calls.length, 0);
  });

  test('una retirada tampoco', async () => {
    const calls = chatwootCon();
    const result = await enviar(plantilla({ status: 'REMOVED' }));

    assert.equal(codigoDe(result), 'TEMPLATE_NOT_APPROVED');
    assert.equal(calls.length, 0);
  });

  test('si la plantilla cambió desde que se eligió, no se adivina dónde va cada valor', async () => {
    const calls = chatwootCon();
    const renombrada = await enviar(plantilla(), { customer_name: 'Ana', amount: '40', servicio: 'X' });
    const conUnaMas = await enviar(plantilla(), { ...valores, extra: 'Y' });

    assert.equal(codigoDe(renombrada), 'TEMPLATE_CHANGED');
    assert.equal(codigoDe(conUnaMas), 'TEMPLATE_CHANGED');
    assert.equal(calls.length, 0);
  });

  test('un valor vacío o con Liquid no sale', async () => {
    const calls = chatwootCon();
    const vacio = await enviar(plantilla(), { ...valores, amount: '   ' });
    const liquid = await enviar(plantilla(), { ...valores, customer_name: '{{contact.name}}' });

    assert.equal(codigoDe(vacio), 'TEMPLATE_VALUES_MISSING');
    assert.deepEqual((vacio as { params?: Record<string, string> }).params, { names: '{{amount}}' });
    assert.equal(codigoDe(liquid), 'TEMPLATE_VALUE_LIQUID');
    assert.equal(calls.length, 0);
  });

  test('lo que rechaza Chatwoot se dice con su motivo', async () => {
    fakeChatwoot((call) =>
      call.method === 'GET'
        ? { body: { id: 6, inbox_id: 3 } }
        : { status: 422, body: { error: 'Template not found' } },
    );

    const result = await enviar(plantilla());

    assert.equal(errorDe(result), 'Chatwoot refused the template: Template not found');
    assert.equal(codigoDe(result), 'CHATWOOT_REJECTED');
  });

  test('una conversación que Chatwoot no encuentra', async () => {
    const calls = fakeChatwoot(() => undefined);
    const result = await enviar(plantilla());

    assert.match(errorDe(result), /did not find conversation 6/);
    assert.equal(codigoDe(result), 'NOT_FOUND');
    assert.deepEqual(calls.map((call) => call.method), ['GET']);
  });

  test('una plantilla que ya no está en el espejo', async () => {
    const calls = chatwootCon();
    const result = await enviar(null);

    assert.equal(codigoDe(result), 'TEMPLATE_GONE');
    assert.equal(calls.length, 0);
  });
});
