import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { type Gql, homeSummary, homeWindow, isTeamTask, loadMonthMoney, platformScope, platformsOfTeams } from 'src/logic-functions/handlers/home';
import { subscriptionToRenew } from 'src/logic-functions/handlers/renewal';

import { FakeCoreApiClient, connection } from './fake-core-api-client';
import { usd } from './fixtures';

// La página «Inicio»: lo que espera a quien la abre, leído con su token; sus
// equipos y el dinero del mes, como la app, y el dinero solo para quien puede
// manejarlo. Sin Chat, su bloque no está. Desde #312 nadie es responsable de
// un cliente: las listas de clientes y las tareas del equipo son las de sus
// plataformas, y las de los clientes que aún no tienen ninguna.

const NOW = '2026-09-24T15:00:00.000Z';
const WINDOW = { now: NOW, dayStart: '2026-09-24T04:00:00.000Z', dayEnd: '2026-09-25T03:59:59.999Z', monthStart: '2026-09-01T04:00:00.000Z' };
const PLATFORMS = [
  { id: 'plat-enlinea', name: 'ENLINEA', code: 'ENLINEA' },
  { id: 'plat-mv', name: 'MV PLAY', code: 'STREAMBOX' },
];

type Filter = Record<string, unknown>;
const filterOf = (selection: Record<string, unknown>) => ((selection.__args as { filter?: Filter } | undefined)?.filter ?? {}) as Filter;
const has = (filter: Filter, text: string) => JSON.stringify(filter).includes(text);

const noChat: Gql = async () => {
  throw new Error('Cannot query field "chatConversations" on type "Query".');
};

describe('homeWindow', () => {
  test('keeps the day and month the page sent, and falls back to UTC on nonsense', () => {
    assert.deepEqual(homeWindow({ dayStart: WINDOW.dayStart, dayEnd: WINDOW.dayEnd, monthStart: WINDOW.monthStart }, NOW), WINDOW);
    assert.deepEqual(homeWindow({ dayStart: 'tomorrow' }, NOW), {
      now: NOW,
      dayStart: '2026-09-24T00:00:00.000Z',
      dayEnd: '2026-09-24T23:59:59.999Z',
      monthStart: '2026-09-01T00:00:00.000Z',
    });
    assert.equal(homeWindow({ dayStart: '2026-09-20T00:00:00.000Z', dayEnd: '2026-09-20T23:59:59.999Z' }, NOW).dayStart, '2026-09-24T00:00:00.000Z', 'a day that is not today');
  });
});

describe('platformsOfTeams', () => {
  test('the platforms of their teams; all of them for a team of every platform, or for nobody in a team', () => {
    assert.deepEqual(platformsOfTeams(['plat-mv'], PLATFORMS).map((row) => row.id), ['plat-mv']);
    assert.equal(platformsOfTeams(['plat-mv', null], PLATFORMS).length, 2);
    assert.equal(platformsOfTeams([], PLATFORMS).length, 2);
  });
});

describe('platformScope', () => {
  test('the chosen platform; else theirs and none; else, selling for all, nothing to narrow', () => {
    assert.deepEqual(platformScope(['plat-mv'], 'plat-mv'), [{ platformId: { eq: 'plat-mv' } }]);
    assert.deepEqual(platformScope(['plat-mv'], null), [{ or: [{ platformId: { in: ['plat-mv'] } }, { platformId: { is: 'NULL' } }] }]);
    assert.deepEqual(platformScope(null, null), []);
  });
});

describe('isTeamTask', () => {
  test('the funnel’s own and a person’s are the team’s; the app’s others are the owner’s', () => {
    assert.equal(isTeamTask({ id: 't', title: 'Seguimiento: Ana', dueAt: null, createdBy: { source: 'APPLICATION' } }), true);
    assert.equal(isTeamTask({ id: 't', title: 'Follow up: Ana', dueAt: null, createdBy: { source: 'APPLICATION' } }), true, 'the English title of before');
    assert.equal(isTeamTask({ id: 't', title: 'Llamar a Ana', dueAt: null, createdBy: { source: 'MANUAL' } }), true);
    assert.equal(isTeamTask({ id: 't', title: 'Reembolso: Ana (pay-1)', dueAt: null, createdBy: { source: 'APPLICATION' } }), false);
    assert.equal(isTeamTask({ id: 't', title: 'Pagar comisiones: Ventas', dueAt: null, createdBy: { source: 'APPLICATION' } }), false);
  });
});

