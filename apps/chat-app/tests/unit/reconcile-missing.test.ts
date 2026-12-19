import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import {
  type CursorStore,
  reconcileMissingConversations,
} from 'src/logic-functions/handlers/chatwoot/backfill';

import { contexto, fakeChatwoot } from './fake-chatwoot.ts';
import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// #33: el espejo guardaba conversaciones que Chatwoot ya no tiene, y contestarlas
// daba 404 después de escribir la respuesta entera. La pasada pregunta por cada
// una y marca en vez de borrar. Lo que estas pruebas fijan es lo que la hace
// segura: solo un 404 marca, y sin token de administrador no marca nada.

type Fila = { id: string; chatwootConversationId: number; isLive?: boolean | null };

const espejo = (filas: Fila[]) =>
  new FakeCoreApiClient({ chatConversations: connection(filas) });

/** Un cursor en memoria, que apunta lo que se escribe. */
const cursorEn = (inicio = 0) => {
  const escritos: number[] = [];
  const store: CursorStore = {
    read: async () => inicio,
    write: async (value) => {
      escritos.push(value);
    },
  };

  return { store, escritos };
};

/** Chatwoot con el token compartido como administrador de la cuenta 1, y estas respuestas por conversación. */
const chatwootCon = (porConversacion: Record<number, number>, rol = 'administrator') =>
  fakeChatwoot((call) => {
    if (call.path === '/api/v1/profile') return { body: { accounts: [{ id: 1, role: rol }] } };

    const match = call.path.match(/^\/conversations\/(\d+)$/);

    if (match) {
      const status = porConversacion[Number(match[1])] ?? 200;

      return { status, body: status === 200 ? { id: Number(match[1]) } : { error: 'x' } };
    }

    return undefined;
  });

const marcas = (client: FakeCoreApiClient) =>
  client
    .mutationsNamed('updateChatConversation')
    .map((entry) => [entry.args.id, (entry.args.data as { isLive?: boolean }).isLive]);

afterEach(() => mock.restoreAll());

describe('reconcileMissingConversations', () => {
  test('sin token de administrador no pregunta ni marca nada', async () => {
    const calls = chatwootCon({ 1: 404 }, 'agent');
    const client = espejo([{ id: 'c1', chatwootConversationId: 1 }]);

    const result = await reconcileMissingConversations(contexto(), client.asClient(), new Set(), cursorEn().store);

    assert.match(result.skipped ?? '', /no es administrador/);
    assert.equal(calls.filter((call) => call.path.startsWith('/conversations')).length, 0);
    assert.equal(client.mutations.length, 0);
  });

  test('una que no salió en el listado pero sigue viva no se toca', async () => {
    chatwootCon({ 1: 200 });
    const client = espejo([{ id: 'c1', chatwootConversationId: 1, isLive: true }]);

    const result = await reconcileMissingConversations(contexto(), client.asClient(), new Set(), cursorEn().store);

    assert.equal(result.confirmed, 1);
    assert.equal(client.mutations.length, 0, 'nada que escribir en una fila que está bien');
  });

  test('solo un 404 la marca; un 500 la deja como estaba', async () => {
    chatwootCon({ 1: 404, 2: 500 });
    const client = espejo([
      { id: 'c1', chatwootConversationId: 1, isLive: true },
      { id: 'c2', chatwootConversationId: 2, isLive: true },
    ]);

    const result = await reconcileMissingConversations(contexto(), client.asClient(), new Set(), cursorEn().store);

    assert.deepEqual(marcas(client), [['c1', false]]);
    assert.equal(result.gone, 1);
    assert.equal(result.confirmFailed, 1);
  });

  test('una ya marcada que sigue sin estar no se reescribe', async () => {
    chatwootCon({ 1: 404 });
    const client = espejo([{ id: 'c1', chatwootConversationId: 1, isLive: false }]);

    const result = await reconcileMissingConversations(contexto(), client.asClient(), new Set(), cursorEn().store);

    assert.equal(result.gone, 0);
    assert.equal(client.mutations.length, 0);
  });

  test('una marcada que Chatwoot sí tiene se recupera', async () => {
    chatwootCon({ 1: 200 });
    const client = espejo([{ id: 'c1', chatwootConversationId: 1, isLive: false }]);

    const result = await reconcileMissingConversations(contexto(), client.asClient(), new Set(), cursorEn().store);

    assert.deepEqual(marcas(client), [['c1', true]]);
    assert.equal(result.restored, 1);
  });

  test('las que el listado ya trajo vivas no se preguntan otra vez', async () => {
    const calls = chatwootCon({ 1: 404 });
    const client = espejo([{ id: 'c1', chatwootConversationId: 1, isLive: true }]);

    await reconcileMissingConversations(contexto(), client.asClient(), new Set([1]), cursorEn().store);

    assert.equal(calls.filter((call) => call.path.startsWith('/conversations')).length, 0);
    assert.equal(client.mutations.length, 0);
  });

  test('con una página llena el cursor sigue desde la última; con una corta vuelve a empezar', async () => {
    chatwootCon({});
    const llena = Array.from({ length: 25 }, (_, index) => ({ id: `c${index + 1}`, chatwootConversationId: index + 1 }));

    const primera = cursorEn();
    await reconcileMissingConversations(contexto(), espejo(llena).asClient(), new Set(), primera.store);
    assert.deepEqual(primera.escritos, [25]);

    const segunda = cursorEn(25);
    await reconcileMissingConversations(
      contexto(),
      espejo([{ id: 'c26', chatwootConversationId: 26 }]).asClient(),
      new Set(),
      segunda.store,
    );
    assert.deepEqual(segunda.escritos, [0]);
  });
});
