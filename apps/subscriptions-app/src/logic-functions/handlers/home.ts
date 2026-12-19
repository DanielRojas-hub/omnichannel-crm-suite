// What an employee needs when they open Twenty (the "Home" page, route
// `home-summary`): what is waiting on them — chats, tasks, the team's tasks
// nobody took yet, leads, trials about to end, subscriptions ending today or
// tomorrow, customers up for renewal, the chats nobody has — and, for whoever
// may handle money, the month and the commissions to pay. Each list is short
// (ROWS) and carries its count: the page is where the day starts, not a
// report, and every block says where to see all of it.
//
// BY PLATFORM (#312)
// The team works in shifts, so nobody owns a customer: any agent who sells for
// a platform handles any of its customers. The customer lists — leads, trials,
// what ends, renewals — and the team's tasks are those of the caller's
// platforms, plus the customers with no platform yet, whom somebody has to
// take. Chats and "your tasks" stay by assignee: whoever has the conversation
// or took the task.
//
// NOTHING LEFT OUT (#231)
// Home used to leave out work that existed: tasks with no date never showed,
// and a subscription ending tonight was in no list — the expiring-soon
// reminder was in DRAFT (#139), so nobody moved those customers to "Renewal
// due" before the end.
//
// WHOSE EYES
// Reads go with the caller's token, so an Agent sees exactly what their role
// lets them see. Two reads go as the app: which platforms the caller sells for
// (their teams, which an Agent cannot read), and the month's money, only for
// whoever may handle it (caller.ts: Owner and Admin). The chat is read through
// raw GraphQL — this app installs without Chat — and without it its block is
// absent (`chats: null`), not empty.
//
// "TODAY" IS THE VIEWER'S
// The page sends the start and end of its own day and the start of its month:
// the server runs in UTC and the business does not.

import { type AutomationHealth, loadAutomationHealth } from './automation-health';
import { type PaymentMethod } from './methods';
import { type Money, readMoney, sumByCurrency } from './money';
import { type Client, type PlatformRecord, listActivePlatforms } from './records';
import { subscriptionToRenew } from './renewal';
import { type SetupStatus, loadSetupStatus } from './setup-status';
import { PROSPECT_STAGES } from './stages';
import { STAGE_TASKS, inSpanish } from './tasks';

export type Gql = (query: string, variables?: Record<string, unknown>) => Promise<unknown>;

/** Rows per block. The page is drawn in a sandbox where every node costs: five is enough to start the day. */
export const ROWS = 5;

/** How far ahead a trial counts as ending. */
export const TRIAL_HORIZON_HOURS = 24;

export type HomeWindow = { now: string; dayStart: string; dayEnd: string; monthStart: string };

export type Block<T> = { rows: T[]; count: number };

export type ChatRow = { id: string; name: string; waitingSince: string | null; preview: string | null };
export type TaskRow = { id: string; title: string; dueAt: string | null; overdue: boolean; undated: boolean };
export type LeadRow = { id: string; name: string; stage: string | null; since: string | null; platformId: string | null };
export type TrialRow = { subscriptionId: string; personId: string | null; name: string; expiresAt: string | null };
export type RenewalRow = { personId: string; name: string; subscriptionId: string | null; expiresAt: string | null; expired: boolean };
export type EndingRow = { subscriptionId: string; personId: string | null; name: string; expiresAt: string | null };
/** A task nobody took, about a customer of the caller's platforms: whose it is, to open them. */
export type TeamTaskRow = TaskRow & { personId: string; name: string };
/** A team's pending commissions: how many, and how much in each currency. `teamId` null: commissions of no team (#226). */
export type TeamToPay = { teamId: string | null; name: string; count: number; totals: Money[] };
export type MonthMoney = {
  /** One amount per currency, the business's first: nothing is converted (#230). */
  revenue: Money[];
  commissions: Money[];
  business: Money[];
  payments: number;
  /** Sales that still say why they have no commission (#226): all of them, not only this month's. */
  withoutCommission: number;
};