describe('subscriptionToRenew', () => {
  test('the live one that ends first, else the one that lapsed last', () => {
    const rows = [
      { id: 's-late', status: 'ACTIVE', expiresAt: '2026-12-01T00:00:00.000Z' },
      { id: 's-soon', status: 'ACTIVE', expiresAt: '2026-10-01T00:00:00.000Z' },
      { id: 's-old', status: 'EXPIRED', expiresAt: '2026-08-01T00:00:00.000Z' },
    ];

    assert.equal(subscriptionToRenew(rows)?.id, 's-soon');
    assert.deepEqual(subscriptionToRenew([rows[2], { id: 's-older', status: 'EXPIRED', expiresAt: '2026-07-01T00:00:00.000Z' }]), {
      id: 's-old',
      expiresAt: '2026-08-01T00:00:00.000Z',
      expired: true,
    });
    assert.equal(subscriptionToRenew([]), null);
  });
});

const person = (id: string, first: string, patch: Record<string, unknown> = {}) => ({
  id,
  name: { firstName: first, lastName: 'QA' },
  customerStatus: 'LEAD',
  stageChangedAt: '2026-09-20T00:00:00.000Z',
  platformId: 'plat-mv',
  ...patch,
});

/**
 * The open tasks nobody has (#312): the funnel's, on customers of two
 * platforms and of none, and three that are not the team's — a refund, the
 * team's pay, and a note of someone's with no customer. The last two are about
 * a subscription of the other platform than their customer's.
 */
const UNASSIGNED = [
  { id: 'tt-1', title: 'Seguimiento: Ana QA', dueAt: '2026-09-23T12:00:00.000Z', createdBy: { source: 'APPLICATION' } },
  { id: 'tt-2', title: 'Recuperar: Otro QA', dueAt: '2026-09-24T10:00:00.000Z', createdBy: { source: 'APPLICATION' } },
  { id: 'tt-3', title: 'Reembolso: Ana QA (pay-1)', dueAt: '2026-09-24T11:00:00.000Z', createdBy: { source: 'APPLICATION' } },
  { id: 'tt-4', title: 'Llamar a Nadie', dueAt: null, createdBy: { source: 'MANUAL' } },
  { id: 'tt-5', title: 'Pagar comisiones: Ventas A', dueAt: null, createdBy: { source: 'APPLICATION' } },
  { id: 'tt-6', title: 'Nota suelta', dueAt: null, createdBy: { source: 'MANUAL' } },
  { id: 'tt-7', title: 'Recuperar: Ana QA', dueAt: null, createdBy: { source: 'APPLICATION' } },
  { id: 'tt-8', title: 'Terminó la prueba: Otro QA', dueAt: null, createdBy: { source: 'APPLICATION' } },
];

const TARGETS = [
  { taskId: 'tt-1', targetPersonId: 'p-1', targetPerson: { name: { firstName: 'Ana', lastName: 'QA' }, platformId: 'plat-mv' } },
  { taskId: 'tt-2', targetPersonId: 'p-9', targetPerson: { name: { firstName: 'Otro', lastName: 'QA' }, platformId: 'plat-enlinea' } },
  { taskId: 'tt-3', targetPersonId: 'p-1', targetPerson: { name: { firstName: 'Ana', lastName: 'QA' }, platformId: 'plat-mv' } },
  { taskId: 'tt-4', targetPersonId: 'p-8', targetPerson: { name: { firstName: 'Nadie', lastName: 'QA' }, platformId: null } },
  { taskId: 'tt-7', targetPersonId: 'p-1', targetPerson: { name: { firstName: 'Ana', lastName: 'QA' }, platformId: 'plat-mv' } },
  { taskId: 'tt-8', targetPersonId: 'p-9', targetPerson: { name: { firstName: 'Otro', lastName: 'QA' }, platformId: 'plat-enlinea' } },
];

