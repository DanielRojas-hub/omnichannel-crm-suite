import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import { addPrivateNote, sendMessage } from 'src/logic-functions/handlers/chatwoot/operations';
import { recordWindowClosed } from 'src/logic-functions/handlers/chatwoot/reply-window';
import { WINDOW_CLOSED_CODE } from 'src/shared/channel';

import { contexto, fakeChatwoot } from './fake-chatwoot.ts';
import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// La ventana de respuesta se le pregunta a Chatwoot antes de responder, porque
// el espejo no se entera de cuándo caduca. Y si está cerrada, se apunta.

/** Chatwoot con la conversación 6: el GET dice `can_reply`, el POST crea el mensaje 700. */
const conVentana = (canReply: boolean | undefined, getStatus = 200) =>
  fakeChatwoot((call) => {
    if (call.method === 'GET') {
      return getStatus === 200
        ? { body: { id: 6, inbox_id: 3, can_reply: canReply } }
        : { status: getStatus, body: { error: 'boom' } };
    }

    return { body: { id: 700 } };
  });

afterEach(() => mock.restoreAll());

describe('sendMessage — la ventana se pregunta antes de responder', () => {
  test('cerrada: no se postea nada y vuelve el código', async () => {
    const calls = conVentana(false);
    const result = await sendMessage(contexto(), { conversationId: 6, content: 'hola' });

    assert.equal(result.ok, false);
    assert.equal((result as { code?: string }).code, WINDOW_CLOSED_CODE);
    assert.match((result as { error?: string }).error ?? '', /reply window is closed/);
    assert.deepEqual(calls.map((call) => `${call.method} ${call.path}`), ['GET /conversations/6']);
  });

  test('abierta: un solo POST, con el texto recortado', async () => {
    const calls = conVentana(true);
    const result = await sendMessage(contexto(), { conversationId: 6, content: '  hola  ' });

    assert.equal(result.ok, true);
    assert.deepEqual(
      calls.map((call) => `${call.method} ${call.path}`),
      ['GET /conversations/6', 'POST /conversations/6/messages'],
    );
    assert.deepEqual(calls[1].body, { content: 'hola', message_type: 'outgoing', private: false });
  });

  test('una nota interna no sale del CRM: ni siquiera pregunta', async () => {
    const calls = conVentana(false);
    const result = await sendMessage(contexto(), { conversationId: 6, content: 'para el equipo', isPrivate: true });

    assert.equal(result.ok, true);
    assert.deepEqual(calls.map((call) => call.method), ['POST']);
  });

  test('si la pregunta falla se envía igual: Chatwoot sigue frenando lo suyo', async () => {
    const calls = conVentana(undefined, 500);
    const result = await sendMessage(contexto(), { conversationId: 6, content: 'hola' });

    assert.equal(result.ok, true);
    assert.deepEqual(calls.map((call) => call.method), ['GET', 'POST']);
  });

  test('un rechazo de Chatwoot llega con su motivo, no como «No se pudo enviar»', async () => {
    fakeChatwoot((call) =>
      call.method === 'GET'
        ? { body: { can_reply: true } }
        : { status: 422, body: { error: 'Contenido no válido' } },
    );

    const result = await sendMessage(contexto(), { conversationId: 6, content: 'hola' });

    assert.equal(result.ok, false);
    assert.equal((result as { error?: string }).error, 'Chatwoot refused the message: Contenido no válido');
    // La bandeja lo dice por su código, con el motivo de Chatwoot (#194).
    assert.equal((result as { code?: string }).code, 'CHATWOOT_REJECTED');
    assert.deepEqual((result as { params?: Record<string, string> }).params, { reason: 'Contenido no válido' });
  });
});

describe('recordWindowClosed', () => {
  test('apunta canReply=false en la fila de esa conversación', async () => {
    const client = new FakeCoreApiClient({
      chatConversations: connection([{ id: 'conv-6', canReply: true }]),
    });

    assert.equal(await recordWindowClosed(client.asClient(), 6), true);
    assert.deepEqual(client.queries[0].args.filter, { chatwootConversationId: { eq: 6 } });
    assert.deepEqual(
      client.mutationsNamed('updateChatConversation').map((mutation) => mutation.args),
      [{ id: 'conv-6', data: { canReply: false } }],
    );
  });

  test('no escribe si ya estaba cerrada: sería una entrada vacía en el timeline', async () => {
    const client = new FakeCoreApiClient({
      chatConversations: connection([{ id: 'conv-6', canReply: false }]),
    });

    assert.equal(await recordWindowClosed(client.asClient(), 6), false);
    assert.equal(client.mutations.length, 0);
  });

  test('ni si no hay fila', async () => {
    const client = new FakeCoreApiClient();

    assert.equal(await recordWindowClosed(client.asClient(), 6), false);
    assert.equal(client.mutations.length, 0);
  });
});

// #293: responder citando. La cita viaja en `content_attributes.in_reply_to`,
// que es lo que lee `MessageBuilder`; sin cita, el cuerpo es exactamente el de
// antes.
describe('sendMessage — citar un mensaje', () => {
  test('la cita viaja en content_attributes', async () => {
    const calls = conVentana(true);
    const result = await sendMessage(contexto(), { conversationId: 6, content: 'claro', inReplyTo: 41 });

    assert.equal(result.ok, true);
    assert.deepEqual(calls[1].body, {
      content: 'claro',
      message_type: 'outgoing',
      private: false,
      content_attributes: { in_reply_to: 41 },
    });
  });

  test('sin cita, o con null, el cuerpo de siempre', async () => {
    const calls = conVentana(true);

    await sendMessage(contexto(), { conversationId: 6, content: 'hola', inReplyTo: null });

    assert.deepEqual(calls[1].body, { content: 'hola', message_type: 'outgoing', private: false });
  });

  test('una cita que no es un id no manda nada', async () => {
    for (const inReplyTo of [0, -3, 2.5, '41', {}]) {
      const calls = conVentana(true);
      const result = await sendMessage(contexto(), { conversationId: 6, content: 'hola', inReplyTo });

      assert.equal(result.ok, false);
      assert.equal((result as { code?: string }).code, 'INVALID_REQUEST');
      assert.deepEqual(calls, [], `con ${JSON.stringify(inReplyTo)} no debería llamar a Chatwoot`);
      mock.restoreAll();
    }
  });

  test('una nota interna también cita, y sigue sin preguntar por la ventana', async () => {
    const calls = conVentana(false);
    const result = await addPrivateNote(contexto(), { conversationId: 6, note: 'ojo con esto', inReplyTo: 41 });

    assert.equal(result.ok, true);
    assert.deepEqual(calls.map((call) => call.method), ['POST']);
    assert.deepEqual(calls[0].body, {
      content: 'ojo con esto',
      message_type: 'outgoing',
      private: true,
      content_attributes: { in_reply_to: 41 },
    });
  });
});
