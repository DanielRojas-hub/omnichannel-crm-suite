import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mirrorMessage } from 'src/logic-functions/handlers/chatwoot-webhook/mirror-message';
import { isUniqueViolation } from 'src/logic-functions/handlers/chatwoot-webhook/mirror-shared';
import type { ChatwootWebhookEvent } from 'src/logic-functions/handlers/chatwoot-webhook/types';

import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// El espejado del mensaje frente a las dos formas de duplicar: una fila
// borrada en suave que la búsqueda no veía (#29) y dos webhooks casi
// simultáneos que crean a la vez (#44).

const mensaje = (parciales: Partial<ChatwootWebhookEvent> = {}): ChatwootWebhookEvent => ({
  event: 'message_created',
  id: 73,
  content: 'hola',
  message_type: 'incoming',
  created_at: '2026-09-09T12:00:00.000Z',
  sender: { id: 9, name: 'Ana', type: 'contact' },
  ...parciales,
});

const fila = (parciales: Record<string, unknown> = {}) => ({
  id: 'msg-1',
  deletedAt: null,
  content: 'hola',
  isPrivate: false,
  isDeleted: false,
  messageType: 'INCOMING',
  contentType: null,
  senderName: 'Ana',
  senderType: 'contact',
  sourceId: null,
  inReplyToId: null,
  externalError: null,
  contentAttributes: null,
  ...parciales,
});

describe('mirrorMessage', () => {
  test('crea cuando no existe, con SENT solo en los salientes', async () => {
    const client = new FakeCoreApiClient();

    const salida = await mirrorMessage(client.asClient(), mensaje(), 'conv-1');

    assert.deepEqual(salida, {
      id: 'createChatMessage-id',
      created: true,
      changed: true,
      deliveryHint: false,
      deleted: false,
    });

    const datos = client.mutationsNamed('createChatMessage')[0].args.data as Record<string, unknown>;

    assert.equal(datos.deliveryStatus, null, 'un entrante no lleva estado de entrega');
    assert.equal(datos.chatwootMessageId, 73);
  });

  test('una fila borrada en el CRM se respeta y se dice', async () => {
    const client = new FakeCoreApiClient({
      chatMessages: connection([fila({ deletedAt: '2026-09-08T00:00:00.000Z' })]),
    });

    const salida = await mirrorMessage(client.asClient(), mensaje({ content: 'editado' }), 'conv-1');

    assert.equal(salida?.deleted, true);
    assert.equal(client.mutations.length, 0, JSON.stringify(client.mutations));
  });

  test('la búsqueda pide también las borradas', async () => {
    const client = new FakeCoreApiClient();

    await mirrorMessage(client.asClient(), mensaje(), 'conv-1');

    const filtro = JSON.stringify(client.queries.find((q) => q.name === 'chatMessages')?.args.filter);

    assert.ok(filtro.includes('NOT_NULL'), filtro);
  });

  test('si otra ejecución creó la fila entre la consulta y la inserción, se relee y se actualiza', async () => {
    let consultas = 0;
    const client = new FakeCoreApiClient({
      chatMessages: () => {
        consultas += 1;

        return connection(consultas === 1 ? [] : [fila({ content: 'lo que puso la otra' })]);
      },
      createChatMessage: () => {
        throw new Error('duplicate key value violates unique constraint');
      },
    });

    const salida = await mirrorMessage(client.asClient(), mensaje({ content: 'hola' }), 'conv-1');

    assert.equal(salida?.id, 'msg-1');
    assert.equal(salida?.created, false);
    assert.equal(client.mutationsNamed('createChatMessage').length, 1);

    const datos = client.mutationsNamed('updateChatMessage')[0]?.args.data as Record<string, unknown>;

    assert.ok(datos, 'toma el camino de «ya existía»');
    assert.equal(datos.content, 'hola');
  });

  test('un message_updated que no cambia nada devuelve changed: false, que es la señal del estado de entrega', async () => {
    const client = new FakeCoreApiClient({ chatMessages: connection([fila()]) });

    const salida = await mirrorMessage(
      client.asClient(),
      mensaje({ event: 'message_updated', content_attributes: {} }),
      'conv-1',
    );

    assert.equal(salida?.changed, false);
    assert.equal(salida?.deliveryHint, false);
    assert.equal(client.mutationsNamed('updateChatMessage').length, 0);
  });

  test('la llegada de un external_error cambia algo Y avisa de que hay que ir a por el estado', async () => {
    const client = new FakeCoreApiClient({ chatMessages: connection([fila()]) });

    const salida = await mirrorMessage(
      client.asClient(),
      mensaje({ event: 'message_updated', content_attributes: { external_error: '63019' } }),
      'conv-1',
    );

    assert.equal(salida?.changed, true);
    assert.equal(salida?.deliveryHint, true);
  });
});

