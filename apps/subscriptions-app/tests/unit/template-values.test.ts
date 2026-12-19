import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  type CustomerFacts,
  fillByMeaning,
  knownValuesOf,
  loadCustomerFacts,
  meaningOf,
  positionalOrder,
} from 'src/logic-functions/handlers/template-values';

import { FakeCoreApiClient, connection } from './fake-core-api-client';

// Los valores de una plantilla para la bandeja de Chat (2026-09-26): lo que el
// agente ve ya puesto al elegir una plantilla aprobada, y puede corregir antes
// de enviar. Nada de esto envía nada.

const usd = (amount: number) => ({ amountMicros: amount * 1_000_000, currencyCode: 'USD' });
const NOW = new Date('2026-09-26T12:00:00.000Z');

describe('meaningOf', () => {
  test('en inglés o en español, con o sin guiones bajos ni acentos', () => {
    assert.equal(meaningOf('customer_name'), 'customer');
    assert.equal(meaningOf('Nombre'), 'customer');
    assert.equal(meaningOf('monto'), 'amount');
    assert.equal(meaningOf('fechaVencimiento'), 'expiresOn');
    assert.equal(meaningOf('días'), 'daysLeft');
  });

  test('un número o un nombre que nadie adivinaría no significan nada', () => {
    assert.equal(meaningOf('1'), null);
    assert.equal(meaningOf('whatever'), null);
  });
});

describe('positionalOrder', () => {
  test('pago recibido: cliente, monto, servicio, vencimiento', () => {
    assert.deepEqual(positionalOrder('payment_received', ''), ['customer', 'amount', 'service', 'expiresOn']);
    assert.deepEqual(positionalOrder('aviso', 'Hola {{1}}, recibimos tu pago de {{2}}'), ['customer', 'amount', 'service', 'expiresOn']);
  });

  test('recordatorio: cliente, servicio, vencimiento, días', () => {
    assert.deepEqual(positionalOrder('recordatorio_vencimiento', ''), ['customer', 'service', 'expiresOn', 'daysLeft']);
    assert.deepEqual(positionalOrder('x', 'Tu {{2}} vence el {{3}}'), ['customer', 'service', 'expiresOn', 'daysLeft']);
  });

  test('si no se sabe, solo el cliente en el primero', () => {
    assert.deepEqual(positionalOrder('bienvenida', 'Hola {{1}}, gracias por escribirnos'), ['customer']);
  });
});

describe('fillByMeaning', () => {
  const known = { customer: 'Ana Pérez', amount: '55', service: 'MV PLAY IPTV', expiresOn: '2026-10-10', daysLeft: '14' };

  test('las variables con nombre, por lo que significan, en cualquier posición', () => {
    assert.deepEqual(fillByMeaning(['monto', 'customer_name'], known, ['customer']), { monto: '55', customer_name: 'Ana Pérez' });
  });

  test('las numeradas, en el orden de la plantilla', () => {
    assert.deepEqual(fillByMeaning(['1', '2', '3', '4'], known, ['customer', 'amount', 'service', 'expiresOn']), {
      1: 'Ana Pérez',
      2: '55',
      3: 'MV PLAY IPTV',
      4: '2026-10-10',
    });
  });

  test('lo que no se sabe se deja para el agente: un nombre raro, un número sin orden o un valor vacío', () => {
    assert.deepEqual(fillByMeaning(['whatever', '1', '2'], known, ['customer']), { 1: 'Ana Pérez' });
    assert.deepEqual(fillByMeaning(['amount'], { customer: 'Ana' }, ['customer']), {});
  });

  test('una con nombre nunca toma el valor de su posición: {{monto}} no recibe el nombre', () => {
    assert.deepEqual(fillByMeaning(['monto'], { customer: 'Ana' }, ['customer']), {});
  });
});