export type HomeSummary = {
  ok: true;
  memberId: string | null;
  canSeeMoney: boolean;
  /**
   * Whether the caller has the Applications permission: the admin. Only they
   * create the chat labels from here (#282); the owner is told to ask.
   */
  canInstall?: boolean;
  /** The platforms the caller sells for; all of them if any of their teams sells for all, or if they have none. */
  platforms: PlatformRecord[];
  platformId: string | null;
  chats: Block<ChatRow> | null;
  tasks: Block<TaskRow>;
  /** Open tasks nobody took, about customers of the caller's platforms (#312). */
  teamTasks: Block<TeamTaskRow>;
  leads: Block<LeadRow>;
  trials: Block<TrialRow>;
  renewals: Block<RenewalRow>;
  /** Live subscriptions on the caller's platforms that end today or tomorrow. */
  endingSoon: Block<EndingRow>;
  /** Open conversations with nobody assigned; null without Chat. */
  unassignedChats: Block<ChatRow> | null;
  month: MonthMoney | null;
  /** The pending commissions, team by team, for whoever pays them. */
  toPay: TeamToPay[] | null;
  /** How the app's workflows are doing, for whoever may handle money; null for the others, or when they could not be read (#242). */
  automations: AutomationHealth[] | null;
  /** The team and the platforms, and what is still to set up, for whoever may handle money; null for the others, or when they could not be read (#240). */
  setup: SetupStatus | null;
};

// ── pure rules ──────────────────────────────────────────────────────────────

/** The day and month of the page, checked; the UTC ones when the page sent none or nonsense. */
export const homeWindow = (input: { dayStart?: unknown; dayEnd?: unknown; monthStart?: unknown }, now: string): HomeWindow => {
  const iso = (value: unknown): string | null =>
    typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : null;
  const day = now.slice(0, 10);
  const dayStart = iso(input.dayStart) ?? `${day}T00:00:00.000Z`;
  const dayEnd = iso(input.dayEnd) ?? `${day}T23:59:59.999Z`;
  const monthStart = iso(input.monthStart) ?? `${now.slice(0, 7)}-01T00:00:00.000Z`;

  return dayStart <= now && now <= dayEnd && monthStart <= dayStart
    ? { now, dayStart, dayEnd, monthStart }
    : { now, dayStart: `${day}T00:00:00.000Z`, dayEnd: `${day}T23:59:59.999Z`, monthStart: `${now.slice(0, 7)}-01T00:00:00.000Z` };
};

/**
 * The platforms of the caller's teams. A team without a platform sells for all
 * of them, and so does whoever is in no team: nothing to narrow.
 */
export const platformsOfTeams = (teamPlatformIds: (string | null)[], active: PlatformRecord[]): PlatformRecord[] =>
  teamPlatformIds.length === 0 || teamPlatformIds.some((id) => !id)
    ? active
    : active.filter((platform) => teamPlatformIds.includes(platform.id));

const fullName = (name: { firstName?: string | null; lastName?: string | null } | null | undefined): string =>
  [name?.firstName, name?.lastName].filter((part) => !!part?.trim()).join(' ').trim();

const addHours = (iso: string, hours: number): string => new Date(Date.parse(iso) + hours * 3_600_000).toISOString();

// ── reads ───────────────────────────────────────────────────────────────────

type Connection<T> = { edges?: { node: T }[] | null; totalCount?: number | null } | null | undefined;

const connectionOf = <T>(result: unknown, key: string): { rows: T[]; count: number } => {
  const connection = (result as Record<string, Connection<T>>)?.[key];
  const rows = (connection?.edges ?? []).map((edge) => edge.node);

  return { rows, count: connection?.totalCount ?? rows.length };
};

const platformFilter = (platformId: string | null) => (platformId ? [{ platformId: { eq: platformId } }] : []);

/**
 * Whose customers a list shows (#312): those of the platform the caller chose;
 * else those of the platforms they sell for, and those with no platform yet —
 * somebody has to take them —; else, when they sell for every platform, all.
 * On a person it is where they buy; on a subscription, its own platform.
 */
export const platformScope = (platformIds: string[] | null, chosen: string | null): Record<string, unknown>[] =>
  chosen
    ? [{ platformId: { eq: chosen } }]
    : platformIds
      ? [{ or: [{ platformId: { in: platformIds } }, { platformId: { is: 'NULL' } }] }]
      : [];