describe('isUniqueViolation — cómo llega el choque con el índice', () => {
  test('por el mensaje del error', () => {
    assert.equal(isUniqueViolation(new Error('duplicate key value violates unique constraint "x"')), true);
    assert.equal(isUniqueViolation(new Error('Record already exists')), true);
  });

  test('con el texto que Twenty v2.39.1 devuelve de verdad', () => {
    // Medido el 2026-09-09 insertando por REST un chatwootMessageId repetido
    // con el índice ya puesto: HTTP 400 y exactamente este mensaje.
    assert.equal(
      isUniqueViolation(
        new Error(
          'A duplicate entry was detected: unique constraint _chatMessage.IDX_UNIQUE_1d7b8d0e90bc5fd715c1bf3ee3c was violated',
        ),
      ),
      true,
    );
  });

  test('por los errores anidados de GraphQL', () => {
    const error = Object.assign(new Error('GraphQL error'), {
      errors: [{ message: 'violates unique constraint' }],
    });

    assert.equal(isUniqueViolation(error), true);
  });

  test('cualquier otra cosa, no', () => {
    assert.equal(isUniqueViolation(new Error('fetch failed')), false);
    assert.equal(isUniqueViolation(null), false);
    assert.equal(isUniqueViolation('texto'), false);
  });
});

// #175: un eco de coexistence —lo que el dueño escribe desde la app de WhatsApp
// Business del teléfono— llega como saliente, marcado con `external_echo` y
// **sin remitente**. Sin etiqueta queda como «un agente sin nombre».

describe('Ecos de coexistence', () => {
  const eco = (parciales: Partial<ChatwootWebhookEvent> = {}): ChatwootWebhookEvent =>
    mensaje({
      message_type: 'outgoing',
      status: 'delivered',
      sender: undefined,
      content_attributes: { external_echo: true },
      ...parciales,
    });

  const datosDe = (client: FakeCoreApiClient) =>
    client.mutationsNamed('createChatMessage')[0].args.data as Record<string, unknown>;

  test('sin remitente en el dato: «desde el móvil» lo dice la bandeja, en el idioma de quien mira (#194)', async () => {
    const client = new FakeCoreApiClient();
    await mirrorMessage(client.asClient(), eco({ sender: { id: 9, name: 'Alguien', type: 'user' } as never }), 'conv-1');

    assert.equal(datosDe(client).senderName, undefined);
    assert.deepEqual(datosDe(client).contentAttributes, { external_echo: true });
  });

  test('sigue siendo saliente: el eco ES una respuesta, y el SLA debe pararse', async () => {
    const client = new FakeCoreApiClient();
    await mirrorMessage(client.asClient(), eco(), 'conv-1');

    assert.equal(datosDe(client).messageType, 'OUTGOING');
  });

  test('el marcador viaja al espejo, para que la interfaz pueda distinguirlo', async () => {
    const client = new FakeCoreApiClient();
    await mirrorMessage(client.asClient(), eco(), 'conv-1');

    assert.deepEqual(datosDe(client).contentAttributes, { external_echo: true });
  });

  test('sin el marcador no se toca nada: el nombre de quien escribe manda', async () => {
    const client = new FakeCoreApiClient();
    await mirrorMessage(
      client.asClient(),
      mensaje({ message_type: 'outgoing', sender: { id: 2, name: 'Twenty Chat', type: 'user' } }),
      'conv-1',
    );

    assert.equal(datosDe(client).senderName, 'Twenty Chat');
  });
});