describe('knownValuesOf', () => {
  const facts = (partial: Partial<CustomerFacts>): CustomerFacts => ({
    name: 'Ana Pérez',
    platform: 'MV PLAY',
    quotedAmount: null,
    subscriptions: [],
    lastPayment: null,
    ...partial,
  });

  test('la suscripción que renovaría un pago: la viva que vence antes, con sus días', () => {
    const known = knownValuesOf(
      facts({
        subscriptions: [
          { id: 'larga', status: 'ACTIVE', expiresAt: '2026-12-01T00:00:00.000Z', isTrial: false, serviceName: 'Largo' },
          { id: 'corta', status: 'ACTIVE', expiresAt: '2026-10-10T12:00:00.000Z', isTrial: false, serviceName: 'MV PLAY IPTV' },
        ],
        lastPayment: usd(55),
      }),
      NOW,
    );

    assert.equal(known.customer, 'Ana Pérez');
    assert.equal(known.platform, 'MV PLAY');
    assert.equal(known.service, 'MV PLAY IPTV');
    assert.equal(known.expiresOn, '2026-10-10');
    assert.equal(known.daysLeft, '14');
    assert.equal(known.amount, '55');
  });

  test('en prueba y sin nada pagado, la prueba; el monto, lo cotizado', () => {
    const known = knownValuesOf(
      facts({
        subscriptions: [{ id: 'prueba', status: 'ACTIVE', expiresAt: '2026-09-26T14:00:00.000Z', isTrial: true, serviceName: 'Prueba IPTV' }],
        quotedAmount: usd(15),
      }),
      NOW,
    );

    assert.equal(known.service, 'Prueba IPTV');
    assert.equal(known.timeLeft, '2 h');
    assert.equal(known.amount, '15');
  });

  test('una vencida no tiene días ni tiempo por delante', () => {
    const known = knownValuesOf(
      facts({ subscriptions: [{ id: 'vieja', status: 'EXPIRED', expiresAt: '2026-09-01T00:00:00.000Z', isTrial: false, serviceName: 'IPTV' }] }),
      NOW,
    );

    assert.equal(known.expiresOn, '2026-09-01');
    assert.equal(known.daysLeft, '');
    assert.equal(known.timeLeft, '');
  });
});

describe('loadCustomerFacts', () => {
  test('lee la persona, sus suscripciones y su último pago confirmado, sin campos ocultos al Agent', async () => {
    const client = new FakeCoreApiClient({
      people: connection([{ id: 'p1', name: { firstName: 'Ana', lastName: 'Pérez' }, platform: { name: 'MV PLAY' }, quotedAmount: { amountMicros: '15000000', currencyCode: 'USD' } }]),
      subscriptions: connection([{ id: 's1', status: 'ACTIVE', expiresAt: '2026-10-10T00:00:00.000Z', isTrial: false, service: { name: 'IPTV' } }]),
      payments: connection([{ id: 'pay1', amount: { amountMicros: 55_000_000, currencyCode: 'USD' } }]),
    });

    const facts = await loadCustomerFacts(client.asClient(), 'p1');

    assert.deepEqual(facts, {
      name: 'Ana Pérez',
      platform: 'MV PLAY',
      quotedAmount: usd(15),
      subscriptions: [{ id: 's1', status: 'ACTIVE', expiresAt: '2026-10-10T00:00:00.000Z', isTrial: false, serviceName: 'IPTV' }],
      lastPayment: usd(55),
    });

    const asked = JSON.stringify(client.selections);

    for (const hidden of ['revenueTotal', 'commissionTotal', 'businessTotal', 'commissionAmount', 'businessAmount']) {
      assert.equal(asked.includes(hidden), false, hidden);
    }
    assert.deepEqual(client.queries.find((query) => query.name === 'payments')?.args.filter, {
      and: [{ personId: { eq: 'p1' } }, { status: { eq: 'CONFIRMED' } }],
    });
  });

  test('una persona que no existe, o que el rol no ve, no da nada', async () => {
    assert.equal(await loadCustomerFacts(new FakeCoreApiClient().asClient(), 'nadie'), null);
  });
});
