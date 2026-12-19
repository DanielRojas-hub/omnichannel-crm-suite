import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { formatAmount, formatMoney, percentOfMicros, readMoney, splitEqually, sumByCurrency, toMicros } from 'src/logic-functions/handlers/money';

describe('money', () => {
  test('a percentage is rounded to the cent', () => {
    assert.equal(percentOfMicros(toMicros(13), 10), toMicros(1.3));
    assert.equal(percentOfMicros(toMicros(85), 10), toMicros(8.5));
    // 12.5 % of $33.33 is 4.16625 → $4.17
    assert.equal(percentOfMicros(toMicros(33.33), 12.5), toMicros(4.17));
  });

  test('an equal split never loses a cent', () => {
    const shares = splitEqually(toMicros(100), 3);

    assert.deepEqual(shares, [toMicros(33.34), toMicros(33.33), toMicros(33.33)]);
    assert.equal(shares.reduce((a, b) => a + b, 0), toMicros(100));
  });

  test('a split among one or none', () => {
    assert.deepEqual(splitEqually(toMicros(10), 1), [toMicros(10)]);
    assert.deepEqual(splitEqually(toMicros(10), 0), []);
  });

  test('reads the BigFloat string GraphQL returns', () => {
    assert.deepEqual(readMoney({ amountMicros: '85000000', currencyCode: 'USD' }), {
      amountMicros: 85_000_000,
      currencyCode: 'USD',
    });
    assert.equal(readMoney({ amountMicros: null, currencyCode: 'USD' }), null);
    assert.equal(readMoney(null), null);
  });

  test('formats for names', () => {
    assert.equal(formatMoney({ amountMicros: toMicros(85), currencyCode: 'USD' }), '85 USD');
    assert.equal(formatMoney({ amountMicros: toMicros(33.34), currencyCode: 'USD' }), '33.34 USD');
    assert.equal(formatAmount({ amountMicros: toMicros(85), currencyCode: 'USD' }), '85', 'number alone, for templates that carry the sign');
    assert.equal(formatAmount({ amountMicros: toMicros(33.34), currencyCode: 'USD' }), '33.34');
    assert.equal(formatMoney({ amountMicros: toMicros(12.5), currencyCode: 'EUR' }), '12.50 EUR', 'the currency always, after the figure, as on the pages (#237)');
  });
});

// #230: dollars and euros are two totals, never one.
describe('sumByCurrency', () => {
  const usd = (amount: number) => ({ amountMicros: toMicros(amount), currencyCode: 'USD' });
  const eur = (amount: number) => ({ amountMicros: toMicros(amount), currencyCode: 'EUR' });
  const cop = (amount: number) => ({ amountMicros: toMicros(amount), currencyCode: 'COP' });

  test('one total per currency, the business’s first and the rest in order', () => {
    assert.deepEqual(sumByCurrency([eur(14), usd(20), null, cop(5000), usd(13)], 'USD'), [usd(33), cop(5000), eur(14)]);
  });

  test('nothing to add up, no totals', () => {
    assert.deepEqual(sumByCurrency([null, undefined], 'USD'), []);
  });
});
