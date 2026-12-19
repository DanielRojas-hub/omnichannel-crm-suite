import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  ACTIVE_WINDOW_MS,
  BEAT_ACTIVE_MS,
  BEAT_ASLEEP_MS,
  BEAT_IDLE_MS,
  IDLE_WINDOW_MS,
  beatDelay,
  wakesBeat,
} from 'src/ui/use-heartbeat';

// #8: la cadencia del latido, que vivía dentro de la bandeja.

describe('beatDelay — cada segundo mientras pasa algo, y cada vez menos si no', () => {
  test('activo, inactivo y dormido', () => {
    assert.equal(beatDelay(0), BEAT_ACTIVE_MS);
    assert.equal(beatDelay(ACTIVE_WINDOW_MS - 1), BEAT_ACTIVE_MS);
    assert.equal(beatDelay(ACTIVE_WINDOW_MS), BEAT_IDLE_MS);
    assert.equal(beatDelay(IDLE_WINDOW_MS - 1), BEAT_IDLE_MS);
    assert.equal(beatDelay(IDLE_WINDOW_MS), BEAT_ASLEEP_MS);
  });

  test('los valores de hoy: 1 s, 5 s y 30 s, con ventanas de 2 y 10 minutos', () => {
    assert.deepEqual(
      [BEAT_ACTIVE_MS, BEAT_IDLE_MS, BEAT_ASLEEP_MS, ACTIVE_WINDOW_MS, IDLE_WINDOW_MS],
      [1000, 5000, 30000, 120_000, 600_000],
    );
  });
});

describe('wakesBeat — solo adelanta si el latido se había degradado', () => {
  test('una tecla con el latido activo no pide nada: sería una consulta por pulsación', () => {
    assert.equal(wakesBeat(500), false);
    assert.equal(wakesBeat(ACTIVE_WINDOW_MS - 1), false);
  });

  test('tras dos minutos quieto, sí', () => {
    assert.equal(wakesBeat(ACTIVE_WINDOW_MS), true);
  });
});
