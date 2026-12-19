import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { syncLabelCatalog } from 'src/logic-functions/handlers/chatwoot/reconcile';

import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// El catálogo de etiquetas, al día con Chatwoot: lo que se borra allí se apaga
// aquí, y deja de salir en la tabla «Disponibles». Apagar, no borrar: las
// conversaciones viejas siguen llevando el nombre.

const label = (patch: Record<string, unknown> = {}) => ({
  id: 'label-1',
  deletedAt: null,
  chatwootLabelId: 1,
  title: 'cotizado',
  color: '#1f93ff',
  description: 'Ya se le mandó el precio',
  isActive: true,
  ...patch,
});

const dataOf = (client: FakeCoreApiClient) =>
  client.mutationsNamed('updateChatLabel').map((entry) => [entry.args.id, entry.args.data]);

describe('syncLabelCatalog', () => {
  test('una etiqueta que ya no está en Chatwoot se apaga, no se borra', async () => {
    const client = new FakeCoreApiClient({
      chatLabels: connection([label(), label({ id: 'label-2', chatwootLabelId: 2, title: 'perdido' })]),
    });

    const result = await syncLabelCatalog(client.asClient(), [{ id: 1, title: 'cotizado', color: '#1f93ff', description: 'Ya se le mandó el precio' }]);

    assert.equal(result.deactivated, 1);
    assert.deepEqual(dataOf(client), [['label-2', { isActive: false }]]);
    assert.equal(client.mutations.some((entry) => /^(delete|destroy)/.test(entry.name)), false);
  });

  test('una que vuelve a aparecer se enciende sola', async () => {
    const client = new FakeCoreApiClient({ chatLabels: connection([label({ isActive: false })]) });

    await syncLabelCatalog(client.asClient(), [{ id: 1, title: 'cotizado', color: '#1f93ff', description: 'Ya se le mandó el precio' }]);

    assert.deepEqual(dataOf(client), [['label-1', { isActive: true }]]);
  });

  test('una respuesta vacía no apaga nada: es más probable un fallo que borrar todo el catálogo', async () => {
    const client = new FakeCoreApiClient({ chatLabels: connection([label()]) });

    const result = await syncLabelCatalog(client.asClient(), []);

    assert.equal(result.deactivated, 0);
    assert.equal(client.mutations.length, 0);
  });

  test('una borrada en el CRM se respeta: ni se enciende ni se apaga ni se recrea (#29)', async () => {
    const client = new FakeCoreApiClient({
      chatLabels: connection([label({ deletedAt: '2026-09-20T00:00:00.000Z', isActive: false }), label({ id: 'label-2', chatwootLabelId: 2 })]),
    });

    await syncLabelCatalog(client.asClient(), [{ id: 1, title: 'cotizado' }, { id: 2, title: 'cotizado' }]);

    assert.equal(client.mutationsNamed('createChatLabel').length, 0);
    assert.equal(dataOf(client).some(([id]) => id === 'label-1'), false);
  });

  test('una nueva nace activa', async () => {
    const client = new FakeCoreApiClient({ chatLabels: connection([]) });

    await syncLabelCatalog(client.asClient(), [{ id: 3, title: 'prueba', color: '#ff0000' }]);

    const [created] = client.mutationsNamed('createChatLabel');

    assert.deepEqual(created.args.data, { chatwootLabelId: 3, title: 'prueba', color: '#ff0000', description: null, isActive: true });
  });

  test('sin cambios no escribe', async () => {
    const client = new FakeCoreApiClient({ chatLabels: connection([label()]) });

    await syncLabelCatalog(client.asClient(), [{ id: 1, title: 'cotizado', color: '#1f93ff', description: 'Ya se le mandó el precio' }]);

    assert.equal(client.mutations.length, 0);
  });
});
