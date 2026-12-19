import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { type CardSubscription, customerRows, monthFirstDate, nextStepOf, quoteLine, subscriptionLineOf } from 'src/ui/customer-card-logic';

// Los datos del cliente en la pestaña «Cliente» de la conversación (2026-09-27):
// en qué orden, qué siguiente paso y de qué suscripción hablan. Hasta ese día
// eran una tarjeta con botones; los botones son ahora comandos de la página.

describe('customerRows', () => {
  test('siempre las mismas filas y en el mismo orden: cada dato en su sitio', () => {
    const expected = ['name', 'stage', 'phone', 'email', 'platform', 'priceTier', 'customerSince', 'quote', 'subscription'];

    for (const stage of ['LEAD', 'QUOTED', 'TRIAL', 'ACTIVE', 'RENEWAL', 'INACTIVE', 'BLOCKED', null] as const) {
      assert.deepEqual(customerRows(stage), expected, String(stage));
    }
  });

  test('el motivo de pérdida, solo en un perdido y al final', () => {
    assert.deepEqual(customerRows('LOST').slice(-2), ['subscription', 'lostReason']);
    assert.ok(!customerRows('ACTIVE').includes('lostReason'));
  });

  test('el nombre, la etapa y el teléfono, arriba: es lo primero que el agente busca', () => {
    assert.deepEqual(customerRows('LEAD').slice(0, 3), ['name', 'stage', 'phone']);
  });
});

describe('monthFirstDate', () => {
  test('el mes primero, como escribe Twenty las fechas de un campo', () => {
    assert.equal(monthFirstDate('2026-09-11', 'en'), 'Sep 11, 2026');
    assert.match(monthFirstDate('2026-09-11T00:00:00.000Z', 'es') ?? '', /^sept? 11, 2026$/);
  });

  test('sin el punto que algunas lenguas ponen tras el mes', () => {
    assert.ok(!(monthFirstDate('2026-01-05', 'de') ?? '').includes('.'));
  });

  test('nada sin fecha, o con una que no lo es', () => {
    assert.equal(monthFirstDate(null, 'es'), null);
    assert.equal(monthFirstDate('no es una fecha', 'es'), null);
  });
});

describe('nextStepOf', () => {
  test('uno por etapa, y uno para quien aún no está en el embudo', () => {
    assert.equal(nextStepOf('RENEWAL'), 'RENEWAL');
    assert.equal(nextStepOf(null), 'NONE');
  });
});

// #237: «Cotizado: 1 mes · $15 · 15 USD» decía el precio dos veces.
describe('quoteLine', () => {
  const usd = (amount: number) => ({ amountMicros: amount * 1_000_000, currencyCode: 'USD' });

  test('el paquete ya dice su precio: el monto solo cuando es otro', () => {
    assert.equal(quoteLine('1 mes · 15 USD', usd(15), usd(15)), '1 mes · 15 USD');
    assert.equal(quoteLine('1 mes · 15 USD', usd(15), usd(12)), '1 mes · 15 USD · 12 USD');
    assert.equal(quoteLine(null, null, usd(12)), '12 USD');
    assert.equal(quoteLine('Promo', null, null), 'Promo');
  });
});

describe('subscriptionLineOf', () => {
  const sub = (partial: Partial<CardSubscription>): CardSubscription => ({
    id: 's',
    status: 'ACTIVE',
    expiresAt: '2026-10-01T00:00:00.000Z',
    isTrial: false,
    ...partial,
  });

  test('en prueba, la prueba viva: es lo que vence antes de que decida', () => {
    const line = subscriptionLineOf('TRIAL', [
      sub({ id: 'pagada', expiresAt: '2026-09-28T00:00:00.000Z' }),
      sub({ id: 'prueba', isTrial: true, expiresAt: '2026-09-27T12:00:00.000Z' }),
    ]);

    assert.deepEqual(line, { kind: 'trial', expiresAt: '2026-09-27T12:00:00.000Z', ended: false });
  });

  test('fuera de prueba, la pagada que vence antes; una prueba no se renueva', () => {
    const line = subscriptionLineOf('ACTIVE', [
      sub({ id: 'prueba', isTrial: true, expiresAt: '2026-09-27T00:00:00.000Z' }),
      sub({ id: 'larga', expiresAt: '2026-12-01T00:00:00.000Z' }),
      sub({ id: 'corta', expiresAt: '2026-10-05T00:00:00.000Z' }),
    ]);

    assert.deepEqual(line, { kind: 'renewal', expiresAt: '2026-10-05T00:00:00.000Z', ended: false });
  });

  test('sin ninguna viva, la que caducó la última, marcada como terminada', () => {
    const line = subscriptionLineOf('INACTIVE', [
      sub({ status: 'EXPIRED', expiresAt: '2026-08-01T00:00:00.000Z' }),
      sub({ status: 'EXPIRED', expiresAt: '2026-09-01T00:00:00.000Z' }),
    ]);

    assert.deepEqual(line, { kind: 'renewal', expiresAt: '2026-09-01T00:00:00.000Z', ended: true });
  });

  test('en prueba sin prueba viva, la pagada; sin nada, ninguna línea', () => {
    assert.equal(subscriptionLineOf('TRIAL', [sub({})])?.kind, 'renewal');
    assert.equal(subscriptionLineOf('LEAD', []), null);
    assert.equal(subscriptionLineOf('LEAD', [sub({ status: 'CANCELLED' })]), null);
  });
});
