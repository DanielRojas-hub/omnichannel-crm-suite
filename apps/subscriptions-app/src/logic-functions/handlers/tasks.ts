import { type Client } from './records';
import { type Stage } from './stages';

// Tasks the workflows leave for a person: "follow up on this lead", "win this
// customer back", "pay the team". Twenty's Task has an assignee (a workspace
// member) and targets through the `taskTarget` morph object, whose columns
// are `targetPersonId`, `targetOpportunityId`, `targetSubscriptionId`… — the
// same trap the Chat app documents for notes: a bare `personId` is rejected.
//
// Idempotent by title on the same target while the task is not done, the way
// the chat's `notifyOnce` works: a cron that runs every day must not leave a
// new "Follow up" every day.

export type TaskTargets = {
  personId?: string | null;
  opportunityId?: string | null;
  subscriptionId?: string | null;
  /** Chat's conversation, when the task was left from it (2026-09-26). */
  conversationId?: string | null;
};

export type CreateTaskInput = {
  title: string;
  body?: string | null;
  dueAt?: string | null;
  assigneeId?: string | null;
  targets: TaskTargets;
};

type TaskRow = {
  id: string;
  title: string | null;
  status: string | null;
  /** Who wrote it: Twenty records it on every task, and a person cannot pass for the app. */
  createdBy?: { source?: string | null } | null;
};

const TASK = { id: true, title: true, status: true, createdBy: { source: true } } as const;

const OPEN = ['TODO', 'IN_PROGRESS'] as const;

// THE TITLES OF BEFORE (#237)
// The app's tasks were titled in English until the data went Spanish. Open
// ones keep that title until the maintenance renames them (translate-data.ts),
// and meanwhile they are the same task: a sweep must not leave «Seguimiento:
// Ana» next to the «Follow up: Ana» still open.

/** The start of each title the app gave in English, and the Spanish it has now. */
export const ENGLISH_PREFIXES: readonly (readonly [english: string, spanish: string])[] = [
  ['Follow up: ', 'Seguimiento: '],
  ['Trial ended: ', 'Terminó la prueba: '],
  ['Win back: ', 'Recuperar: '],
  ['Lost, no response: ', 'Perdido, sin respuesta: '],
  ['Now inactive: ', 'Ahora inactivo: '],
  ['Pay commissions: ', 'Pagar comisiones: '],
  ['Create employee for ', 'Crear empleado para '],
  ['Refund: ', 'Reembolso: '],
];

/** A title as the app gives it now: the English one of before, translated; any other, as it is. */
export const inSpanish = (title: string): string => {
  const pair = ENGLISH_PREFIXES.find(([english]) => title.startsWith(english));

  return pair ? `${pair[1]}${title.slice(pair[0].length)}` : title;
};

/** Open tasks already hanging off the main target of the new one. */
const openTasksOn = async (client: Client, targets: TaskTargets): Promise<TaskRow[]> => {
  const filter = targets.opportunityId
    ? { targetOpportunityId: { eq: targets.opportunityId } }
    : targets.subscriptionId
      ? { targetSubscriptionId: { eq: targets.subscriptionId } }
      : targets.personId
        ? { targetPersonId: { eq: targets.personId } }
        : null;

  if (!filter) return openUntargetedTasks(client);

  const result = await client.query({
    taskTargets: {
      __args: { filter, first: 100 },
      edges: { node: { id: true, task: TASK } },
    },
  });

  return ((result as { taskTargets?: { edges?: { node: { task?: TaskRow | null } }[] } }).taskTargets?.edges ?? [])
    .map((edge) => edge.node.task)
    .filter((task): task is TaskRow => !!task && (OPEN as readonly string[]).includes(task.status ?? ''));
};

/** Tasks with no target are found by title alone: the monthly "pay the team" ones. */
const openUntargetedTasks = async (client: Client): Promise<TaskRow[]> => {
  const result = await client.query({
    tasks: {
      __args: { filter: { status: { in: [...OPEN] } }, first: 200 },
      edges: { node: TASK },
    },
  });

  return ((result as { tasks?: { edges?: { node: TaskRow }[] } }).tasks?.edges ?? []).map((edge) => edge.node);
};

