import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { clock, toUtc, utcOffsetMinutes } from 'src/logic-functions/handlers/automations/schedule';

// #242: Twenty runs a workflow's cron in UTC; the catalog says the hour in the business's zone.

describe('the hour of the scheduled workflows', () => {
  test('the offset of a zone, with and without summer time', () => {
    assert.equal(utcOffsetMinutes('America/Caracas', new Date('2026-09-25T12:00:00Z')), -240);
    assert.equal(utcOffsetMinutes('UTC', new Date('2026-09-25T12:00:00Z')), 0);
    assert.equal(utcOffsetMinutes('Europe/Madrid', new Date('2026-07-01T12:00:00Z')), 120);
    assert.equal(utcOffsetMinutes('Europe/Madrid', new Date('2026-12-01T12:00:00Z')), 60);
    assert.equal(utcOffsetMinutes('Asia/Kolkata', new Date('2026-09-25T12:00:00Z')), 330);
  });

  test('a local time in UTC, with the day it falls on', () => {
    assert.deepEqual(toUtc(8, 0, -240), { hour: 12, minute: 0, dayShift: 0 });
    assert.deepEqual(toUtc(22, 30, -240), { hour: 2, minute: 30, dayShift: 1 });
    assert.deepEqual(toUtc(8, 0, 600), { hour: 22, minute: 0, dayShift: -1 });
    assert.deepEqual(toUtc(8, 0, 330), { hour: 2, minute: 30, dayShift: 0 });
    assert.deepEqual(toUtc(8, 0, 0), { hour: 8, minute: 0, dayShift: 0 });
  });

  test('the hour, as the trigger names it', () => {
    assert.equal(clock(8, 0), '08:00');
    assert.equal(clock(13, 5), '13:05');
  });
});
