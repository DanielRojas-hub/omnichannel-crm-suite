import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  ACTIVITY_BACKFILL_WINDOW_MS,
  activityBackfillJobId,
} from 'src/logic-functions/handlers/chatwoot-webhook/activity-backfill';

// #238: las líneas de actividad no llegan por webhook, y el webhook del cambio
// encola ir a buscarlas. Una ráfaga de cambios de una conversación —reabrir
// trae estado y asignado a la vez— va en un solo trabajo.

describe('activityBackfillJobId', () => {
  test('el mismo id para una conversación dentro de la ventana', () => {
    const inicio = 1_000 * ACTIVITY_BACKFILL_WINDOW_MS;

    assert.equal(activityBackfillJobId(4, inicio), activityBackfillJobId(4, inicio + ACTIVITY_BACKFILL_WINDOW_MS - 1));
    assert.notEqual(activityBackfillJobId(4, inicio), activityBackfillJobId(4, inicio + ACTIVITY_BACKFILL_WINDOW_MS));
  });

  test('distinto para otra conversación, y sin dos puntos, que la cola no admite en un id propio', () => {
    assert.notEqual(activityBackfillJobId(4, 0), activityBackfillJobId(5, 0));
    assert.equal(activityBackfillJobId(4, 0).includes(':'), false);
  });
});
