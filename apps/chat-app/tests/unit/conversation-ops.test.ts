import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { askAiPrompt, pickPageLayoutId, pickTabId } from 'src/ui/conversation-ops';
import type { Message } from 'src/ui/chat-types';

const message = (patch: Partial<Message>): Message =>
  ({ id: 'm', content: 'hola', messageType: 'INCOMING', isPrivate: false, isDeleted: false, senderName: null, ...patch }) as Message;

describe('askAiPrompt — lo que queda escrito en el asistente', () => {
  test('sin borrados ni vacíos, con quién habló', () => {
    const text = askAiPrompt('summary', 7, [
      message({ content: 'quiero renovar', senderName: 'Sofía' }),
      message({ content: '', messageType: 'OUTGOING' }),
      message({ content: 'borrado', isDeleted: true }),
      message({ content: 'listo, pagá por Zelle', messageType: 'OUTGOING', senderName: 'Ana' }),
      message({ content: 'ojo con el pago', isPrivate: true }),
      message({ content: 'Daniel Rojas set the priority to high', messageType: 'ACTIVITY' }),
    ], []);

    assert.match(text, /^Summarize this support conversation/);
    assert.match(text, /Conversation #7:\nCustomer \(Sofía\): quiero renovar\nAgent \(Ana\): listo, pagá por Zelle\nInternal note: ojo con el pago$/);
    assert.equal(text.includes('borrado'), false);
    assert.equal(text.includes('set the priority'), false, 'la actividad de Chatwoot no es conversación');
  });

  test('solo los últimos treinta, y las etiquetas salen del catálogo', () => {
    const many = Array.from({ length: 40 }, (_, index) => message({ content: `m${index}` }));
    const text = askAiPrompt('labels', null, many, ['vip', 'pago']);

    assert.match(text, /choosing only among these: vip, pago\./);
    assert.equal(text.includes('m9\n'), false);
    assert.equal(text.includes('Customer: m10'), true);
  });

  test('la respuesta se pide como borrador, nunca enviada', () => {
    assert.match(askAiPrompt('reply', 3, [], []), /Do not send it/);
  });
});

describe('pickTabId — el UUID de la pestaña, no su universalIdentifier', () => {
  const layouts = [
    { universalIdentifier: 'otro', tabs: [{ id: 'x', universalIdentifier: 'adjuntar' }] },
    { universalIdentifier: 'conv', tabs: [{ id: 'uuid-ficha', universalIdentifier: 'ficha' }, { id: 'uuid-adjuntar', universalIdentifier: 'adjuntar' }] },
  ];

  test('busca dentro del layout pedido', () => {
    assert.equal(pickTabId(layouts, 'conv', 'adjuntar'), 'uuid-adjuntar');
  });

  test('null si falta el layout o la pestaña', () => {
    assert.equal(pickTabId(layouts, 'nada', 'adjuntar'), null);
    assert.equal(pickTabId(layouts, 'conv', 'nada'), null);
    assert.equal(pickTabId([], 'conv', 'adjuntar'), null);
  });
});

describe('pickPageLayoutId — el UUID de la página, para navegar a ella (#12)', () => {
  const layouts = [
    { id: 'uuid-otra', universalIdentifier: 'otra' },
    { id: 'uuid-bandeja', universalIdentifier: 'bandeja' },
  ];

  test('el id del layout pedido, no su universalIdentifier', () => {
    assert.equal(pickPageLayoutId(layouts, 'bandeja'), 'uuid-bandeja');
  });

  test('null si no está, o si viene sin id', () => {
    assert.equal(pickPageLayoutId(layouts, 'nada'), null);
    assert.equal(pickPageLayoutId([{ universalIdentifier: 'bandeja' }], 'bandeja'), null);
    assert.equal(pickPageLayoutId([], 'bandeja'), null);
  });
});
