import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { type Stage, type StageEvent, STAGES, asStage, needsStageDate, nextStage } from 'src/logic-functions/handlers/stages';

// El embudo del cliente: la tabla de transiciones del plan (PR7), entera. Cada
// fila dice, para un evento, desde qué etapas mueve y a cuál; el resto se queda
// donde está.

const EVERY: (Stage | null)[] = [null, ...STAGES];

/** For each starting stage, where `event` leads; the ones not listed stay put. */
const expectMoves = (event: StageEvent, moves: [Stage | null, Stage][]) => {
  const expected = new Map(moves);

  for (const from of EVERY) {
    assert.equal(nextStage(from, event), expected.has(from) ? expected.get(from) : from, `${event.kind} from ${from ?? 'empty'}`);
  }
};

describe('nextStage', () => {
  test('a conversation opens a lead; a lost lead only comes back with a new one', () => {
    expectMoves({ kind: 'conversation', isNew: false }, [
      [null, 'LEAD'],
      ['LEAD', 'LEAD'],
    ]);
    expectMoves({ kind: 'conversation', isNew: true }, [
      [null, 'LEAD'],
      ['LEAD', 'LEAD'],
      ['LOST', 'LEAD'],
    ]);
  });

  test('a quote moves a prospect, a former customer or a lost lead, never a live customer', () => {
    expectMoves({ kind: 'quote' }, [
      [null, 'QUOTED'],
      ['LEAD', 'QUOTED'],
      ['QUOTED', 'QUOTED'],
      ['TRIAL', 'QUOTED'],
      ['INACTIVE', 'QUOTED'],
      ['LOST', 'QUOTED'],
    ]);
  });

  test('the trial label moves the same people as a quote', () => {
    expectMoves({ kind: 'trial' }, [
      [null, 'TRIAL'],
      ['LEAD', 'TRIAL'],
      ['QUOTED', 'TRIAL'],
      ['TRIAL', 'TRIAL'],
      ['INACTIVE', 'TRIAL'],
      ['LOST', 'TRIAL'],
    ]);
  });

  test('labels and forms never touch ACTIVE, RENEWAL nor BLOCKED', () => {
    for (const event of [{ kind: 'quote' }, { kind: 'trial' }, { kind: 'lost' }] as StageEvent[]) {
      for (const from of ['ACTIVE', 'RENEWAL', 'BLOCKED'] as Stage[]) {
        assert.equal(nextStage(from, event), from, `${event.kind} from ${from}`);
      }
    }
  });

  test('lost is for prospects only', () => {
    expectMoves({ kind: 'lost' }, [
      ['LEAD', 'LOST'],
      ['QUOTED', 'LOST'],
      ['TRIAL', 'LOST'],
    ]);
  });

  test('a free payment is a trial, for whoever a quote would move', () => {
    expectMoves({ kind: 'payment', amountMicros: 0 }, [
      [null, 'TRIAL'],
      ['LEAD', 'TRIAL'],
      ['QUOTED', 'TRIAL'],
      ['TRIAL', 'TRIAL'],
      ['INACTIVE', 'TRIAL'],
      ['LOST', 'TRIAL'],
    ]);
  });

  test('a paid payment makes a customer from anywhere but BLOCKED', () => {
    expectMoves({ kind: 'payment', amountMicros: 20_000_000 }, [
      [null, 'ACTIVE'],
      ['LEAD', 'ACTIVE'],
      ['QUOTED', 'ACTIVE'],
      ['TRIAL', 'ACTIVE'],
      ['ACTIVE', 'ACTIVE'],
      ['RENEWAL', 'ACTIVE'],
      ['INACTIVE', 'ACTIVE'],
      ['LOST', 'ACTIVE'],
    ]);
  });

  test('a customer up for renewal stays there while another paid subscription is still due', () => {
    assert.equal(nextStage('RENEWAL', { kind: 'payment', amountMicros: 20_000_000, renewalStillDue: true }), 'RENEWAL');
    assert.equal(nextStage('RENEWAL', { kind: 'payment', amountMicros: 20_000_000, renewalStillDue: false }), 'ACTIVE');
    // Only RENEWAL waits: anyone else paying becomes a customer all the same.
    assert.equal(nextStage('INACTIVE', { kind: 'payment', amountMicros: 20_000_000, renewalStillDue: true }), 'ACTIVE');
  });

  test('a subscription about to expire puts a live customer up for renewal', () => {
    expectMoves({ kind: 'expiring' }, [['ACTIVE', 'RENEWAL']]);
  });

  test('an expired one does the same, and keeps them there', () => {
    expectMoves({ kind: 'expired' }, [
      ['ACTIVE', 'RENEWAL'],
      ['RENEWAL', 'RENEWAL'],
    ]);
  });

  test('nothing live after the grace days makes them inactive', () => {
    expectMoves({ kind: 'lapsed' }, [
      ['ACTIVE', 'INACTIVE'],
      ['RENEWAL', 'INACTIVE'],
    ]);
  });

  test('BLOCKED is set and lifted by hand only: no event enters or leaves it', () => {
    const events: StageEvent[] = [
      { kind: 'conversation', isNew: true },
      { kind: 'quote' },
      { kind: 'trial' },
      { kind: 'lost' },
      { kind: 'payment', amountMicros: 0 },
      { kind: 'payment', amountMicros: 20_000_000 },
      { kind: 'expiring' },
      { kind: 'expired' },
      { kind: 'lapsed' },
    ];

    for (const event of events) {
      assert.equal(nextStage('BLOCKED', event), 'BLOCKED', event.kind);

      for (const from of EVERY.filter((stage) => stage !== 'BLOCKED')) {
        assert.notEqual(nextStage(from, event), 'BLOCKED', `${event.kind} from ${from ?? 'empty'}`);
      }
    }
  });
});

describe('asStage', () => {
  test('reads a stage, and nothing else', () => {
    assert.equal(asStage('QUOTED'), 'QUOTED');
    assert.equal(asStage('quoted'), null);
    assert.equal(asStage('WON'), null);
    assert.equal(asStage(null), null);
  });
});

describe('needsStageDate', () => {
  test('a stage moved by hand gets its date; one written by the funnel already has it', () => {
    assert.equal(needsStageDate(['customerStatus']), true);
    assert.equal(needsStageDate(['customerStatus', 'updatedAt']), true);
    assert.equal(needsStageDate(['customerStatus', 'stageChangedAt']), false);
    assert.equal(needsStageDate(['stageChangedAt']), false);
    assert.equal(needsStageDate(['name']), false);
    assert.equal(needsStageDate(undefined), false);
  });
});
