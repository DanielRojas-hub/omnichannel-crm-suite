import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { packageName, paymentName, personName, subscriptionName } from 'src/logic-functions/handlers/names';

import { usd } from './fixtures';

describe('names', () => {
  test('person, with and without last name', () => {
    assert.equal(personName({ name: { firstName: 'Ana', lastName: 'Pérez' } }), 'Ana Pérez');
    assert.equal(personName({ name: { firstName: 'Ana', lastName: '' } }), 'Ana');
    assert.equal(personName(null), '');
  });

  test('subscription says who, where and what; payment says what, how much and when', () => {
    assert.equal(
      subscriptionName({ person: { name: { firstName: 'Ana', lastName: 'Pérez' } }, platform: { id: 'p', name: 'MV PLAY' }, service: { id: 's', name: 'MV PLAY IPTV' } }),
      'Ana Pérez · MV PLAY · MV PLAY IPTV',
    );
    assert.equal(subscriptionName({ person: null, platform: null, service: { id: 's', name: 'IPTV' } }), 'Cliente sin nombre · IPTV');
    assert.equal(paymentName({ pricePackage: { name: '3 meses · 30 USD + 1 mes gratis' }, amount: usd(30), paidAt: '2026-09-10T12:00:00.000Z' }), '3 meses · 30 USD + 1 mes gratis · 30 USD · 2026-09-10');
  });

  test('package names carry the unit, the bonus in that unit, the tier when not standard, and Prueba when free; in Spanish (#237)', () => {
    assert.equal(packageName({ duration: 12, bonus: 4, unit: 'MONTH', price: usd(85), priceTier: 'STANDARD' }), '12 meses · 85 USD + 4 meses gratis');
    assert.equal(packageName({ duration: 1, bonus: 0, unit: 'MONTH', price: usd(15), priceTier: 'DISCOUNT' }), '1 mes · 15 USD · Descuento');
    assert.equal(packageName({ duration: 2, bonus: 0, unit: 'HOUR', price: usd(0), priceTier: 'STANDARD' }), '2 horas · Prueba');
    assert.equal(packageName({ duration: 1, bonus: 0, unit: 'DAY', price: null, priceTier: 'STANDARD' }), '1 día · Prueba');
  });
});
