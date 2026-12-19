import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { planTeamPayment, samePlan } from 'src/logic-functions/handlers/pay-plan';
import { payTeamCommissions } from 'src/logic-functions/handlers/pay-team-commissions';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { NOW, usd } from './fixtures';

// #227: pagar al equipo era un workflow manual que no decía cuánto se pagaba, a
// quién, ni qué había pasado. Ahora el formulario enseña primero el plan, y se
// paga exactamente lo que enseñó.

const team = { id: 'team-1', name: 'Ventas' };
const employee = (id: string, name: string) => ({ id, name, teamId: 'team-1', isActive: true, workspaceMemberId: null, team: null });
const commission = (id: string, amount: number, currencyCode = 'USD', paymentId: string | null = `pay-${id}`) => ({
  id,
  name: `Comisión ${id}`,
  status: 'PENDING',
  employeeId: null,
  teamId: 'team-1',
  paymentId,
  amount: { amountMicros: Math.round(amount * 1_000_000), currencyCode },
});

describe('planTeamPayment', () => {
  test('el bote por moneda, repartido a partes iguales entre los activos', () => {
    const plan = planTeamPayment(
      team,
      [commission('c1', 3), commission('c2', 4), commission('c3', 10, 'EUR')],
      [employee('e1', 'Ana'), employee('e2', 'Luis')],
      new Map([['pay-c1', 'CONFIRMED'], ['pay-c2', 'CONFIRMED'], ['pay-c3', 'CONFIRMED']]),
    );

    assert.deepEqual(plan.commissionIds, ['c1', 'c2', 'c3']);
    assert.deepEqual(
      plan.pools.map((pool) => [pool.currencyCode, pool.commissionCount, pool.total.amountMicros]),
      [['USD', 2, 7_000_000], ['EUR', 1, 10_000_000]],
    );
    assert.deepEqual(plan.pools[0].shares.map((share) => [share.employeeName, share.amount.amountMicros]), [['Ana', 3_500_000], ['Luis', 3_500_000]]);
    assert.deepEqual(plan.doubtful, []);
  });

  test('avisa de las comisiones de un pago que ya no está confirmado (#195)', () => {
    const plan = planTeamPayment(team, [commission('c1', 3), commission('c2', 4)], [employee('e1', 'Ana')], new Map([['pay-c1', 'REFUNDED'], ['pay-c2', 'CONFIRMED']]));

    assert.deepEqual(plan.doubtful, [{ commissionId: 'c1', commissionName: 'Comisión c1', paymentStatus: 'REFUNDED' }]);
  });

  test('sin empleados activos, el plan no reparte nada', () => {
    const plan = planTeamPayment(team, [commission('c1', 3)], [], new Map());

    assert.deepEqual(plan.employees, []);
    assert.deepEqual(plan.pools[0].shares, []);
  });
});

describe('samePlan', () => {
  const plan = planTeamPayment(team, [commission('c1', 3), commission('c2', 4)], [employee('e1', 'Ana')], new Map());

  test('lo mismo, aunque llegue en otro orden, vale', () => {
    assert.equal(samePlan(plan, { commissionIds: ['c2', 'c1'], totals: [usd(7)] }), true);
  });

  test('una comisión nueva, una que ya no está o otro total: no se paga', () => {
    assert.equal(samePlan(plan, { commissionIds: ['c1'], totals: [usd(7)] }), false);
    assert.equal(samePlan(plan, { commissionIds: ['c1', 'c2', 'c3'], totals: [usd(7)] }), false);
    assert.equal(samePlan(plan, { commissionIds: ['c1', 'c2'], totals: [usd(8)] }), false);
  });
});

describe('payTeamCommissions con lo enseñado', () => {
  test('paga solo las comisiones que el dueño vio, aunque haya entrado otra', async () => {
    const client = new FakeCoreApiClient({
      teams: connection([team]),
      commissions: connection([commission('c1', 3), commission('c2', 4), commission('nueva', 5)]),
      employees: connection([employee('e1', 'Ana')]),
      createPayouts: [{ id: 'po-1', employeeId: 'e1' }],
    });

    const result = await payTeamCommissions(client.asClient(), {
      teamId: 'team-1',
      paidByMemberId: 'owner-1',
      commissionIds: ['c1', 'c2'],
      now: NOW,
    });

    assert.equal(result.ok, true);
    assert.deepEqual(result.totals, [usd(7)]);

    const paid = client.mutationsNamed('updateCommissions')[0].args.filter as { id: { in: string[] } };

    assert.deepEqual(paid.id.in, ['c1', 'c2']);
  });
});
