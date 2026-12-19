import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import { pushCannedCreated, reconcileCannedResponses } from 'src/logic-functions/handlers/chatwoot/canned';

import { contexto, fakeChatwoot } from './fake-chatwoot.ts';
import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// #82: dos cosas del alta de respuestas rápidas en Chatwoot.
//
// Crear desde la lista escribe primero el atajo y el texto después, así que la
// fila a medio escribir marcaba un error que no lo era. Y un alta que Chatwoot
// rechazaba —caído, o con un atajo repetido— se quedaba solo en Twenty para
// siempre, porque el barrido solo traía de Chatwoot y nunca subía.

type Fila = {
  id: string;
  shortCode: string | null;
  content: string | null;
  chatwootCannedResponseId: number | null;
  deletedAt?: string | null;
};

/** El CRM con estas filas. `loadRow` pide una por id; el barrido las pide todas. */
const crm = (filas: Fila[]) =>
  new FakeCoreApiClient({
    chatCannedResponses: (selection: Record<string, unknown>) => {
      const id = (selection.__args as { filter?: { id?: { eq?: string } } } | undefined)?.filter?.id?.eq;

      return connection(id ? filas.filter((fila) => fila.id === id) : filas);
    },
  });

const escritoEn = (client: FakeCoreApiClient, id: string) =>
  client
    .mutationsNamed('updateChatCannedResponse')
    .filter((entry) => entry.args.id === id)
    .map((entry) => entry.args.data as Record<string, unknown>);

afterEach(() => mock.restoreAll());

describe('pushCannedCreated — el alta desde la lista', () => {
  test('una fila recién creada y todavía sin texto no es un error', async () => {
    const calls = fakeChatwoot(() => undefined);
    const client = crm([{ id: 'r1', shortCode: 'saludo', content: null, chatwootCannedResponseId: null }]);

    const result = await pushCannedCreated(contexto(), 'r1', client.asClient());

    assert.equal(result.ok, true);
    assert.equal('skipped' in result, true);
    assert.equal(client.mutations.length, 0, 'ni syncError ni nada: sin id y sin error ya es «pendiente»');
    assert.equal(calls.length, 0, 'no se llama a Chatwoot con media respuesta');
  });
});

describe('reconcileCannedResponses — lo que nunca llegó a Chatwoot', () => {
  test('una fila completa que nunca subió se sube en el barrido, y no se borra en la misma vuelta', async () => {
    const calls = fakeChatwoot((call) => {
      if (call.method === 'GET' && call.path === '/canned_responses') return { body: [] };
      if (call.method === 'POST' && call.path === '/canned_responses') return { body: { id: 12 } };

      return undefined;
    });
    const client = crm([{ id: 'r1', shortCode: 'saludo', content: 'Hola, ¿en qué te ayudo?', chatwootCannedResponseId: null }]);

    const result = await reconcileCannedResponses(contexto(), client.asClient());

    assert.equal(result.pushed, 1);
    assert.equal(result.failed, 0);
    assert.deepEqual(calls.find((call) => call.method === 'POST')?.body, {
      canned_response: { short_code: 'saludo', content: 'Hola, ¿en qué te ayudo?' },
    });
    assert.equal(escritoEn(client, 'r1')[0]?.chatwootCannedResponseId, 12);
    assert.equal(client.mutationsNamed('deleteChatCannedResponse').length, 0);
  });

  test('si el atajo ya existe en Chatwoot con el mismo texto, se adopta su id en vez de chocar', async () => {
    const calls = fakeChatwoot((call) =>
      call.method === 'GET' && call.path === '/canned_responses'
        ? { body: [{ id: 5, short_code: 'saludo', content: 'Hola, ¿en qué te ayudo?' }] }
        : undefined,
    );
    const client = crm([{ id: 'r1', shortCode: 'saludo', content: 'Hola, ¿en qué te ayudo?', chatwootCannedResponseId: null }]);

    const result = await reconcileCannedResponses(contexto(), client.asClient());

    assert.equal(result.pushed, 1);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0, 'un POST aquí sería un 422 seguro');
    assert.equal(escritoEn(client, 'r1')[0]?.chatwootCannedResponseId, 5);
  });

  test('con el mismo atajo y otro texto, el error se lo explica al agente y no se reintenta el 422', async () => {
    const calls = fakeChatwoot((call) =>
      call.method === 'GET' && call.path === '/canned_responses'
        ? { body: [{ id: 5, short_code: 'saludo', content: 'Buenas' }] }
        : undefined,
    );
    const client = crm([{ id: 'r1', shortCode: 'saludo', content: 'Hola, ¿en qué te ayudo?', chatwootCannedResponseId: null }]);

    const result = await reconcileCannedResponses(contexto(), client.asClient());

    assert.equal(result.failed, 1);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
    assert.match(String(escritoEn(client, 'r1')[0]?.syncError), /ya existe en Chatwoot con otro texto/);
    assert.equal(escritoEn(client, 'r1')[0]?.chatwootCannedResponseId, undefined, 'no se adopta lo que no es igual');
  });

  test('una fila a medio escribir no se sube ni cuenta como fallo', async () => {
    const calls = fakeChatwoot((call) => (call.path === '/canned_responses' ? { body: [] } : undefined));
    const client = crm([{ id: 'r1', shortCode: 'saludo', content: '   ', chatwootCannedResponseId: null }]);

    const result = await reconcileCannedResponses(contexto(), client.asClient());

    assert.deepEqual([result.pushed, result.failed], [0, 0]);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
  });

  test('lo que Chatwoot rechaza de verdad sí deja el error a la vista', async () => {
    fakeChatwoot((call) => {
      if (call.method === 'GET' && call.path === '/canned_responses') return { body: [] };
      if (call.method === 'POST') return { status: 500, body: { error: 'caído' } };

      return undefined;
    });
    const client = crm([{ id: 'r1', shortCode: 'saludo', content: 'Hola', chatwootCannedResponseId: null }]);

    const result = await reconcileCannedResponses(contexto(), client.asClient());

    assert.equal(result.failed, 1);
    assert.match(String(escritoEn(client, 'r1')[0]?.syncError), /caído/);
  });

  test('una fila borrada en el CRM no se sube', async () => {
    const calls = fakeChatwoot((call) => (call.path === '/canned_responses' ? { body: [] } : undefined));
    const client = crm([
      { id: 'r1', shortCode: 'saludo', content: 'Hola', chatwootCannedResponseId: null, deletedAt: '2026-09-12T00:00:00Z' },
    ]);

    const result = await reconcileCannedResponses(contexto(), client.asClient());

    assert.equal(result.pushed, 0);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
  });
});
