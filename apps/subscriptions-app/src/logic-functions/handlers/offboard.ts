// WHEN SOMEONE LEAVES (#228)
//
// Twenty's "Remove" in Settings → Members deletes the member and empties every
// relation that pointed at them. Their tasks and their conversations were left
// with nobody: out of every Home and every "My …" view, and nothing said so.
// Measured in the 2026-09-24 review.
//
// This is the step before Remove. The owner sees what the person leaves behind
// and passes it to someone else, or to nobody: an open task then waits in
// «Tareas del equipo» on the Home of whoever sells for its customer's
// platform, a conversation in «Chats sin asignar». Remove is still Twenty's,
// and the owner's: it cannot be undone. Chat follows it by taking the person
// out of Chatwoot (chat-member-removed).
//
// Their customers are not theirs to pass: nobody owns a customer, the
// platform's team does (#312).
//
//   · Tasks: the open ones. A done task keeps who did it.
//   · Conversations: the open, pending and snoozed ones, written with the
//     caller's token. Chat only takes to Chatwoot what a person changed, and
//     signs it with that person (chat-push-conversation-edit). If the new person
//     has no Chatwoot user yet, Chat puts the old one back; the conversation then
//     ends up unassigned when the member is removed.
//   · Employee rows: deactivated, not deleted. Their commissions point at them.
//   · Pending commissions: only shown. Pay team splits a team's pending pool
//     among the employees who are active when it runs, so whoever leaves before
//     their team is paid gets no share. Paying first or not is the owner's call.

import { type Gql, type TeamToPay, loadCommissionsToPay } from './home';
import { type Client, listActiveEmployees } from './records';

export type MemberOption = { id: string; name: string; email: string | null };

/** A team's pending pool, and among how many active employees Pay team would split it today. */
export type TeamPool = TeamToPay & { activeEmployees: number };

export type OffboardInventory = {
  member: MemberOption;
  openTasks: number;
  /** Open, pending or snoozed. Null without Chat. */
  openConversations: number | null;
  /** Their active employee rows, one per team. */
  employees: { id: string; teamId: string | null; teamName: string }[];
  /** The pending pools of those teams. */
  pools: TeamPool[];
};

export type OffboardResult = {
  ok: true;
  passedTo: MemberOption | null;
  tasks: number;
  /** Null without Chat. */
  conversations: number | null;
  /** Beyond one batch: Chatwoot unassigns them when the member is removed. */
  conversationsLeft: number;
  employees: number;
};

type NameParts = { firstName?: string | null; lastName?: string | null } | null;
type MemberRow = { id: string; name: NameParts; userEmail: string | null };
type Connection<T> = { edges?: { node: T }[] | null; totalCount?: number | null } | null | undefined;

const MEMBER = { id: true, name: { firstName: true, lastName: true }, userEmail: true } as const;
const OPEN_TASK = ['TODO', 'IN_PROGRESS'] as const;

// Twenty changes at most 200 rows at once (QUERY_MAX_RECORDS). Fifty rounds are
// 10,000 rows, and the loop cannot spin if a write did not apply.
const PAGE = 200;
const MAX_PAGES = 50;

const rowsOf = <T>(result: unknown, key: string): T[] =>
  ((result as Record<string, Connection<T>>)?.[key]?.edges ?? []).map((edge) => edge.node);

const countOf = (result: unknown, key: string): number => {
  const connection = (result as Record<string, Connection<unknown>>)?.[key];

  return connection?.totalCount ?? connection?.edges?.length ?? 0;
};

const option = (row: MemberRow): MemberOption => {
  const name = [row.name?.firstName, row.name?.lastName].filter((part) => !!part?.trim()).join(' ').trim();

  return { id: row.id, name: name || row.userEmail || row.id, email: row.userEmail };
};

// The chat is read and written through raw GraphQL: this app installs without
// Chat. The contract probe runs these queries against the schema.
const CONVERSATIONS_OF =
  'query($id: UUID!) { chatConversations(filter: { and: [{ assigneeMemberId: { eq: $id } }, { status: { in: [OPEN, PENDING, SNOOZED] } }] }, first: 200) { totalCount edges { node { id } } } }';

const PASS_CONVERSATIONS =
  'mutation($ids: [UUID!]!, $to: UUID) { updateChatConversations(filter: { id: { in: $ids } }, data: { assigneeMemberId: $to }) { id } }';

export const listMembers = async (client: Client): Promise<MemberOption[]> => {
  const result = await client.query({ workspaceMembers: { __args: { first: 200 }, edges: { node: MEMBER } } });

  return rowsOf<MemberRow>(result, 'workspaceMembers')
    .map(option)
    .sort((a, b) => a.name.localeCompare(b.name));
};

