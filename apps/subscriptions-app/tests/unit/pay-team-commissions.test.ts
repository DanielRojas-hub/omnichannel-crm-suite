import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { payTeamCommissions } from 'src/logic-functions/handlers/pay-team-commissions';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { NOW, usd } from './fixtures';

const team = { id: 'team-1', name: 'Ventas' };
const employees = [
  { id: 'emp-1', name: 'Luis', teamId: 'team-1', isActive: true, workspaceMemberId: 'm1', team },
  { id: 'emp-2', name: 'Marta', teamId: 'team-1', isActive: true, workspaceMemberId: 'm2', team },
  { id: 'emp-3', name: 'Pedro', teamId: 'team-1', isActive: true, workspaceMemberId: 'm3', team },
];
const commission = (id: string, amount: number) => ({
  id, name: id, status: 'PENDING', employeeId: 'emp-1', teamId: 'team-1',
  amount: { amountMicros: String(usd(amount).amountMicros), currencyCode: 'USD' },
});

describe('payTeamCommissions', () => {
  test('splits the pool to the cent, one payout per active employee, and settles the commissions', async () => {
    const client = new FakeCoreApiClient({
      teams: connection([team]),
      commissions: connection([commission('c1', 40), commission('c2', 30), commission('c3', 30)]),
      employees: connection(employees),
      createPayouts: [{ id: 'po-1', employeeId: 'emp-1' }, { id: 'po-2', employeeId: 'emp-2' }, { id: 'po-3', employeeId: 'emp-3' }],
    });

    const result = await payTeamCommissions(client.asClient(), { teamId: 'team-1', paidByMemberId: 'owner', now: NOW });

    assert.equal(result.ok, true);
    assert.deepEqual(result.total, usd(100));
    assert.equal(result.commissionCount, 3);
    assert.equal(result.employeeCount, 3);
    assert.deepEqual(result.payouts.map((p) => p.amount.amountMicros), [usd(33.34).amountMicros, usd(33.33).amountMicros, usd(33.33).amountMicros]);
    assert.equal(result.payouts[0].payoutId, 'po-1');
    assert.match(result.batch ?? '', /^PAY-20260910-team-1/);

    const [created] = client.mutationsNamed('createPayouts');
    const rows = created.args.data as Record<string, unknown>[];

    assert.equal(rows.length, 3);
    assert.equal(rows[0].paidById, 'owner');
    assert.equal(rows[0].commissionCount, 3);
    assert.equal(rows[0].payoutBatch, result.batch);

    const [settled] = client.mutationsNamed('updateCommissions');

    assert.deepEqual(settled.args.filter, { id: { in: ['c1', 'c2', 'c3'] } });
    assert.deepEqual(settled.args.data, { status: 'PAID', paidAt: NOW, payoutBatch: result.batch });
  });

  test('nothing pending, nothing created', async () => {
    const client = new FakeCoreApiClient({ teams: connection([team]), employees: connection(employees) });

    const result = await payTeamCommissions(client.asClient(), { teamId: 'team-1', paidByMemberId: 'owner', now: NOW });

    assert.equal(result.ok, true);
    assert.equal(result.commissionCount, 0);
    assert.equal(client.mutations.length, 0);
  });

  // A seller of two platforms is in a team of each, with a row per team: each
  // team splits its own pool, so they are paid their share of each.
  test('a member in two teams is paid from each pool, through the row of that team', async () => {
    const teams = { 'team-1': { id: 'team-1', name: 'ENLINEA' }, 'team-2': { id: 'team-2', name: 'MV PLAY' } };
    const rows = [
      { id: 'emp-1a', name: 'Luis', teamId: 'team-1', isActive: true, workspaceMemberId: 'm1', team: teams['team-1'] },
      { id: 'emp-2', name: 'Marta', teamId: 'team-1', isActive: true, workspaceMemberId: 'm2', team: teams['team-1'] },
      { id: 'emp-1b', name: 'Luis', teamId: 'team-2', isActive: true, workspaceMemberId: 'm1', team: teams['team-2'] },
    ];
    const pool = [
      { ...commission('c1', 40), teamId: 'team-1' },
      { ...commission('c2', 30), teamId: 'team-2', employeeId: 'emp-1b' },
    ];
    const teamOf = (selection: Record<string, unknown>) =>
      ((selection.__args as { filter: { and: { teamId?: { eq: string } }[] } }).filter.and.find((clause) => clause.teamId)?.teamId?.eq) as string;
    const client = new FakeCoreApiClient({
      teams: (selection: Record<string, unknown>) =>
        connection([teams[((selection.__args as { filter: { id: { eq: string } } }).filter.id.eq) as keyof typeof teams]]),
      commissions: (selection: Record<string, unknown>) => connection(pool.filter((row) => row.teamId === teamOf(selection))),
      employees: (selection: Record<string, unknown>) => connection(rows.filter((row) => row.teamId === teamOf(selection))),
      createPayouts: (selection: Record<string, unknown>) =>
        ((selection.__args as { data: { employeeId: string }[] }).data).map((row, index) => ({ id: `po-${row.employeeId}-${index}`, employeeId: row.employeeId })),
    });

    const first = await payTeamCommissions(client.asClient(), { teamId: 'team-1', paidByMemberId: 'owner', now: NOW });
    const second = await payTeamCommissions(client.asClient(), { teamId: 'team-2', paidByMemberId: 'owner', now: NOW });

    assert.deepEqual(first.payouts.map((p) => [p.employeeId, p.amount.amountMicros]), [
      ['emp-1a', usd(20).amountMicros],
      ['emp-2', usd(20).amountMicros],
    ]);
    assert.deepEqual(second.payouts.map((p) => [p.employeeId, p.amount.amountMicros]), [['emp-1b', usd(30).amountMicros]]);
  });

  // #230: nothing is converted. 10 EUR and 10 USD used to be paid as «20 USD».
  test('each currency is its own pool, split and settled on its own, with the currency in the batch', async () => {
    const euros = (id: string, amount: number) => ({
      ...commission(id, amount),
      amount: { amountMicros: String(usd(amount).amountMicros), currencyCode: 'EUR' },
    });
    const client = new FakeCoreApiClient({
      teams: connection([team]),
      commissions: connection([commission('c1', 30), euros('c2', 10), commission('c3', 30)]),
      employees: connection(employees),
      createPayouts: (selection: Record<string, unknown>) =>
        ((selection.__args as { data: { employeeId: string }[] }).data).map((row) => ({ id: `po-${row.employeeId}`, employeeId: row.employeeId })),
    });

    const result = await payTeamCommissions(client.asClient(), { teamId: 'team-1', paidByMemberId: 'owner', now: NOW });

    assert.equal(result.ok, true);
    assert.deepEqual(result.totals, [usd(60), { amountMicros: usd(10).amountMicros, currencyCode: 'EUR' }]);
    assert.deepEqual(result.total, usd(60), 'the workflow output keeps the first');
    assert.equal(result.batch, 'PAY-20260910-team-1-USD, PAY-20260910-team-1-EUR');
    assert.equal(result.payouts.length, 6, 'a payout per employee and currency');
    assert.deepEqual(
      result.payouts.filter((row) => row.amount.currencyCode === 'EUR').map((row) => row.amount.amountMicros),
      [usd(3.34).amountMicros, usd(3.33).amountMicros, usd(3.33).amountMicros],
    );

    const settled = client.mutationsNamed('updateCommissions');

    assert.deepEqual(settled.map((row) => row.args.filter), [{ id: { in: ['c1', 'c3'] } }, { id: { in: ['c2'] } }]);
    assert.deepEqual(
      settled.map((row) => (row.args.data as { payoutBatch: string }).payoutBatch),
      ['PAY-20260910-team-1-USD', 'PAY-20260910-team-1-EUR'],
    );
    assert.deepEqual(
      client.mutationsNamed('createPayouts').map((row) => (row.args.data as { commissionCount: number }[])[0].commissionCount),
      [2, 1],
      'each payout counts the commissions of its own currency',
    );
  });

  test('refuses to settle when the team has nobody active to pay', async () => {
    const client = new FakeCoreApiClient({ teams: connection([team]), commissions: connection([commission('c1', 40)]) });

    const result = await payTeamCommissions(client.asClient(), { teamId: 'team-1', paidByMemberId: 'owner', now: NOW });

    assert.equal(result.ok, false);
    assert.match(result.error ?? '', /no active employees/);
    assert.equal(client.mutations.length, 0);
  });
});
