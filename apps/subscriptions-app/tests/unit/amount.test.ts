import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { farFromPrice, formatAmountEs, readAmount } from 'src/logic-functions/handlers/amount';

// #220: "1.000" was saved as $1. The reading follows Spanish (dot for
// thousands, comma for cents) and, since money has two decimals at most, a
// separator followed by exactly three digits is always a thousands one.

const reads = (typed: unknown, expected: number | null) =>
  assert.deepEqual(readAmount(typed), { ok: true, value: expected }, `«${String(typed)}»`);

const refuses = (typed: unknown) => assert.deepEqual(readAmount(typed), { ok: false }, `«${String(typed)}»`);

describe('readAmount — the cases of #220', () => {
  test('thousands with a dot are a thousand, not one', () => {
    reads('1.000', 1000);
    reads('1.000,50', 1000.5);
    reads('12.345.678,90', 12345678.9);
  });

  test('the English habit reads the same', () => {
    reads('1,000', 1000);
    reads('1,000.50', 1000.5);
  });

  test('cents with a comma or with a dot', () => {
    reads('15,5', 15.5);
    reads('15,50', 15.5);
    reads('10.5', 10.5);
    reads('0,99', 0.99);
    reads(',5', 0.5);
  });

  test('a currency sign or code around the figure is dropped', () => {
    reads('15 USD', 15);
    reads('USD 15', 15);
    reads('$15', 15);
    reads('US$ 1.000', 1000);
    reads('14 €', 14);
    reads('1 000,50', 1000.5);
  });

  test('plain numbers, and numbers already read', () => {
    reads('15', 15);
    reads(15, 15);
    reads(9.999, 10);
  });

  test('empty means the package price', () => {
    reads('', null);
    reads('   ', null);
    reads(null, null);
    reads(undefined, null);
  });
});

describe('readAmount — what it refuses instead of guessing', () => {
  test('text that is not an amount', () => {
    refuses('abc');
    refuses('USD');
    refuses('15 dólares');
    refuses('-5');
    refuses(-5);
    refuses(Number.NaN);
    refuses({});
  });

  test('separators that fit neither way', () => {
    refuses('1.0000');
    refuses('12.34.56');
    refuses('1.234,567');
    refuses('1,000,50');
    refuses('1000.000');
    refuses('0.500');
    refuses('15,');
    refuses('.');
  });
});

describe('formatAmountEs', () => {
  test('dot for thousands, comma for cents, always two decimals', () => {
    assert.equal(formatAmountEs(1000.5), '1.000,50');
    assert.equal(formatAmountEs(15), '15,00');
    assert.equal(formatAmountEs(0.5), '0,50');
    assert.equal(formatAmountEs(12345678.9), '12.345.678,90');
  });
});

describe('farFromPrice', () => {
  test('a thousand, or a lost digit, is far from a $15 package', () => {
    assert.equal(farFromPrice(1000, 15), true);
    assert.equal(farFromPrice(1, 15), true);
  });

  test('a discount or a negotiated price is not', () => {
    assert.equal(farFromPrice(12, 15), false);
    assert.equal(farFromPrice(10.5, 12), false);
    assert.equal(farFromPrice(30, 15), false);
  });

  test('without a price there is nothing to compare', () => {
    assert.equal(farFromPrice(1000, null), false);
    assert.equal(farFromPrice(1000, 0), false);
  });
});
