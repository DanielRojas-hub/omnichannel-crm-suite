import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { asCommissionIssue, issueFromCommission, recordCommissionIssue } from 'src/logic-functions/handlers/commission-issue';
import { orThrow } from 'src/logic-functions/handlers/fail-loudly';

import { FakeCoreApiClient, connection } from './fake-core-api-client';

// #226: a commission nobody got, and a team payout that paid nobody, looked like
// successes. The payment says why it has no commission; the payout throws.

describe('issueFromCommission', () => {
  test('a pending commission with no team is one no payout will include', () => {
    assert.equal(issueFromCommission('CONFIRMED', { status: 'PENDING', teamId: null }), 'NO_TEAM');
  });

  test('a commission in a team, paid or voided settles it', () => {
    assert.equal(issueFromCommission('CONFIRMED', { status: 'PENDING', teamId: 'team-1' }), null);
    assert.equal(issueFromCommission('CONFIRMED', { status: 'PAID', teamId: 'team-1' }), null);
    assert.equal(issueFromCommission('CONFIRMED', { status: 'VOID', teamId: null }), null);
  });

  test('without a commission it has nothing to say: that is the accrual’s', () => {
    assert.equal(issueFromCommission('CONFIRMED', null), undefined);
  });

  test('a payment that did not come in, or went back, owes no commission', () => {
    assert.equal(issueFromCommission('REFUNDED', null), null);
    assert.equal(issueFromCommission('PENDING', { status: 'PENDING', teamId: null }), null);
  });
});

describe('asCommissionIssue', () => {
  test('the three reasons, and nothing else', () => {
    assert.equal(asCommissionIssue('NO_EMPLOYEE'), 'NO_EMPLOYEE');
    assert.equal(asCommissionIssue('SEVERAL_TEAMS'), 'SEVERAL_TEAMS');
    assert.equal(asCommissionIssue('NO_TEAM'), 'NO_TEAM');
    assert.equal(asCommissionIssue('OTHER'), null);
    assert.equal(asCommissionIssue(null), null);
    assert.equal(asCommissionIssue(undefined), null);
  });
});

describe('recordCommissionIssue', () => {
  test('writes what changed', async () => {
    const client = new FakeCoreApiClient({ payments: connection([{ commissionIssue: null }]) });

    assert.equal(await recordCommissionIssue(client.asClient(), 'pay-1', 'NO_EMPLOYEE'), true);
    assert.deepEqual(client.mutationsNamed('updatePayment')[0].args, { id: 'pay-1', data: { commissionIssue: 'NO_EMPLOYEE' } });
  });

  test('and nothing when it did not change, or when the payment is gone', async () => {
    const same = new FakeCoreApiClient({ payments: connection([{ commissionIssue: 'NO_TEAM' }]) });
    const gone = new FakeCoreApiClient();

    assert.equal(await recordCommissionIssue(same.asClient(), 'pay-1', 'NO_TEAM'), false);
    assert.equal(await recordCommissionIssue(gone.asClient(), 'pay-1', null), false);
    assert.equal(same.mutations.length + gone.mutations.length, 0);
  });
});

describe('orThrow', () => {
  test('a result that failed is thrown, so the workflow step goes red', () => {
    assert.throws(() => orThrow({ ok: false, error: 'Ventas has no active employees to split the pool among' }, 'fallback'), {
      message: 'Ventas has no active employees to split the pool among',
    });
    assert.throws(() => orThrow({ ok: false }, 'the commissions could not be paid'), { message: 'the commissions could not be paid' });
  });

  test('a result that worked goes through as it is', () => {
    const result = { ok: true, commissionCount: 3 };

    assert.equal(orThrow(result, 'fallback'), result);
  });
});
