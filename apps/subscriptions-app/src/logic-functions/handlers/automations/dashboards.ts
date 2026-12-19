import { CHAT_DASHBOARD_ATTENTION_LAYOUT, LAYOUT_DASHBOARD, LAYOUT_DASHBOARD_SALES } from 'src/constants/universal-identifiers';

// The app's dashboards live in the Dashboards section, next to the ones the
// owner draws by hand. That section lists records of the standard `dashboard`
// object, and a record only points at a page layout; the manifest ships the
// layouts (type DASHBOARD) but cannot ship records. So the installer creates
// one record per layout, idempotent by `pageLayoutId`: renaming the record is
// the owner's, and deleting it is undone by the next install.
//
// Uninstalling the app destroys the layouts but NOT those records (#67): they
// stay behind pointing at a `pageLayoutId` that no longer exists, and the next
// install adds a healthy one next to each, so every dashboard showed up twice.
// Install therefore sends to the trash, first, the records that carry a catalog
// title and point at a layout the workspace does not have — broken ones only: a
// record whose layout still exists is left alone, even with our title.
//
// The "Atención" layout comes with the Chat app. It is optional: without Chat
// the layout is not in the workspace, and that dashboard is skipped, not failed.

export type DashboardSpec = {
  key: string;
  title: string;
  purpose: string;
  pageLayoutUniversalIdentifier: string;
  /** Shipped by another app: a missing layout means that app is not installed. */
  optional?: boolean;
};

export type DashboardStatus = {
  key: string;
  title: string;
  purpose: string;
  status: 'present' | 'created' | 'missing' | 'failed' | 'skipped';
  dashboardId: string | null;
  error?: string;
  /** Broken records with this title sent to the trash by this install. */
  orphansRemoved?: number;
};

export const DASHBOARDS: DashboardSpec[] = [
  {
    key: 'overview',
    title: 'Subscriptions · Overview',
    purpose: 'What is live, what is about to lapse, who came in and what came in.',
    pageLayoutUniversalIdentifier: LAYOUT_DASHBOARD,
  },
  {
    key: 'sales',
    title: 'Subscriptions · Sales & commissions',
    purpose: 'Revenue by month, method and package; commissions by employee and team; what was paid out.',
    pageLayoutUniversalIdentifier: LAYOUT_DASHBOARD_SALES,
  },
  {
    key: 'attention',
    title: 'Chat · Atención',
    purpose: 'Open conversations, unassigned and late on the SLA; by agent, inbox and day.',
    pageLayoutUniversalIdentifier: CHAT_DASHBOARD_ATTENTION_LAYOUT,
    optional: true,
  },
];

/** The raw GraphQL caller of `graphql.ts`, injectable so the logic is testable without a server. */
export type Gql = (
  query: string,
  variables?: Record<string, unknown>,
  endpoint?: 'graphql' | 'metadata',
) => Promise<unknown>;

type LayoutRow = { id: string; universalIdentifier: string };
type DashboardRow = { id: string; title: string };

const layoutIds = async (gql: Gql): Promise<Map<string, string>> => {
  const data = (await gql('{ getPageLayouts(pageLayoutType: DASHBOARD) { id universalIdentifier } }', {}, 'metadata')) as {
    getPageLayouts?: LayoutRow[];
  };

  return new Map((data.getPageLayouts ?? []).map((row) => [row.universalIdentifier, row.id]));
};

const findDashboard = async (gql: Gql, pageLayoutId: string): Promise<DashboardRow | null> => {
  const data = (await gql(
    'query($id: UUID!) { dashboards(filter: { pageLayoutId: { eq: $id } }, first: 1) { edges { node { id title } } } }',
    { id: pageLayoutId },
  )) as { dashboards?: { edges: { node: DashboardRow }[] } };

  return data.dashboards?.edges[0]?.node ?? null;
};

/**
 * Records left behind by an uninstall: a catalog title and a `pageLayoutId` that
 * is not the id of any DASHBOARD layout in the workspace. Soft deleted with the
 * GraphQL mutation — `DELETE /rest/dashboards/:id` tries to destroy the layout
 * too, cannot find it and answers 400 `PAGE_LAYOUT_NOT_FOUND`.
 *
 * Best effort: a failure here must not stop the install from creating the
 * records that are actually missing, so it reports what it removed and no more.
 */