/** The same rule, on a row already read. */
const inScope = (platformId: string | null, platformIds: string[] | null, chosen: string | null): boolean =>
  chosen ? platformId === chosen : !platformIds || !platformId || platformIds.includes(platformId);

const MONEY = { amountMicros: true, currencyCode: true } as const;
const PAGE = 200;

type NameParts = { firstName?: string | null; lastName?: string | null } | null;

/**
 * Overdue, today's, and those with no date at the end: an undated task — the
 * automatic "Win back", a note to self — used to show on no Home at all.
 */
const loadTasks = async (client: Client, memberId: string, window: HomeWindow): Promise<Block<TaskRow>> => {
  const { rows, count } = connectionOf<{ id: string; title: string | null; dueAt: string | null }>(
    await client.query({
      tasks: {
        __args: {
          filter: {
            and: [
              { assigneeId: { eq: memberId } },
              { status: { in: ['TODO', 'IN_PROGRESS'] } },
              { or: [{ dueAt: { lte: window.dayEnd } }, { dueAt: { is: 'NULL' } }] },
            ],
          },
          orderBy: [{ dueAt: 'AscNullsLast' }],
          first: ROWS,
        },
        totalCount: true,
        edges: { node: { id: true, title: true, dueAt: true } },
      },
    }),
    'tasks',
  );

  return {
    rows: rows.map((row) => ({
      id: row.id,
      title: row.title ?? '',
      dueAt: row.dueAt,
      overdue: !!row.dueAt && row.dueAt < window.dayStart,
      undated: !row.dueAt,
    })),
    count,
  };
};

/** The prospects of the caller's platforms, whoever talked to them last: any agent of the platform follows them up (#312). */
const loadLeads = async (client: Client, scope: Record<string, unknown>[]): Promise<Block<LeadRow>> => {
  const { rows, count } = connectionOf<{ id: string; name: NameParts; customerStatus: string | null; stageChangedAt: string | null; platformId: string | null }>(
    await client.query({
      people: {
        __args: {
          filter: { and: [{ customerStatus: { in: [...PROSPECT_STAGES] } }, ...scope] },
          // The one who waited longest first: that is the one to call.
          orderBy: [{ stageChangedAt: 'AscNullsFirst' }],
          first: ROWS,
        },
        totalCount: true,
        edges: { node: { id: true, name: { firstName: true, lastName: true }, customerStatus: true, stageChangedAt: true, platformId: true } },
      },
    }),
    'people',
  );

  return {
    rows: rows.map((row) => ({ id: row.id, name: fullName(row.name), stage: row.customerStatus, since: row.stageChangedAt, platformId: row.platformId })),
    count,
  };
};

const loadRenewals = async (client: Client, scope: Record<string, unknown>[], platformId: string | null): Promise<Block<RenewalRow>> => {
  const { rows, count } = connectionOf<{ id: string; name: NameParts }>(
    await client.query({
      people: {
        __args: {
          filter: { and: [{ customerStatus: { eq: 'RENEWAL' } }, ...scope] },
          orderBy: [{ stageChangedAt: 'AscNullsFirst' }],
          first: ROWS,
        },
        totalCount: true,
        edges: { node: { id: true, name: { firstName: true, lastName: true } } },
      },
    }),
    'people',
  );

  if (rows.length === 0) return { rows: [], count };

  const subscriptions = connectionOf<{ id: string; personId: string | null; status: string | null; expiresAt: string | null }>(
    await client.query({
      subscriptions: {
        __args: {
          filter: {
            and: [
              { personId: { in: rows.map((row) => row.id) } },
              { isTrial: { eq: false } },
              { status: { in: ['ACTIVE', 'EXPIRED'] } },
              ...platformFilter(platformId),
            ],
          },
          first: 50,
        },
        edges: { node: { id: true, personId: true, status: true, expiresAt: true } },
      },
    }),
    'subscriptions',
  ).rows;

  return {
    rows: rows.map((row) => {
      const renew = subscriptionToRenew(subscriptions.filter((subscription) => subscription.personId === row.id));

      return {
        personId: row.id,
        name: fullName(row.name),
        subscriptionId: renew?.id ?? null,
        expiresAt: renew?.expiresAt ?? null,
        expired: renew?.expired ?? false,
      };
    }),
    count,
  };
};

