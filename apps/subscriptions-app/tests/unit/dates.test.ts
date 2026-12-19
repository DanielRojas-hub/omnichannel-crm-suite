import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { addDuration, addMonths, extendExpiry, formatDuration, timeLeft } from 'src/logic-functions/handlers/dates';

const NOW = '2026-09-10T12:00:00.000Z';

describe('addMonths', () => {
  test('keeps the day when it exists in the target month', () => {
    assert.equal(addMonths('2026-09-10T12:00:00.000Z', 3), '2026-12-10T12:00:00.000Z');
  });

  test('clamps the 31st to the end of a shorter month instead of drifting', () => {
    assert.equal(addMonths('2026-01-31T00:00:00.000Z', 1), '2026-02-28T00:00:00.000Z');
    assert.equal(addMonths('2028-01-31T00:00:00.000Z', 1), '2028-02-29T00:00:00.000Z');
  });

  test('crosses the year', () => {
    assert.equal(addMonths('2026-11-15T00:00:00.000Z', 12), '2027-11-15T00:00:00.000Z');
  });
});

describe('addDuration — every unit a package can be sold in', () => {
  test('months keep the calendar clamp, the rest are plain arithmetic', () => {
    assert.equal(addDuration('2026-01-31T00:00:00.000Z', 1, 'MONTH'), '2026-02-28T00:00:00.000Z');
    assert.equal(addDuration(NOW, 3, 'DAY'), '2026-09-13T12:00:00.000Z');
    assert.equal(addDuration(NOW, 2, 'HOUR'), '2026-09-10T14:00:00.000Z');
    assert.equal(addDuration(NOW, 30, 'MINUTE'), '2026-09-10T12:30:00.000Z');
  });

  test('durations and time left read like a person says them', () => {
    assert.equal(formatDuration(1, 'HOUR'), '1 hora');
    assert.equal(formatDuration(30, 'MINUTE'), '30 minutos');
    assert.equal(formatDuration(1, 'DAY'), '1 día');
    assert.equal(formatDuration(12, 'MONTH'), '12 meses');
    assert.equal(timeLeft('2026-09-10T13:30:00.000Z', NOW), '90 min');
    assert.equal(timeLeft('2026-09-10T17:00:00.000Z', NOW), '5 h');
    assert.equal(timeLeft('2026-09-13T12:00:00.000Z', NOW), '3 d');
    assert.equal(timeLeft('2026-09-10T11:00:00.000Z', NOW), '0 min');
  });
});

describe('extendExpiry — the renewal rule', () => {
  test('a two-hour trial on a live subscription is added on top of the current expiry', () => {
    const result = extendExpiry({ expiresAt: '2026-10-01T00:00:00.000Z', now: NOW, amount: 2, unit: 'HOUR' });

    assert.equal(result.expiresAt, '2026-10-01T02:00:00.000Z');
  });

  test('a live subscription is extended from its expiry, not from today', () => {
    const result = extendExpiry({ expiresAt: '2026-10-01T00:00:00.000Z', now: NOW, amount: 3 });

    assert.equal(result.expiresAt, '2027-01-01T00:00:00.000Z');
    assert.equal(result.extendedFromCurrent, true);
  });

  test('a lapsed subscription starts again today', () => {
    const result = extendExpiry({ expiresAt: '2026-09-01T00:00:00.000Z', now: NOW, amount: 1 });

    assert.equal(result.expiresAt, '2026-10-10T12:00:00.000Z');
    assert.equal(result.extendedFromCurrent, false);
  });

  test('a subscription that never had an expiry starts today', () => {
    const result = extendExpiry({ expiresAt: null, now: NOW, amount: 6 });

    assert.equal(result.expiresAt, '2027-03-10T12:00:00.000Z');
    assert.equal(result.extendedFromCurrent, false);
  });
});
