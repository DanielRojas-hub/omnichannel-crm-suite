import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { packageNameUpdate } from 'src/logic-functions/handlers/sync-names';
import { createTaskOnce, inSpanish, isMoot } from 'src/logic-functions/handlers/tasks';
import { spanishPackageName, translateData } from 'src/logic-functions/handlers/translate-data';

import { FakeCoreApiClient, connection } from './fake-core-api-client';

// #237: los datos que la app escribía en inglés —«Follow up: Ana», «1 month · $15»— pasan al español.

const usdMicros = (amount: number) => ({ amountMicros: String(amount * 1_000_000), currencyCode: 'USD' });

describe('the titles of before', () => {
  test('an English title of the app is its Spanish one; any other stays', () => {
    assert.equal(inSpanish('Follow up: Ana'), 'Seguimiento: Ana');
    assert.equal(inSpanish('Create employee for Luis'), 'Crear empleado para Luis');
    assert.equal(inSpanish('Refund: 1 month · $15 (abcd1234)'), 'Reembolso: 1 month · $15 (abcd1234)');
    assert.equal(inSpanish('Llamar a Ana'), 'Llamar a Ana');
  });

  test('an open «Follow up» is the same task as the «Seguimiento» the sweep would leave', async () => {
    const client = new FakeCoreApiClient({ taskTargets: connection([{ id: 'tt-1', task: { id: 'task-1', title: 'Follow up: Ana', status: 'TODO' } }]) });

    assert.deepEqual(await createTaskOnce(client.asClient(), { title: 'Seguimiento: Ana', targets: { personId: 'p' } }), {
      ok: true,
      created: false,
      taskId: 'task-1',
    });
  });

  test('a stage task counts in either language', () => {
    assert.equal(isMoot('Seguimiento: Ana', 'QUOTED'), true);
    assert.equal(isMoot('Recuperar: Ana', 'RENEWAL'), false);
    assert.equal(isMoot('Win back: Ana', 'ACTIVE'), true);
    assert.equal(isMoot('Ahora inactivo: Ana', 'INACTIVE'), false);
  });
});

describe('the packages the app named', () => {
  const row = (patch: Record<string, unknown> = {}) => ({
    id: 'pkg-1',
    name: '1 month · $15 · Discount',
    duration: 1,
    durationUnit: 'MONTH',
    bonus: 0,
    price: usdMicros(15),
    priceTier: 'DISCOUNT',
    ...patch,
  });

  test('its English name becomes the Spanish one; a name somebody chose stays', () => {
    assert.equal(spanishPackageName(row()), '1 mes · 15 USD · Descuento');
    assert.equal(spanishPackageName(row({ name: '12 months · $85 + 4 months free', duration: 12, bonus: 4, price: usdMicros(85), priceTier: 'STANDARD' })), '12 meses · 85 USD + 4 meses gratis');
    assert.equal(spanishPackageName(row({ name: '2 hours · Trial', duration: 2, durationUnit: 'HOUR', price: usdMicros(0), priceTier: 'STANDARD' })), '2 horas · Prueba');
    assert.equal(spanishPackageName(row({ name: 'Promo verano' })), null);
    assert.equal(spanishPackageName(row({ name: '1 mes · 15 USD · Descuento' })), null, 'already Spanish');
  });

  test('a package made by hand is named while its name is the app’s', () => {
    const empty = { name: '', duration: null, durationUnit: 'MONTH', bonus: 0, price: null, priceTier: 'STANDARD' };
    const filled = { ...empty, duration: 3, price: usdMicros(40) };

    assert.equal(packageNameUpdate(null, empty), null, 'no duration yet: nothing to name');
    assert.equal(packageNameUpdate(empty, filled), '3 meses · 40 USD');
    assert.equal(packageNameUpdate(filled, { ...filled, name: '3 meses · 40 USD', price: usdMicros(45) }), '3 meses · 45 USD', 'the price moved, and the name with it');
    assert.equal(packageNameUpdate(filled, { ...filled, name: 'Trimestral' }), null, 'a name somebody chose stays');
    assert.equal(packageNameUpdate({ ...filled, name: '3 months · $40' }, { ...filled, name: '3 months · $40' }), '3 meses · 40 USD', 'the English one of before is the app’s too');
    assert.equal(packageNameUpdate(filled, { ...filled, name: '3 meses · 40 USD' }), null, 'nothing changed');
  });
});

describe('translateData', () => {
  test('the open tasks the app left, and the packages it named; nothing else', async () => {
    const client = new FakeCoreApiClient({
      tasks: connection([
        { id: 't-app', title: 'Follow up: Ana', createdBy: { source: 'APPLICATION' } },
        { id: 't-person', title: 'Follow up: Luis', createdBy: { source: 'MANUAL' } },
        { id: 't-done', title: 'Seguimiento: Eva', createdBy: { source: 'APPLICATION' } },
      ]),
      pricePackages: connection([
        { id: 'pkg-app', name: '1 month · $15', duration: 1, durationUnit: 'MONTH', bonus: 0, price: usdMicros(15), priceTier: 'STANDARD' },
        { id: 'pkg-own', name: 'Mensual', duration: 1, durationUnit: 'MONTH', bonus: 0, price: usdMicros(15), priceTier: 'STANDARD' },
      ]),
    });

    assert.deepEqual(await translateData(client.asClient()), { ok: true, tasks: 1, packages: 1 });
    assert.deepEqual(client.mutationsNamed('updateTask').map((m) => m.args), [{ id: 't-app', data: { title: 'Seguimiento: Ana' } }]);
    assert.deepEqual(client.mutationsNamed('updatePricePackage').map((m) => m.args), [{ id: 'pkg-app', data: { name: '1 mes · 15 USD' } }]);
    assert.deepEqual(client.queries[0].args.filter, { status: { in: ['TODO', 'IN_PROGRESS'] } }, 'only open tasks');
  });
});