/** Live trials of the caller's platforms that end within the horizon, soonest first. */
const loadTrials = async (client: Client, scope: Record<string, unknown>[], window: HomeWindow): Promise<Block<TrialRow>> => {
  const { rows, count } = connectionOf<{ id: string; expiresAt: string | null; personId: string | null; person: { name: NameParts } | null }>(
    await client.query({
      subscriptions: {
        __args: {
          filter: {
            and: [
              { isTrial: { eq: true } },
              { status: { eq: 'ACTIVE' } },
              { expiresAt: { lte: addHours(window.now, TRIAL_HORIZON_HOURS) } },
              ...scope,
            ],
          },
          orderBy: [{ expiresAt: 'AscNullsLast' }],
          first: ROWS,
        },
        totalCount: true,
        edges: { node: { id: true, expiresAt: true, personId: true, person: { name: { firstName: true, lastName: true } } } },
      },
    }),
    'subscriptions',
  );

  return {
    rows: rows.map((row) => ({ subscriptionId: row.id, personId: row.personId, name: fullName(row.person?.name), expiresAt: row.expiresAt })),
    count,
  };
};

/**
 * Live subscriptions of the caller's platforms ending today or tomorrow,
 * soonest first. The page's own day decides what "today" is.
 */
const loadEndingSoon = async (client: Client, scope: Record<string, unknown>[], window: HomeWindow): Promise<Block<EndingRow>> => {
  const { rows, count } = connectionOf<{ id: string; expiresAt: string | null; personId: string | null; person: { name: NameParts } | null }>(
    await client.query({
      subscriptions: {
        __args: {
          filter: {
            and: [
              { isTrial: { eq: false } },
              { status: { eq: 'ACTIVE' } },
              { expiresAt: { gte: window.dayStart } },
              { expiresAt: { lte: addHours(window.dayEnd, 24) } },
              ...scope,
            ],
          },
          orderBy: [{ expiresAt: 'AscNullsLast' }],
          first: ROWS,
        },
        totalCount: true,
        edges: { node: { id: true, expiresAt: true, personId: true, person: { name: { firstName: true, lastName: true } } } },
      },
    }),
    'subscriptions',
  );

  return {
    rows: rows.map((row) => ({ subscriptionId: row.id, personId: row.personId, name: fullName(row.person?.name), expiresAt: row.expiresAt })),
    count,
  };
};

/** How many open tasks nobody took are read to pick the team's: a day's worth, and a bound. */
export const TEAM_TASKS_READ = 200;

type OpenTask = { id: string; title: string | null; dueAt: string | null; createdBy?: { source?: string | null } | null };

/**
 * A task for the team: one of the funnel's own — the automatic moves leave
 * them to nobody now (funnel.ts, #312) — or one a person wrote and left
 * unassigned. Not the app's other tasks with nobody on them: a refund or the
 * team's pay are the owner's, not the platform's.
 */
export const isTeamTask = (task: OpenTask): boolean =>
  task.createdBy?.source !== 'APPLICATION' || STAGE_TASKS.some((kind) => inSpanish(task.title ?? '').startsWith(kind.prefix));

/**
 * The team's tasks: open, due by the end of the caller's day or undated, with
 * nobody on them, about a customer of the caller's platforms (or of none),
 * the oldest first. A task about a subscription counts by that subscription's
 * platform, as "Ending today or tomorrow" does: a customer who buys from two
 * platforms has one on their person, and their renewal on the other is still
 * the other's. In reads of one hop each — a task's customer is two hops away,
 * and a second hop comes back empty (records.ts) —, the platform checked on
 * what was read, as `loadTrials` did. A customer in the trash reads as none:
 * Twenty hides the link, and their task shows nowhere.
 */