const removeOrphans = async (gql: Gql, specs: DashboardSpec[], existingLayoutIds: Set<string>): Promise<Map<string, number>> => {
  const removed = new Map<string, number>();

  try {
    const data = (await gql(
      'query($titles: [String!]) { dashboards(filter: { title: { in: $titles } }, first: 100) { edges { node { id title pageLayoutId } } } }',
      { titles: specs.map((spec) => spec.title) },
    )) as { dashboards?: { edges: { node: DashboardRow & { pageLayoutId: string | null } }[] } };

    for (const { node } of data.dashboards?.edges ?? []) {
      if (node.pageLayoutId && existingLayoutIds.has(node.pageLayoutId)) continue;

      await gql('mutation($id: UUID!) { deleteDashboard(id: $id) { id } }', { id: node.id });
      removed.set(node.title, (removed.get(node.title) ?? 0) + 1);
    }
  } catch {
    // Left for the next install; the records below are what matters now.
  }

  return removed;
};

const createDashboard = async (gql: Gql, spec: DashboardSpec, pageLayoutId: string): Promise<string> => {
  const data = (await gql(
    'mutation($data: DashboardCreateInput!) { createDashboard(data: $data) { id } }',
    { data: { title: spec.title, pageLayoutId } },
  )) as { createDashboard: { id: string } };

  return data.createDashboard.id;
};

const describe = (spec: DashboardSpec, status: DashboardStatus['status'], dashboardId: string | null, error?: string): DashboardStatus => ({
  key: spec.key,
  title: spec.title,
  purpose: spec.purpose,
  status,
  dashboardId,
  ...(error ? { error } : {}),
});

const NOT_SYNCED = 'The page layout is not in the workspace yet: apply the app first.';
const NOT_INSTALLED = 'It belongs to the Chat app, which is not installed.';

export const dashboardStatus = async (gql: Gql, specs: DashboardSpec[] = DASHBOARDS): Promise<DashboardStatus[]> => {
  const layouts = await layoutIds(gql);
  const statuses: DashboardStatus[] = [];

  for (const spec of specs) {
    const pageLayoutId = layouts.get(spec.pageLayoutUniversalIdentifier);

    if (!pageLayoutId) {
      statuses.push(spec.optional ? describe(spec, 'skipped', null, NOT_INSTALLED) : describe(spec, 'missing', null, NOT_SYNCED));
      continue;
    }

    const row = await findDashboard(gql, pageLayoutId);

    statuses.push(describe(spec, row ? 'present' : 'missing', row?.id ?? null));
  }

  return statuses;
};

export const installDashboards = async (gql: Gql, specs: DashboardSpec[] = DASHBOARDS): Promise<DashboardStatus[]> => {
  const layouts = await layoutIds(gql);
  const orphans = await removeOrphans(gql, specs, new Set(layouts.values()));
  const statuses: DashboardStatus[] = [];
  const withOrphans = (status: DashboardStatus): DashboardStatus => {
    const count = orphans.get(status.title);

    return count ? { ...status, orphansRemoved: count } : status;
  };

  for (const spec of specs) {
    const pageLayoutId = layouts.get(spec.pageLayoutUniversalIdentifier);

    if (!pageLayoutId) {
      statuses.push(withOrphans(spec.optional ? describe(spec, 'skipped', null, NOT_INSTALLED) : describe(spec, 'failed', null, NOT_SYNCED)));
      continue;
    }

    try {
      const row = await findDashboard(gql, pageLayoutId);

      if (row) {
        statuses.push(withOrphans(describe(spec, 'present', row.id)));
        continue;
      }

      statuses.push(withOrphans(describe(spec, 'created', await createDashboard(gql, spec, pageLayoutId))));
    } catch (caught) {
      statuses.push(withOrphans(describe(spec, 'failed', null, caught instanceof Error ? caught.message : String(caught))));
    }
  }

  return statuses;
};
