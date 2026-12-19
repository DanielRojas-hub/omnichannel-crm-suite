import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { type Card, migrateFunnel, planMigration } from 'src/logic-functions/handlers/migrate-funnel';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { NOW, person, usd } from './fixtures';

// «Pasar el embudo a clientes»: lo que las tarjetas de Opportunity sabían de
// cada persona, a la persona. Solo mueve leads y clientes por renovar, y solo
// rellena lo vacío; una segunda pulsación no escribe nada.

const card = (patch: Partial<Card> = {}): Card => ({
  id: 'opp-1',
  funnelKind: 'ACQUISITION',
  funnelStage: 'NEW',
  lostReason: null,
  pointOfContactId: 'person-1',
  platformId: 'plat-2',
  pricePackageId: null,
  amount: null,
  createdAt: '2026-09-01T00:00:00.000Z',
  updatedAt: '2026-09-05T00:00:00.000Z',
  ...patch,
});

const lead = (patch = {}) =>
  person({ customerStatus: 'LEAD', customerSince: null, platformId: null, stageChangedAt: null, ...patch });

describe('planMigration', () => {
  // Not the card's owner: nobody owns a customer any more (#312).
  test('a lead takes the stage of their open sales card, its date, platform and quote', () => {
    const quoted = card({ funnelStage: 'QUOTED', pricePackageId: 'pkg-1', amount: usd(20) });

    assert.deepEqual(planMigration(lead(), [quoted], NOW), {
      data: {
        customerStatus: 'QUOTED',
        stageChangedAt: '2026-09-05T00:00:00.000Z',
        platformId: 'plat-2',
        quotedPackageId: 'pkg-1',
        quotedAmount: usd(20),
      },
      conflict: null,
    });
  });

  test('the newest open card speaks for them', () => {
    const older = card({ id: 'opp-1', funnelStage: 'TRIAL', createdAt: '2026-08-01T00:00:00.000Z' });
    const newer = card({ id: 'opp-2', funnelStage: 'QUOTED', createdAt: '2026-09-01T00:00:00.000Z' });

    assert.equal(planMigration(lead(), [older, newer], NOW).data.customerStatus, 'QUOTED');
  });

  test('a lead whose last card was lost is lost, with its reason', () => {
    const lost = card({ funnelStage: 'LOST', lostReason: 'PRICE' });

    assert.deepEqual(planMigration(lead({ platformId: 'plat-1' }), [lost], NOW).data, {
      customerStatus: 'LOST',
      lostReason: 'PRICE',
      stageChangedAt: '2026-09-05T00:00:00.000Z',
    });
  });

  test('a customer with an open renewal card is up for renewal', () => {
    const renewal = card({ funnelKind: 'RENEWAL', funnelStage: 'AT_RISK' });

    assert.deepEqual(planMigration(person(), [renewal], NOW).data, { customerStatus: 'RENEWAL', stageChangedAt: '2026-09-05T00:00:00.000Z' });
  });

  test('the payments are the truth: an active customer with an open sales card does not move, and is reported', () => {
    const plan = planMigration(person(), [card({ funnelStage: 'QUOTED' })], NOW);

    assert.deepEqual(plan.data, {});
    assert.match(plan.conflict ?? '', /open sales card \(QUOTED\)/);
  });

  test('inactive and blocked customers keep their stage; only what is empty is filled', () => {
    for (const stage of ['INACTIVE', 'BLOCKED']) {
      const plan = planMigration(person({ customerStatus: stage, platformId: null }), [card({ funnelStage: 'QUOTED' })], NOW);

      assert.deepEqual(plan.data, { platformId: 'plat-2' }, stage);
    }
  });

  test('what the person already has is not overwritten', () => {
    const quoted = card({ funnelStage: 'QUOTED', pricePackageId: 'pkg-1', amount: usd(20) });
    const plan = planMigration(lead({ platformId: 'plat-1', quotedPackageId: 'pkg-9' }), [quoted], NOW);

    assert.deepEqual(plan.data, { customerStatus: 'QUOTED', stageChangedAt: '2026-09-05T00:00:00.000Z' });
  });

  test('a second pass finds everything in place', () => {
    const quoted = card({ funnelStage: 'QUOTED', pricePackageId: 'pkg-1', amount: usd(20) });
    const first = planMigration(lead(), [quoted], NOW).data;
    const after = lead({ ...first, customerStatus: first.customerStatus ?? 'LEAD' });

    assert.deepEqual(planMigration(after, [quoted], NOW).data, {});
  });
});

describe('migrateFunnel', () => {
  test('moves each person with cards once, and reports what it could not decide', async () => {
    const people: Record<string, ReturnType<typeof person>> = {
      'person-1': lead({ id: 'person-1' }),
      'person-2': person({ id: 'person-2' }),
    };
    const client = new FakeCoreApiClient({
      opportunities: connection([
        card({ id: 'opp-1', pointOfContactId: 'person-1', funnelStage: 'TRIAL' }),
        card({ id: 'opp-2', pointOfContactId: 'person-2', funnelStage: 'QUOTED' }),
        // The card of someone deleted since: not counted, nobody to move.
        card({ id: 'opp-3', pointOfContactId: 'person-gone', funnelStage: 'QUOTED' }),
      ]),
      people: (selection: Record<string, unknown>) => {
        const id = ((selection.__args as { filter: { id: { eq: string } } }).filter.id.eq) as string;

        return connection(people[id] ? [people[id]] : []);
      },
    });

    const result = await migrateFunnel(client.asClient(), { now: NOW });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual({ ...result, conflicts: result.conflicts.length }, { ok: true, people: 2, changed: 1, unchanged: 1, conflicts: 1 });
    assert.deepEqual(client.mutationsNamed('updatePerson').map((entry) => [entry.args.id, (entry.args.data as Record<string, unknown>).customerStatus]), [
      ['person-1', 'TRIAL'],
    ]);
  });

  test('refuses once Opportunity cannot be read: a half migration is worse than none', async () => {
    const client = new FakeCoreApiClient({
      opportunities: () => {
        throw new Error('Object opportunity is not active');
      },
    });

    const result = await migrateFunnel(client.asClient(), { now: NOW });

    assert.equal(result.ok, false);
    assert.equal(client.mutations.length, 0);
  });
});