const loadTeamTasks = async (
  client: Client,
  { platformIds, chosen, window }: { platformIds: string[] | null; chosen: string | null; window: HomeWindow },
): Promise<Block<TeamTaskRow>> => {
  const open = connectionOf<OpenTask>(
    await client.query({
      tasks: {
        __args: {
          filter: {
            and: [
              { assigneeId: { is: 'NULL' } },
              { status: { in: ['TODO', 'IN_PROGRESS'] } },
              { or: [{ dueAt: { lte: window.dayEnd } }, { dueAt: { is: 'NULL' } }] },
            ],
          },
          orderBy: [{ dueAt: 'AscNullsLast' }],
          first: TEAM_TASKS_READ,
        },
        edges: { node: { id: true, title: true, dueAt: true, createdBy: { source: true } } },
      },
    }),
    'tasks',
  ).rows.filter(isTeamTask);

  if (open.length === 0) return { rows: [], count: 0 };

  const taskIds = open.map((task) => task.id);
  const [people, subscriptions] = await Promise.all([
    client.query({
      taskTargets: {
        __args: { filter: { and: [{ taskId: { in: taskIds } }, { targetPersonId: { is: 'NOT_NULL' } }] }, first: TEAM_TASKS_READ },
        edges: { node: { taskId: true, targetPersonId: true, targetPerson: { name: { firstName: true, lastName: true }, platformId: true } } },
      },
    }),
    client.query({
      taskTargets: {
        __args: { filter: { and: [{ taskId: { in: taskIds } }, { targetSubscriptionId: { is: 'NOT_NULL' } }] }, first: TEAM_TASKS_READ },
        edges: { node: { taskId: true, targetSubscription: { platformId: true } } },
      },
    }),
  ]);
  type PersonTarget = { taskId: string | null; targetPersonId: string | null; targetPerson: { name: NameParts; platformId: string | null } | null };
  type SubscriptionTarget = { taskId: string | null; targetSubscription: { platformId: string | null } | null };
  const customerOf = new Map(
    connectionOf<PersonTarget>(people, 'taskTargets')
      .rows.filter((target) => target.taskId && target.targetPersonId)
      .map((target) => [target.taskId as string, target]),
  );
  const subscriptionPlatformOf = new Map(
    connectionOf<SubscriptionTarget>(subscriptions, 'taskTargets')
      .rows.filter((target) => target.taskId && target.targetSubscription)
      .map((target) => [target.taskId as string, target.targetSubscription?.platformId ?? null]),
  );
  const theirs = open.flatMap((task) => {
    const target = customerOf.get(task.id);
    const platformId = subscriptionPlatformOf.has(task.id) ? (subscriptionPlatformOf.get(task.id) ?? null) : (target?.targetPerson?.platformId ?? null);

    return target && inScope(platformId, platformIds, chosen) ? [{ task, target }] : [];
  });

  return {
    rows: theirs.slice(0, ROWS).map(({ task, target }) => ({
      id: task.id,
      title: task.title ?? '',
      dueAt: task.dueAt,
      overdue: !!task.dueAt && task.dueAt < window.dayStart,
      undated: !task.dueAt,
      personId: target.targetPersonId as string,
      name: fullName(target.targetPerson?.name),
    })),
    count: theirs.length,
  };
};

/** The pending commissions, team by team, and how much in each currency. As the app: an Agent cannot read commissions. */
export const loadCommissionsToPay = async (app: Client, currencyCode: string): Promise<TeamToPay[]> => {
  type Row = { teamId: string | null; team: { name: string | null } | null; amount: unknown };
  type Page = { pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }; edges?: { node: Row }[] } | undefined;
  const rows: Row[] = [];
  let after: string | null = null;

  do {
    const result: unknown = await app.query({
      commissions: {
        __args: { filter: { status: { eq: 'PENDING' } }, first: PAGE, ...(after ? { after } : {}) },
        pageInfo: { hasNextPage: true, endCursor: true },
        edges: { node: { teamId: true, team: { name: true }, amount: MONEY } },
      },
    });
    const page: Page = (result as { commissions?: Page }).commissions;

    rows.push(...(page?.edges ?? []).map((edge) => edge.node));
    after = page?.pageInfo?.hasNextPage ? (page.pageInfo.endCursor ?? null) : null;
  } while (after);

  const teams = new Map<string, { teamId: string | null; name: string; amounts: (Money | null)[] }>();

  for (const row of rows) {
    const key = row.teamId ?? '';
    const team = teams.get(key) ?? { teamId: row.teamId, name: row.team?.name ?? '', amounts: [] };

    team.amounts.push(readMoney(row.amount));
    teams.set(key, team);
  }

  return [...teams.values()]
    .map((team) => ({ teamId: team.teamId, name: team.name, count: team.amounts.length, totals: sumByCurrency(team.amounts, currencyCode) }))
    .sort((a, b) => (a.teamId === null ? 1 : b.teamId === null ? -1 : a.name.localeCompare(b.name)));
};

