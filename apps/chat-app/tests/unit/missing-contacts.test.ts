import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import type { CursorStore } from 'src/logic-functions/handlers/chatwoot/backfill';
import { reconcileMissingContacts } from 'src/logic-functions/handlers/chatwoot/missing-contacts';

import { contexto, fakeChatwoot } from './fake-chatwoot.ts';
import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// #63: los contactos que Chatwoot ya no tiene se quedaban en el espejo para
// siempre. La pasada pregunta por cada uno y marca en vez de borrar; solo un 404
// del contacto concreto lo da por perdido.

type Fila = { id: string; chatwootContactId: number; isLive?: boolean | null };

const espejo = (filas: Fila[]) => new FakeCoreApiClient({ chatContacts: connection(filas) });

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

/** Chatwoot que contesta a cada `/contacts/{id}` con el estado que diga la prueba (200 por defecto). */
const chatwootCon = (porContacto: Record<number, number>) =>
  fakeChatwoot((call) => {
    const match = call.path.match(/^\/contacts\/(\d+)$/);

    if (!match) return undefined;

    const status = porContacto[Number(match[1])] ?? 200;

    return { status, body: status === 200 ? { payload: { id: Number(match[1]) } } : { error: 'x' } };
  });

const marcas = (client: FakeCoreApiClient) =>
  client
    .mutationsNamed('updateChatContact')
    .map((entry) => [entry.args.id, (entry.args.data as { isLive?: boolean }).isLive]);

afterEach(() => mock.restoreAll());

describe('reconcileMissingContacts', () => {
  test('un contacto que sigue en Chatwoot no se toca', async () => {
    chatwootCon({ 1: 200 });
    const client = espejo([{ id: 'k1', chatwootContactId: 1, isLive: true }]);

    const result = await reconcileMissingContacts(contexto(), client.asClient(), cursorEn().store);

    assert.equal(result.confirmed, 1);
    assert.equal(client.mutations.length, 0);
  });

  test('solo un 404 lo marca; un 500 y un 401 lo dejan como estaba', async () => {
    chatwootCon({ 3: 404, 4: 500, 5: 401 });
    const client = espejo([
      { id: 'k3', chatwootContactId: 3, isLive: true },
      { id: 'k4', chatwootContactId: 4, isLive: true },
      { id: 'k5', chatwootContactId: 5, isLive: true },
    ]);

    const result = await reconcileMissingContacts(contexto(), client.asClient(), cursorEn().store);

    assert.deepEqual(marcas(client), [['k3', false]]);
    assert.deepEqual([result.gone, result.confirmFailed], [1, 2]);
  });

  test('uno ya marcado que sigue sin estar no se reescribe', async () => {
    chatwootCon({ 3: 404 });
    const client = espejo([{ id: 'k3', chatwootContactId: 3, isLive: false }]);

    const result = await reconcileMissingContacts(contexto(), client.asClient(), cursorEn().store);

    assert.equal(result.gone, 0);
    assert.equal(client.mutations.length, 0);
  });

  test('uno marcado que Chatwoot sí tiene se recupera', async () => {
    chatwootCon({ 3: 200 });
    const client = espejo([{ id: 'k3', chatwootContactId: 3, isLive: false }]);

    const result = await reconcileMissingContacts(contexto(), client.asClient(), cursorEn().store);

    assert.deepEqual(marcas(client), [['k3', true]]);
    assert.equal(result.restored, 1);
  });

  test('con una página llena el cursor sigue desde el último; con una corta vuelve a empezar', async () => {
    chatwootCon({});
    const llena = Array.from({ length: 25 }, (_, index) => ({ id: `k${index + 1}`, chatwootContactId: index + 1 }));

    const primera = cursorEn();
    await reconcileMissingContacts(contexto(), espejo(llena).asClient(), primera.store);
    assert.deepEqual(primera.escritos, [25]);

    const segunda = cursorEn(25);
    await reconcileMissingContacts(contexto(), espejo([{ id: 'k26', chatwootContactId: 26 }]).asClient(), segunda.store);
    assert.deepEqual(segunda.escritos, [0]);
  });
});
