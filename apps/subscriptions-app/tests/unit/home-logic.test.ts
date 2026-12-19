import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { RETURN_GAP_MS, RETURN_WINDOW_MS, claimArgs, claimOutcome, localWindow, moreThanShown, refreshOnReturn, spanFrom } from 'src/ui/home-logic';

// Las reglas de la página «Inicio» que no necesitan pantalla.

describe('localWindow', () => {
  test('today and this month in the viewer’s clock', () => {
    const now = new Date(2026, 8, 24, 15, 30);
    const window = localWindow(now);

    assert.equal(new Date(window.dayStart).getTime(), new Date(2026, 8, 24).getTime());
    assert.equal(new Date(window.dayEnd).getTime(), new Date(2026, 8, 25).getTime() - 1);
    assert.equal(new Date(window.monthStart).getTime(), new Date(2026, 8, 1).getTime());
  });
});

describe('spanFrom', () => {
  const now = new Date('2026-09-24T15:00:00.000Z');

  test('the largest unit that fits, and which side of now', () => {
    assert.deepEqual(spanFrom('2026-09-24T14:15:00.000Z', now), { amount: 45, unit: 'min', past: true });
    assert.deepEqual(spanFrom('2026-09-24T20:00:00.000Z', now), { amount: 5, unit: 'h', past: false });
    assert.deepEqual(spanFrom('2026-09-21T15:00:00.000Z', now), { amount: 3, unit: 'd', past: true });
    assert.deepEqual(spanFrom('2026-09-24T15:00:10.000Z', now), { amount: 1, unit: 'min', past: false });
  });

  test('no date, or a wrong one, says nothing', () => {
    assert.equal(spanFrom(null, now), null);
    assert.equal(spanFrom('soon', now), null);
  });
});

describe('moreThanShown', () => {
  test('how many are left out of a block', () => {
    assert.equal(moreThanShown(5, 12), 7);
    assert.equal(moreThanShown(3, 3), 0);
  });
});

// #312: the team's tasks are nobody's until someone on shift takes one.
describe('taking one of the team’s tasks', () => {
  test('the write only matches the task while nobody has it', () => {
    assert.deepEqual(claimArgs('task-1', 'member-1'), {
      filter: { and: [{ id: { eq: 'task-1' } }, { assigneeId: { is: 'NULL' } }] },
      data: { assigneeId: 'member-1' },
    });
  });

  test('a row changed: it is theirs; none: somebody took it first', () => {
    assert.equal(claimOutcome([{ id: 'task-1' }]), 'taken');
    assert.equal(claimOutcome([]), 'already');
    assert.equal(claimOutcome(null), 'already');
  });
});

describe('refreshOnReturn', () => {
  const opened = 1_000_000;

  test('coming back after a form was opened reloads Home', () => {
    assert.equal(refreshOnReturn(opened, opened - 60_000, opened + 30_000), true);
  });

  test('without a form opened from Home, the pointer does nothing', () => {
    assert.equal(refreshOnReturn(null, 0, opened), false);
  });

  test('not twice within the gap, so moving the mouse does not reload in a loop', () => {
    assert.equal(refreshOnReturn(opened, opened + 30_000, opened + 30_000 + RETURN_GAP_MS - 1), false);
    assert.equal(refreshOnReturn(opened, opened + 30_000, opened + 30_000 + RETURN_GAP_MS), true);
  });

  test('a form opened long ago no longer counts', () => {
    assert.equal(refreshOnReturn(opened, opened, opened + RETURN_WINDOW_MS + 1), false);
  });
});