export const createTaskOnce = async (
  client: Client,
  { title, body, dueAt, assigneeId, targets }: CreateTaskInput,
): Promise<{ ok: true; created: boolean; taskId: string }> => {
  const existing = (await openTasksOn(client, targets)).find((task) => inSpanish(task.title ?? '') === inSpanish(title));

  if (existing) return { ok: true, created: false, taskId: existing.id };

  const created = await client.mutation({
    createTask: {
      __args: {
        data: {
          title,
          status: 'TODO',
          ...(body ? { bodyV2: { markdown: body } } : {}),
          ...(dueAt ? { dueAt } : {}),
          ...(assigneeId ? { assigneeId } : {}),
        },
      },
      id: true,
    },
  });
  const taskId = (created as { createTask?: { id?: string } }).createTask?.id;

  if (!taskId) throw new Error('The task could not be created');

  const links: Record<string, string>[] = [];

  if (targets.personId) links.push({ targetPersonId: targets.personId });
  if (targets.opportunityId) links.push({ targetOpportunityId: targets.opportunityId });
  if (targets.subscriptionId) links.push({ targetSubscriptionId: targets.subscriptionId });
  // Chat's column, so the task shows in the conversation's Tasks tab. This
  // app's typed client does not know it —it is generated with this app's
  // objects only—, but the workspace's schema does, as it does the Chat objects
  // the funnel reads by raw GraphQL (handlers/funnel.ts).
  if (targets.conversationId) links.push({ targetChatConversationId: targets.conversationId });

  for (const link of links) {
    await client.mutation({ createTaskTarget: { __args: { data: { taskId, ...link } }, id: true } });
  }

  return { ok: true, created: true, taskId };
};

/**
 * Who gets a task: the member the caller named; else, for a reminder the
 * caller leaves themselves (`assignTo: 'caller'`), whoever pressed the button;
 * else nobody — the platform's team, whose agents see it on their Home (#312).
 */
export const pickAssignee = ({
  explicit,
  assignTo,
  callerMemberId,
}: {
  explicit: string | null;
  assignTo: 'caller' | 'team';
  callerMemberId: string | null;
}): string | null => explicit ?? (assignTo === 'caller' ? callerMemberId : null);

// THE APP'S TASKS ABOUT A STAGE (#229)
//
// Each automatic move of the funnel leaves the platform's team a task — to
// nobody, on the Home of every agent of the customer's platform (#312) —,
// dated the day it happens: a move nobody hears about takes the customer off
// the Home and the funnel in silence. And each of those tasks is about
// the stage the customer was in; once they leave it the task is moot, and it
// used to stay open for good — the lead that got quoted kept its automatic
// "Follow up" next to the agent's own.
//
// So a change of stage closes them (sync-person-stage), with two limits: only
// the tasks the app left — Twenty records who wrote each one, and a follow-up
// an agent wrote stays theirs even with the same words — and only the ones
// nobody started: a task someone has in progress is theirs to close.

/** Who leaves each one, and the stages in which it still stands; an English title of before counts as its Spanish one. */
export const STAGE_TASKS: readonly { prefix: string; standsIn: readonly Stage[] }[] = [
  // The stale-leads sweep, about a prospect nobody moved: any move answers it.
  { prefix: 'Seguimiento: ', standsIn: [] },
  // The subscription sweep, when a trial ends and they have not bought.
  { prefix: 'Terminó la prueba: ', standsIn: ['TRIAL'] },
  // The "Subscription expired" workflow. Once inactive, «Ahora inactivo» says the same, dated.
  { prefix: 'Recuperar: ', standsIn: ['RENEWAL'] },
  // The stale-leads sweep, when it gives the lead up.
  { prefix: 'Perdido, sin respuesta: ', standsIn: ['LOST'] },
  // The churn sweep.
  { prefix: 'Ahora inactivo: ', standsIn: ['INACTIVE'] },
];

/** Whether a task the app left about a stage no longer stands with the customer in `stage`. */
export const isMoot = (title: string, stage: Stage | null): boolean => {
  const kind = STAGE_TASKS.find((entry) => inSpanish(title).startsWith(entry.prefix));

  return !!kind && !(stage && kind.standsIn.includes(stage));
};

/** Written by the app: a person's task never passes for one, whatever its title. */
export const leftByTheApp = (task: TaskRow): boolean => task.createdBy?.source === 'APPLICATION';

/** The customer is now in `stage`: close the app's tasks about the stage they left, the ones nobody started. */
export const closeMootStageTasks = async (
  client: Client,
  { personId, stage }: { personId: string; stage: Stage | null },
): Promise<number> => {
  const tasks = (await openTasksOn(client, { personId })).filter(
    (task) => task.status === 'TODO' && leftByTheApp(task) && isMoot(task.title ?? '', stage),
  );

  for (const task of tasks) {
    await client.mutation({ updateTask: { __args: { id: task.id, data: { status: 'DONE' } }, id: true } });
  }

  return tasks.length;
};