const CHATS_WAITING =
  'query($id: UUID!) { chatConversations(filter: { and: [{ assigneeMemberId: { eq: $id } }, { status: { eq: OPEN } }, { waitingSince: { is: NOT_NULL } }] }, orderBy: [{ waitingSince: AscNullsLast }], first: 5) { totalCount edges { node { id title contactName waitingSince lastMessagePreview } } } }';

const CHATS_UNASSIGNED =
  'query { chatConversations(filter: { and: [{ assigneeMemberId: { is: NULL } }, { status: { eq: OPEN } }, { isLive: { eq: true } }] }, orderBy: [{ waitingSince: AscNullsLast }], first: 5) { totalCount edges { node { id title contactName waitingSince lastMessagePreview } } } }';

/**
 * Open conversations with nobody assigned, the one waiting longest first. By
 * member, as the Inbox views and the dashboard count them: the one of an
 * employee who left keeps their name in Chatwoot, and is nobody's (#228). Null
 * without Chat.
 */
const loadUnassignedChats = async (gql: Gql): Promise<Block<ChatRow> | null> => {
  try {
    const { rows, count } = connectionOf<{ id: string; title: string | null; contactName: string | null; waitingSince: string | null; lastMessagePreview: string | null }>(
      await gql(CHATS_UNASSIGNED),
      'chatConversations',
    );

    return {
      rows: rows.map((row) => ({ id: row.id, name: row.contactName?.trim() || row.title?.trim() || '', waitingSince: row.waitingSince, preview: row.lastMessagePreview })),
      count,
    };
  } catch {
    return null;
  }
};

/** The open conversations assigned to the caller whose customer waits for a reply, longest first. Null without Chat. */
const loadChats = async (gql: Gql, memberId: string): Promise<Block<ChatRow> | null> => {
  try {
    const { rows, count } = connectionOf<{ id: string; title: string | null; contactName: string | null; waitingSince: string | null; lastMessagePreview: string | null }>(
      await gql(CHATS_WAITING, { id: memberId }),
      'chatConversations',
    );

    return {
      rows: rows.map((row) => ({ id: row.id, name: row.contactName?.trim() || row.title?.trim() || '', waitingSince: row.waitingSince, preview: row.lastMessagePreview })),
      count,
    };
  } catch {
    return null;
  }
};

/** The caller's platforms: through their teams, which only the app may read. */
const loadMemberPlatforms = async (app: Client, memberId: string | null, active: PlatformRecord[]): Promise<PlatformRecord[]> => {
  if (!memberId) return active;

  const { rows } = connectionOf<{ team: { platformId: string | null } | null }>(
    await app.query({
      employees: {
        __args: { filter: { and: [{ workspaceMemberId: { eq: memberId } }, { isActive: { eq: true } }] }, first: 20 },
        edges: { node: { team: { platformId: true } } },
      },
    }),
    'employees',
  );

  return platformsOfTeams(rows.map((row) => row.team?.platformId ?? null), active);
};


/**
 * The sales with a commission issue (commission-issue.ts), counted. Every one,
 * not only this month's: a commission nobody got is not settled by the month
 * ending. As the app.
 */
export const countSalesWithoutCommission = async (app: Client, platformId: string | null): Promise<number> => {
  const result = await app.query({
    payments: {
      __args: { filter: { and: [{ commissionIssue: { is: 'NOT_NULL' } }, ...platformFilter(platformId)] }, first: 1 },
      totalCount: true,
      edges: { node: { id: true } },
    },
  });

  return (result as { payments?: Connection<{ id: string }> }).payments?.totalCount ?? 0;
};