/** The subscriptions of those tasks: Ana renews on ENLINEA, Otro tried MV PLAY. */
const SUBSCRIPTION_TARGETS = [
  { taskId: 'tt-7', targetSubscription: { platformId: 'plat-enlinea' } },
  { taskId: 'tt-8', targetSubscription: { platformId: 'plat-mv' } },
];

/** The caller's side: what their role reads. */
const callerClient = () =>
  new FakeCoreApiClient({
    platforms: connection(PLATFORMS),
    tasks: (selection: Record<string, unknown>) =>
      has(filterOf(selection), '"assigneeId":{"is":"NULL"}')
        ? connection(UNASSIGNED)
        : connection([
            { id: 't-1', title: 'Follow up: Ana QA', dueAt: '2026-09-23T12:00:00.000Z' },
            { id: 't-2', title: 'Win back: Luis QA', dueAt: '2026-09-24T18:00:00.000Z' },
            { id: 't-3', title: 'Win back: Rene QA', dueAt: null },
          ]),
    taskTargets: (selection: Record<string, unknown>) =>
      has(filterOf(selection), 'targetSubscriptionId') ? connection(SUBSCRIPTION_TARGETS) : connection(TARGETS),
    people: (selection: Record<string, unknown>) =>
      has(filterOf(selection), 'RENEWAL')
        ? connection([person('p-ren', 'Rene', { customerStatus: 'RENEWAL' })])
        : connection([person('p-1', 'Ana'), person('p-2', 'Luis', { customerStatus: 'QUOTED' })]),
    subscriptions: (selection: Record<string, unknown>) =>
      has(filterOf(selection), '"expiresAt":{"gte"')
        ? connection([
            { id: 'sub-e1', expiresAt: '2026-09-25T03:30:00.000Z', personId: 'p-1', person: { name: { firstName: 'Ana', lastName: 'QA' } } },
            { id: 'sub-e2', expiresAt: '2026-09-25T10:00:00.000Z', personId: 'p-9', person: { name: { firstName: 'Otro', lastName: 'QA' } } },
          ])
        : has(filterOf(selection), '"isTrial":{"eq":true}')
          ? connection([
              { id: 'sub-t1', expiresAt: '2026-09-25T01:00:00.000Z', personId: 'p-1', person: { name: { firstName: 'Ana', lastName: 'QA' } } },
              { id: 'sub-t2', expiresAt: '2026-09-25T02:00:00.000Z', personId: 'p-9', person: { name: { firstName: 'Otro', lastName: 'QA' } } },
            ])
          : connection([
              { id: 'sub-r1', personId: 'p-ren', status: 'ACTIVE', expiresAt: '2026-09-28T00:00:00.000Z' },
              { id: 'sub-r0', personId: 'p-ren', status: 'EXPIRED', expiresAt: '2026-08-28T00:00:00.000Z' },
            ]),
  });

/** The query of each list, by what it asks. */
const queryOf = (client: FakeCoreApiClient, name: string, text: string) =>
  client.queries.find((query) => query.name === name && has(query.args.filter as Filter, text));

const MY_PLATFORM = '{"or":[{"platformId":{"in":["plat-mv"]}},{"platformId":{"is":"NULL"}}]}';

/** The app's side: the caller's teams, the month, the sales without commission and the commissions to pay. */
const appClient = (teams: (string | null)[] = ['plat-mv'], withoutCommission = 0) =>
  new FakeCoreApiClient({
    employees: connection(teams.map((platformId) => ({ team: platformId === undefined ? null : { platformId } }))),
    commissions: connection([
      { teamId: 'team-b', team: { name: 'Ventas B' }, amount: usd(1.5) },
      { teamId: 'team-a', team: { name: 'Ventas A' }, amount: usd(2) },
      { teamId: null, team: null, amount: usd(1) },
      { teamId: 'team-a', team: { name: 'Ventas A' }, amount: { amountMicros: 3_000_000, currencyCode: 'EUR' } },
    ]),
    payments: (selection: Record<string, unknown>) =>
      has(filterOf(selection), 'commissionIssue')
        ? { totalCount: withoutCommission, edges: [] }
        : connection([
            { amount: usd(20), commissionAmount: usd(2), businessAmount: usd(18) },
            { amount: usd(13), commissionAmount: null, businessAmount: usd(13) },
          ]),
  });