/** The member behind a record the form was opened on: the member, or one of their employee rows. */
export const memberOfRecord = async (client: Client, recordId: string): Promise<string | null> => {
  const [members, employees] = await Promise.all([
    client.query({ workspaceMembers: { __args: { filter: { id: { eq: recordId } }, first: 1 }, edges: { node: { id: true } } } }),
    client.query({ employees: { __args: { filter: { id: { eq: recordId } }, first: 1 }, edges: { node: { workspaceMemberId: true } } } }),
  ]);

  return (
    rowsOf<{ id: string }>(members, 'workspaceMembers')[0]?.id ??
    rowsOf<{ workspaceMemberId: string | null }>(employees, 'employees')[0]?.workspaceMemberId ??
    null
  );
};

const loadConversations = async (gql: Gql, memberId: string): Promise<{ ids: string[]; count: number } | null> => {
  try {
    const result = await gql(CONVERSATIONS_OF, { id: memberId });

    return { ids: rowsOf<{ id: string }>(result, 'chatConversations').map((row) => row.id), count: countOf(result, 'chatConversations') };
  } catch {
    return null;
  }
};

const loadEmployees = async (client: Client, memberId: string) => {
  const result = await client.query({
    employees: {
      __args: { filter: { and: [{ workspaceMemberId: { eq: memberId } }, { isActive: { eq: true } }] }, first: 20 },
      edges: { node: { id: true, teamId: true, team: { name: true } } },
    },
  });

  return rowsOf<{ id: string; teamId: string | null; team: { name: string | null } | null }>(result, 'employees').map((row) => ({
    id: row.id,
    teamId: row.teamId,
    teamName: row.team?.name ?? '',
  }));
};

export const inventoryOf = async (client: Client, gql: Gql, member: MemberOption, currencyCode: string): Promise<OffboardInventory> => {
  const [tasks, conversations, employees, toPay] = await Promise.all([
    client.query({
      tasks: {
        __args: { filter: { and: [{ assigneeId: { eq: member.id } }, { status: { in: [...OPEN_TASK] } }] }, first: 1 },
        totalCount: true,
        edges: { node: { id: true } },
      },
    }),
    loadConversations(gql, member.id),
    loadEmployees(client, member.id),
    loadCommissionsToPay(client, currencyCode),
  ]);

  const teamIds = new Set(employees.map((row) => row.teamId).filter((id): id is string => !!id));
  const pools = await Promise.all(
    toPay
      .filter((team) => team.teamId !== null && teamIds.has(team.teamId))
      .map(async (team) => ({ ...team, activeEmployees: (await listActiveEmployees(client, team.teamId as string)).length })),
  );

  return {
    member,
    openTasks: countOf(tasks, 'tasks'),
    openConversations: conversations?.count ?? null,
    employees,
    pools,
  };
};

const passTasks = async (client: Client, from: string, to: string | null): Promise<number> => {
  let passed = 0;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const ids = rowsOf<{ id: string }>(
      await client.query({
        tasks: { __args: { filter: { and: [{ assigneeId: { eq: from } }, { status: { in: [...OPEN_TASK] } }] }, first: PAGE }, edges: { node: { id: true } } },
      }),
      'tasks',
    ).map((row) => row.id);

    if (ids.length === 0) break;

    await client.mutation({ updateTasks: { __args: { filter: { id: { in: ids } }, data: { assigneeId: to } }, id: true } });
    passed += ids.length;
  }

  return passed;
};

/**
 * One batch of conversations, not a loop: when the new person has no Chatwoot
 * user, Chat puts the old one back a moment later, and a loop would find the
 * same rows again. What is beyond the batch Chatwoot unassigns on removal.
 */
const passConversations = async (gql: Gql, from: string, to: string | null): Promise<{ passed: number | null; left: number }> => {
  const found = await loadConversations(gql, from);

  if (!found) return { passed: null, left: 0 };
  if (found.ids.length === 0) return { passed: 0, left: 0 };

  await gql(PASS_CONVERSATIONS, { ids: found.ids, to });

  return { passed: found.ids.length, left: Math.max(0, found.count - found.ids.length) };
};

const deactivateEmployees = async (client: Client, memberId: string): Promise<number> => {
  const result = await client.mutation({
    updateEmployees: {
      __args: { filter: { and: [{ workspaceMemberId: { eq: memberId } }, { isActive: { eq: true } }] }, data: { isActive: false } },
      id: true,
    },
  });

  return ((result as { updateEmployees?: unknown[] | null }).updateEmployees ?? []).length;
};

export const offboardMember = async (
  client: Client,
  gql: Gql,
  { member, passTo }: { member: MemberOption; passTo: MemberOption | null },
): Promise<OffboardResult> => {
  const to = passTo?.id ?? null;
  const tasks = await passTasks(client, member.id, to);
  const conversations = await passConversations(gql, member.id, to);
  const employees = await deactivateEmployees(client, member.id);

  return {
    ok: true,
    passedTo: passTo,
    tasks,
    conversations: conversations.passed,
    conversationsLeft: conversations.left,
    employees,
  };
};