/** The month's confirmed payments, added up: what came in, what the teams earn, what the business keeps. As the app. */
export const loadMonthMoney = async (app: Client, window: HomeWindow, platformId: string | null, currencyCode: string): Promise<MonthMoney> => {
  type Row = { amount: unknown; commissionAmount: unknown; businessAmount: unknown };
  type Page = { pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }; edges?: { node: Row }[] } | undefined;
  const payments: Row[] = [];
  let after: string | null = null;

  do {
    const result: unknown = await app.query({
      payments: {
        __args: {
          filter: { and: [{ status: { eq: 'CONFIRMED' } }, { paidAt: { gte: window.monthStart } }, { paidAt: { lte: window.now } }, ...platformFilter(platformId)] },
          first: PAGE,
          ...(after ? { after } : {}),
        },
        pageInfo: { hasNextPage: true, endCursor: true },
        edges: { node: { amount: MONEY, commissionAmount: MONEY, businessAmount: MONEY } },
      },
    });
    const page: Page = (result as { payments?: Page }).payments;

    payments.push(...(page?.edges ?? []).map((edge) => edge.node));
    after = page?.pageInfo?.hasNextPage ? (page.pageInfo.endCursor ?? null) : null;
  } while (after);

  // A month with nothing in it still says what currency it counts in.
  const totals = (pick: (row: Row) => unknown): Money[] => {
    const sums = sumByCurrency(payments.map((row) => readMoney(pick(row))), currencyCode);

    return sums.length > 0 ? sums : [{ amountMicros: 0, currencyCode }];
  };

  return {
    revenue: totals((row) => row.amount),
    commissions: totals((row) => row.commissionAmount),
    business: totals((row) => row.businessAmount),
    payments: payments.length,
    withoutCommission: await countSalesWithoutCommission(app, platformId),
  };
};

export const homeSummary = async (
  { client, app, gql }: { client: Client; app: Client; gql: Gql },
  {
    memberId,
    canSeeMoney,
    canInstall = false,
    platformId,
    window,
    currencyCode,
    commission,
  }: {
    memberId: string | null;
    canSeeMoney: boolean;
    canInstall?: boolean;
    platformId: string | null;
    window: HomeWindow;
    currencyCode: string;
    /** The app's commission defaults, which a platform with empty fields applies (#240). */
    commission: { rate: number; methods: readonly PaymentMethod[] };
  },
): Promise<HomeSummary> => {
  const active = await listActivePlatforms(client);
  const platforms = await loadMemberPlatforms(app, memberId, active);
  // A platform the caller does not sell for is not theirs to filter by.
  const chosen = platformId && platforms.some((platform) => platform.id === platformId) ? platformId : null;
  const none = { rows: [], count: 0 };

  if (!memberId) {
    return {
      ok: true,
      memberId,
      canSeeMoney,
      canInstall,
      platforms,
      platformId: chosen,
      chats: null,
      tasks: none,
      teamTasks: none,
      leads: none,
      trials: none,
      renewals: none,
      endingSoon: none,
      unassignedChats: null,
      month: null,
      toPay: null,
      automations: null,
      setup: null,
    };
  }

  // Everything, when they sell for every platform; otherwise theirs.
  const platformIds = platforms.length < active.length ? platforms.map((platform) => platform.id) : null;
  const scope = platformScope(platformIds, chosen);
  const [chats, tasks, teamTasks, leads, trials, renewals, endingSoon, unassignedChats, month, toPay, automations, setup] = await Promise.all([
    loadChats(gql, memberId),
    loadTasks(client, memberId, window),
    loadTeamTasks(client, { platformIds, chosen, window }),
    loadLeads(client, scope),
    loadTrials(client, scope, window),
    loadRenewals(client, scope, chosen),
    loadEndingSoon(client, scope, window),
    loadUnassignedChats(gql),
    canSeeMoney ? loadMonthMoney(app, window, chosen, currencyCode) : Promise.resolve(null),
    canSeeMoney ? loadCommissionsToPay(app, currencyCode) : Promise.resolve(null),
    // As the app: the owner's role cannot read workflows. A failure here costs the block, not the page.
    canSeeMoney ? loadAutomationHealth(app, window.now).catch(() => null) : Promise.resolve(null),
    canSeeMoney ? loadSetupStatus({ app, gql }, commission).catch(() => null) : Promise.resolve(null),
  ]);

  return {
    ok: true,
    memberId,
    canSeeMoney,
    canInstall,
    platforms,
    platformId: chosen,
    chats,
    tasks,
    teamTasks,
    leads,
    trials,
    renewals,
    endingSoon,
    unassignedChats,
    month,
    toPay,
    automations,
    setup,
  };
};