describe('homeSummary', () => {
  test('an agent: their blocks, their platforms through the app, no money, and no chat block without Chat', async () => {
    const client = callerClient();
    const app = appClient();

    const summary = await homeSummary(
      { client: client.asClient(), app: app.asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    assert.deepEqual(summary.platforms.map((row) => row.id), ['plat-mv']);
    assert.equal(summary.chats, null);
    assert.equal(summary.month, null);
    assert.deepEqual(summary.tasks.rows.map((row) => [row.id, row.overdue, row.undated]), [['t-1', true, false], ['t-2', false, false], ['t-3', false, true]]);
    assert.deepEqual(summary.leads.rows.map((row) => row.name), ['Ana QA', 'Luis QA']);
    assert.deepEqual(summary.trials.rows.map((row) => row.subscriptionId), ['sub-t1', 'sub-t2'], 'the platform’s, whoever talked to them');
    assert.deepEqual(summary.renewals.rows, [{ personId: 'p-ren', name: 'Rene QA', subscriptionId: 'sub-r1', expiresAt: '2026-09-28T00:00:00.000Z', expired: false }]);
    assert.equal(client.queries.some((query) => query.name === 'employees' || query.name === 'payments'), false, 'teams and money are not read with their token');
    assert.equal(app.queries.some((query) => query.name === 'payments' || query.name === 'commissions'), false, 'no money for an agent');
    assert.equal(summary.toPay, null);
    assert.equal(summary.unassignedChats, null, 'no Chat, no block');
  });

  // #231: Home left out work that existed.
  test('tasks with no date come last, instead of never', async () => {
    const client = callerClient();

    await homeSummary(
      { client: client.asClient(), app: appClient().asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    const tasks = queryOf(client, 'tasks', '"assigneeId":{"eq":"member-1"}');

    assert.ok(has(tasks?.args.filter as Filter, '{"dueAt":{"is":"NULL"}}'));
    assert.deepEqual(tasks?.args.orderBy, [{ dueAt: 'AscNullsLast' }]);
  });

  test('what ends today or tomorrow, from the start of their day, on their platforms', async () => {
    const client = callerClient();

    const summary = await homeSummary(
      { client: client.asClient(), app: appClient().asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );
    const ending = queryOf(client, 'subscriptions', '"expiresAt":{"gte"');

    assert.deepEqual(summary.endingSoon.rows.map((row) => row.subscriptionId), ['sub-e1', 'sub-e2']);
    assert.equal(summary.endingSoon.count, 2);
    assert.ok(has(ending?.args.filter as Filter, MY_PLATFORM), 'the subscription’s platform, or none');
    assert.ok(has(ending?.args.filter as Filter, `"expiresAt":{"gte":"${WINDOW.dayStart}"}`), 'today counts from its start, not from now');
    assert.ok(has(ending?.args.filter as Filter, '"expiresAt":{"lte":"2026-09-26T03:59:59.999Z"}'), 'to the end of tomorrow');
    assert.ok(has(ending?.args.filter as Filter, '"isTrial":{"eq":false}'));
  });

  // #312: nobody owns a customer; an agent sees the customers of the platforms
  // they sell for, and those with none yet, whom somebody has to take.
  test('the lists are those of their platforms and of no platform; of all, for whoever sells for every one', async () => {
    const restricted = callerClient();

    await homeSummary(
      { client: restricted.asClient(), app: appClient(['plat-mv']).asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    for (const [name, text] of [['people', 'LEAD'], ['people', 'RENEWAL'], ['subscriptions', '"isTrial":{"eq":true}'], ['subscriptions', '"expiresAt":{"gte"']]) {
      assert.ok(has(queryOf(restricted, name, text)?.args.filter as Filter, MY_PLATFORM), `${name} ${text}`);
    }

    const everywhere = callerClient();

    await homeSummary(
      { client: everywhere.asClient(), app: appClient([null]).asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    assert.equal(
      everywhere.queries.some((query) => query.name !== 'platforms' && has(query.args.filter as Filter, 'platformId')),
      false,
      'whoever sells for every platform sees them all',
    );
  });

  test('the team’s tasks: nobody’s, the funnel’s or a person’s, about a customer of their platforms or of none', async () => {
    const client = callerClient();

    const summary = await homeSummary(
      { client: client.asClient(), app: appClient(['plat-mv']).asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );
    const open = queryOf(client, 'tasks', '"assigneeId":{"is":"NULL"}');
    const targets = queryOf(client, 'taskTargets', 'targetPersonId');

    assert.deepEqual(summary.teamTasks, {
      rows: [
        { id: 'tt-1', title: 'Seguimiento: Ana QA', dueAt: '2026-09-23T12:00:00.000Z', overdue: true, undated: false, personId: 'p-1', name: 'Ana QA' },
        { id: 'tt-4', title: 'Llamar a Nadie', dueAt: null, overdue: false, undated: true, personId: 'p-8', name: 'Nadie QA' },
        { id: 'tt-8', title: 'Terminó la prueba: Otro QA', dueAt: null, overdue: false, undated: true, personId: 'p-9', name: 'Otro QA' },
      ],
      count: 3,
    });
    assert.ok(has(open?.args.filter as Filter, '"status":{"in":["TODO","IN_PROGRESS"]}'));
    assert.ok(has(open?.args.filter as Filter, `"dueAt":{"lte":"${WINDOW.dayEnd}"}`), 'due by the end of their day, or undated');
    assert.deepEqual(
      (targets?.args.filter as { and: Filter[] }).and[0],
      { taskId: { in: ['tt-1', 'tt-2', 'tt-4', 'tt-6', 'tt-7', 'tt-8'] } },
      'not a refund nor the team’s pay: those are the owner’s',
    );

    const everywhere = await homeSummary(
      { client: callerClient().asClient(), app: appClient([null]).asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    assert.deepEqual(everywhere.teamTasks.rows.map((row) => row.id), ['tt-1', 'tt-2', 'tt-4', 'tt-7', 'tt-8'], 'every platform’s, and never a task with no customer');
  });

  // A customer who buys from two platforms has one on their person; a task
  // about one of their subscriptions is that subscription's platform's.
  test('a task about a subscription counts by the subscription’s platform, not the customer’s', async () => {
    const mv = await homeSummary(
      { client: callerClient().asClient(), app: appClient(['plat-mv']).asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    assert.ok(mv.teamTasks.rows.some((row) => row.id === 'tt-8'), 'Otro is ENLINEA’s, but their trial was MV PLAY’s');
    assert.equal(mv.teamTasks.rows.some((row) => row.id === 'tt-7'), false, 'Ana is MV PLAY’s, but the renewal is ENLINEA’s');
  });

  test('a chosen platform narrows the team’s tasks too', async () => {
    const summary = await homeSummary(
      { client: callerClient().asClient(), app: appClient([null]).asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: 'plat-enlinea', window: WINDOW, currencyCode: 'USD' },
    );

    assert.deepEqual(summary.teamTasks.rows.map((row) => row.id), ['tt-2', 'tt-7']);
  });

  test('nobody’s tasks read nothing more when there is none', async () => {
    const client = new FakeCoreApiClient({ platforms: connection(PLATFORMS), tasks: connection([]) });

    const summary = await homeSummary(
      { client: client.asClient(), app: appClient().asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    assert.deepEqual(summary.teamTasks, { rows: [], count: 0 });
    assert.equal(client.queries.some((query) => query.name === 'taskTargets'), false);
  });

  test('the owner gets the commissions to pay, team by team, per currency, the ones of no team last', async () => {
    const summary = await homeSummary(
      { client: callerClient().asClient(), app: appClient([null]).asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: true, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    assert.deepEqual(summary.toPay, [
      { teamId: 'team-a', name: 'Ventas A', count: 2, totals: [usd(2), { amountMicros: 3_000_000, currencyCode: 'EUR' }] },
      { teamId: 'team-b', name: 'Ventas B', count: 1, totals: [usd(1.5)] },
      { teamId: null, name: '', count: 1, totals: [usd(1)] },
    ]);
  });

  test('the leads are the platform’s, in the prospect stages, whoever talked to them; the tasks, due ones of their own', async () => {
    const client = callerClient();

    await homeSummary(
      { client: client.asClient(), app: appClient().asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    const leads = client.queries.find((query) => query.name === 'people' && !has(query.args.filter as Filter, 'RENEWAL'));
    const tasks = queryOf(client, 'tasks', '"assigneeId":{"eq":"member-1"}');

    assert.equal(has(leads?.args.filter as Filter, 'member-1'), false, 'nobody owns a lead (#312)');
    assert.ok(has(leads?.args.filter as Filter, '["LEAD","QUOTED","TRIAL"]'));
    assert.ok(has(tasks?.args.filter as Filter, `"dueAt":{"lte":"${WINDOW.dayEnd}"}`));
  });

  test('a platform chip narrows the lists, but only to a platform of theirs', async () => {
    const mine = callerClient();

    const chosen = await homeSummary(
      { client: mine.asClient(), app: appClient(['plat-mv', 'plat-enlinea']).asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: 'plat-mv', window: WINDOW, currencyCode: 'USD' },
    );
    const foreign = callerClient();
    const refused = await homeSummary(
      { client: foreign.asClient(), app: appClient(['plat-enlinea']).asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: false, platformId: 'plat-mv', window: WINDOW, currencyCode: 'USD' },
    );

    assert.equal(chosen.platformId, 'plat-mv');
    assert.ok(mine.queries.filter((query) => query.name === 'people').every((query) => has(query.args.filter as Filter, '"platformId":{"eq":"plat-mv"}')));
    assert.equal(refused.platformId, null);
    assert.equal(foreign.queries.some((query) => has(query.args.filter as Filter, 'plat-mv')), false);
  });

  test('the owner gets the month, added up as the app', async () => {
    const app = appClient([null], 3);

    const summary = await homeSummary(
      { client: callerClient().asClient(), app: app.asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: true, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    assert.equal(summary.platforms.length, 2, 'a team of every platform');
    assert.deepEqual(summary.month, { revenue: [usd(33)], commissions: [usd(2)], business: [usd(31)], payments: 2, withoutCommission: 3 });
    assert.ok(has(app.queries.find((query) => query.name === 'payments')?.args.filter as Filter, `"paidAt":{"gte":"${WINDOW.monthStart}"}`));
  });

  // #226: a sale nobody got the commission of hid in a green workflow run.
  test('and every sale still without its commission, whatever its month, on the chosen platform', async () => {
    const app = appClient(['plat-mv'], 2);

    const summary = await homeSummary(
      { client: callerClient().asClient(), app: app.asClient(), gql: noChat },
      { memberId: 'member-1', canSeeMoney: true, platformId: 'plat-mv', window: WINDOW, currencyCode: 'USD' },
    );
    const counted = app.queries.find((query) => query.name === 'payments' && has(query.args.filter as Filter, 'commissionIssue'));

    assert.equal(summary.month?.withoutCommission, 2);
    assert.ok(counted, 'counted as the app');
    assert.ok(has(counted.args.filter as Filter, '"commissionIssue":{"is":"NOT_NULL"}'));
    assert.ok(has(counted.args.filter as Filter, '"platformId":{"eq":"plat-mv"}'));
    assert.equal(has(counted.args.filter as Filter, 'paidAt'), false, 'not only this month');
  });

  test('with Chat, the conversations waiting for them, longest first, and the ones nobody has', async () => {
    const asked: string[] = [];
    const gql: Gql = async (query, variables) => {
      asked.push(query);

      return variables
        ? {
            chatConversations: {
              totalCount: 7,
              edges: [{ node: { id: 'c-1', title: 'Hilo', contactName: 'Ana QA', waitingSince: '2026-09-24T14:00:00.000Z', lastMessagePreview: 'hola' } }],
            },
          }
        : {
            chatConversations: {
              totalCount: 2,
              edges: [{ node: { id: 'c-9', title: 'Otro hilo', contactName: null, waitingSince: null, lastMessagePreview: null } }],
            },
          };
    };

    const summary = await homeSummary(
      { client: callerClient().asClient(), app: appClient().asClient(), gql },
      { memberId: 'member-1', canSeeMoney: false, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    assert.deepEqual(summary.chats, { rows: [{ id: 'c-1', name: 'Ana QA', waitingSince: '2026-09-24T14:00:00.000Z', preview: 'hola' }], count: 7 });
    assert.deepEqual(summary.unassignedChats, { rows: [{ id: 'c-9', name: 'Otro hilo', waitingSince: null, preview: null }], count: 2 });

    const unassigned = asked.find((query) => query.includes('assigneeMemberId: { is: NULL }'));

    assert.ok(unassigned, 'nobody’s, by member: as the views and the dashboard count them');
    assert.ok(unassigned.includes('isLive: { eq: true }'), 'not the ones gone from Chatwoot');
  });

  test('nobody behind the session: nothing to show, nothing asked but the platforms', async () => {
    const client = callerClient();

    const summary = await homeSummary(
      { client: client.asClient(), app: appClient().asClient(), gql: noChat },
      { memberId: null, canSeeMoney: true, platformId: null, window: WINDOW, currencyCode: 'USD' },
    );

    assert.deepEqual([summary.tasks.count, summary.leads.count, summary.month], [0, 0, null]);
    assert.deepEqual(client.queries.map((query) => query.name), ['platforms']);
  });
});

describe('loadMonthMoney', () => {
  test('reads every page of the month', async () => {
    const app = new FakeCoreApiClient({
      payments: (selection: Record<string, unknown>) => {
        const after = (selection.__args as { after?: string }).after;

        if (has(filterOf(selection), 'commissionIssue')) return { totalCount: 1, edges: [] };

        return after
          ? { edges: [{ node: { amount: usd(5), commissionAmount: null, businessAmount: usd(5) } }], pageInfo: { hasNextPage: false, endCursor: null } }
          : { edges: [{ node: { amount: usd(10), commissionAmount: usd(1), businessAmount: usd(9) } }], pageInfo: { hasNextPage: true, endCursor: 'c1' } };
      },
    });

    assert.deepEqual(await loadMonthMoney(app.asClient(), WINDOW, null, 'USD'), {
      revenue: [usd(15)],
      commissions: [usd(1)],
      business: [usd(14)],
      payments: 2,
      withoutCommission: 1,
    });
    assert.equal(app.queries.length, 3, 'two pages of the month, and the count');
  });

  // #230: «Entró 377 USD» llevaba dentro 14 euros sumados como dólares.
  test('a total per currency, the business’s first, nothing converted', async () => {
    const eur = (amount: number) => ({ amountMicros: amount * 1_000_000, currencyCode: 'EUR' });
    const app = new FakeCoreApiClient({
      payments: (selection: Record<string, unknown>) =>
        has(filterOf(selection), 'commissionIssue')
          ? { totalCount: 0, edges: [] }
          : connection([
              { amount: eur(14), commissionAmount: eur(0), businessAmount: eur(14) },
              { amount: usd(20), commissionAmount: usd(2), businessAmount: usd(18) },
              { amount: usd(13), commissionAmount: usd(1.3), businessAmount: usd(11.7) },
            ]),
    });

    const month = await loadMonthMoney(app.asClient(), WINDOW, null, 'USD');

    assert.deepEqual(month.revenue, [usd(33), eur(14)]);
    assert.deepEqual(month.commissions, [usd(3.3), eur(0)]);
    assert.deepEqual(month.business, [usd(29.7), eur(14)]);
  });

  test('a month with nothing in it still counts in the business’s currency', async () => {
    const app = new FakeCoreApiClient({ payments: () => ({ totalCount: 0, edges: [] }) });

    const month = await loadMonthMoney(app.asClient(), WINDOW, null, 'USD');

    assert.deepEqual([month.revenue, month.commissions, month.business], [[usd(0)], [usd(0)], [usd(0)]]);
  });
});
