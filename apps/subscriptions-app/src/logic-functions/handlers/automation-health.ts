import { type WorkflowSpec, buildCatalog } from './automations/catalog';
import { type Client } from './records';

// HOW THE AUTOMATIONS ARE DOING, FOR THE OWNER (#242)
//
// What the owner saw of the workflows was noise: runs by the hundred, all
// green, and nothing that said whether a sweep had stopped running. Since #279
// they cannot open a workflow at all (no WORKFLOWS). Their Home lists the
// app's workflows instead: on or off, when each one last ran, when it last
// failed, and whether a scheduled one is late — the daily sweeps once went
// days without running, and only the run list could tell.
//
// Read as the app: the owner's own role cannot read workflows.

const PREFIX = 'Subscriptions · ';

/** How far back a failure still counts. */
export const FAILURE_WINDOW_DAYS = 7;

export type AutomationHealth = {
  /** The catalog's key, for the page to name it in the viewer's language; null for a workflow the catalog no longer has. */
  key: string | null;
  /** Its name without the app's prefix: what the page shows for a workflow it cannot name. */
  name: string;
  status: 'active' | 'draft' | 'inactive';
  lastRunAt: string | null;
  /** The last failed run within FAILURE_WINDOW_DAYS. */
  lastFailedAt: string | null;
  /** Scheduled, on, and it should have run by now. */
  late: boolean;
};

/** Every workflow the catalog can build, by name: the context only decides which exist, not what they are called. */
const catalogByName = (): Map<string, WorkflowSpec> =>
  new Map(
    buildCatalog({ chat: { inboxId: 'any', paymentTemplate: null, reminderTemplate: null } }).map((spec) => [spec.name, spec]),
  );

/** How often a scheduled workflow runs, in minutes; null for one that waits for an event. */
export const cadenceOf = (spec: WorkflowSpec | undefined): number | null => {
  const trigger = spec?.trigger;

  if (!trigger || trigger.type !== 'CRON') return null;
  if ('everyMinutes' in trigger) return trigger.everyMinutes;
  // The one with a pattern is the monthly reminder.
  if ('pattern' in trigger) return 31 * 1440;

  return 1440;
};

/**
 * Late: on, scheduled, and nothing since half a period more than its period,
 * plus an hour — a cron fires on the minute, and a run takes a while. One that
 * never ran counts from the day it was built.
 */
export const isLate = ({
  status,
  cadenceMinutes,
  lastRunAt,
  createdAt,
  now,
}: {
  status: AutomationHealth['status'];
  cadenceMinutes: number | null;
  lastRunAt: string | null;
  createdAt: string | null;
  now: string;
}): boolean => {
  const since = lastRunAt ?? createdAt;

  if (status !== 'active' || cadenceMinutes === null || !since) return false;

  return Date.parse(now) - Date.parse(since) > (cadenceMinutes * 1.5 + 60) * 60_000;
};

const statusOf = (statuses: string[] | null): AutomationHealth['status'] =>
  statuses?.includes('ACTIVE') ? 'active' : statuses?.includes('DRAFT') ? 'draft' : 'inactive';

type WorkflowRow = { id: string; name: string; statuses: string[] | null; createdAt: string | null };
type RunRow = { workflowId: string | null; createdAt: string };

const nodesOf = <T>(result: unknown, key: string): T[] =>
  ((result as Record<string, { edges?: { node: T }[] } | undefined>)[key]?.edges ?? []).map((edge) => edge.node);

/**
 * The app's workflows, with their last run and their last failure. The last
 * run of each is a query of its own, all at once: a workflow that runs every
 * five minutes fills any page they would share, and Twenty 2.41 neither lets a
 * query repeat a root nor honours `first` or `orderBy` on a nested relation.
 */
export const loadAutomationHealth = async (client: Client, now: string): Promise<AutomationHealth[]> => {
  const since = new Date(Date.parse(now) - FAILURE_WINDOW_DAYS * 86_400_000).toISOString();
  const [workflows, failed]: [WorkflowRow[], RunRow[]] = await Promise.all([
    client
      .query({
        workflows: {
          __args: { filter: { name: { startsWith: PREFIX } }, first: 50 },
          edges: { node: { id: true, name: true, statuses: true, createdAt: true } },
        },
      })
      .then((result: unknown) => nodesOf<WorkflowRow>(result, 'workflows')),
    client
      .query({
        workflowRuns: {
          __args: {
            filter: { and: [{ status: { eq: 'FAILED' } }, { createdAt: { gte: since } }] },
            orderBy: [{ createdAt: 'DescNullsLast' }],
            first: 200,
          },
          edges: { node: { workflowId: true, createdAt: true } },
        },
      })
      .then((result: unknown) => nodesOf<RunRow>(result, 'workflowRuns')),
  ]);
  const lastFailed = new Map<string, string>();

  for (const run of failed) {
    if (run.workflowId && !lastFailed.has(run.workflowId)) lastFailed.set(run.workflowId, run.createdAt);
  }

  const lastRuns: (string | null)[] = await Promise.all(
    workflows.map((row) =>
      client
        .query({
          workflowRuns: {
            __args: { filter: { workflowId: { eq: row.id } }, orderBy: [{ createdAt: 'DescNullsLast' }], first: 1 },
            edges: { node: { workflowId: true, createdAt: true } },
          },
        })
        .then((result: unknown) => nodesOf<RunRow>(result, 'workflowRuns')[0]?.createdAt ?? null),
    ),
  );
  const catalog = catalogByName();

  return workflows
    .map((row, index) => {
      const spec = catalog.get(row.name);
      const status = statusOf(row.statuses);
      const lastRunAt = lastRuns[index];

      return {
        key: spec?.key ?? null,
        name: row.name.startsWith(PREFIX) ? row.name.slice(PREFIX.length) : row.name,
        status,
        lastRunAt,
        lastFailedAt: lastFailed.get(row.id) ?? null,
        late: isLate({ status, cadenceMinutes: cadenceOf(spec), lastRunAt, createdAt: row.createdAt, now }),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
};
