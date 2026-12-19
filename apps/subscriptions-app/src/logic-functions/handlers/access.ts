import { createUnlessRaced } from './race';
import { type Client } from './records';

// THE ACCESS TO THE PROVIDER'S APP, IN ITS OWN RECORD (#292)
//
// The login, password and notes of a subscription live in `subscriptionAccess`,
// one per subscription (unique index), because every workflow run kept a copy
// of the subscription's fields. Two things write it:
//   · onboarding, when the agent types them in the form (`upsertAccess`);
//   · the maintenance action that moves the old values off the subscription
//     (`moveAccess`), once per workspace.
// Neither ever returns a value: the reports carry counts only.

export type AccessData = { login?: string; password?: string; notes?: string };

export type AccessRow = {
  id: string;
  subscriptionId: string | null;
  login: string | null;
  password: string | null;
  notes: string | null;
  deletedAt: string | null;
};

/** The old fields of a subscription, as the API gives them. */
export type OldAccess = {
  id: string;
  accessUser: string | null;
  accessPassword: string | null;
  accessNotes: string | null;
};

const blank = (value: string | null | undefined): boolean => value === undefined || value === null || value.trim() === '';

/** What is worth writing: blank values are "nothing", not "empty it". */
export const accessData = ({ login, password, notes }: { login?: string | null; password?: string | null; notes?: string | null }): AccessData => ({
  ...(blank(login) ? {} : { login: (login as string).trim() }),
  // The password as typed: a space at the edges may be part of it.
  ...(blank(password) ? {} : { password: password as string }),
  ...(blank(notes) ? {} : { notes: (notes as string).trim() }),
});

const ACCESS_FIELDS = { id: true, subscriptionId: true, login: true, password: true, notes: true, deletedAt: true } as const;

const accessesOf = (result: unknown): AccessRow[] =>
  ((result as { subscriptionAccesses?: { edges?: { node: AccessRow }[] } }).subscriptionAccesses?.edges ?? []).map(
    (edge) => edge.node,
  );

// In the trash too: the unique index counts those rows, so ignoring them would
// end in a failed create.
const WITH_TRASH = { or: [{ deletedAt: { is: 'NULL' as const } }, { deletedAt: { is: 'NOT_NULL' as const } }] };

/** The access of one subscription, in the trash or not. */
export const findAccess = async (client: Client, subscriptionId: string): Promise<AccessRow | null> =>
  accessesOf(
    await client.query({
      subscriptionAccesses: {
        __args: { filter: { and: [{ subscriptionId: { eq: subscriptionId } }, WITH_TRASH] }, first: 1 },
        edges: { node: ACCESS_FIELDS },
      },
    }),
  )[0] ?? null;

const updateAccess = (client: Client, id: string, data: AccessData) =>
  client.mutation({ updateSubscriptionAccess: { __args: { id, data }, id: true } });

/**
 * The access typed in the onboarding form: created, or updated when the form
 * reused an open subscription that already had one. One in the trash is brought
 * back first: the unique index would refuse a second. Nothing typed, nothing
 * written. Returns the access id, or null.
 */
export const upsertAccess = async (
  client: Client,
  { subscriptionId, login, password }: { subscriptionId: string; login?: string | null; password?: string | null },
): Promise<string | null> => {
  const data = accessData({ login, password });

  if (Object.keys(data).length === 0) return null;

  const write = async (existing: AccessRow): Promise<string> => {
    if (existing.deletedAt) {
      await client.mutation({ restoreSubscriptionAccess: { __args: { id: existing.id }, id: true } });
    }

    await updateAccess(client, existing.id, data);

    return existing.id;
  };

  const existing = await findAccess(client, subscriptionId);

  if (existing) return write(existing);

  return createUnlessRaced(
    async () => {
      const created = await client.mutation({
        createSubscriptionAccess: { __args: { data: { ...data, subscriptionId } }, id: true },
      });

      return (created as { createSubscriptionAccess?: { id: string } }).createSubscriptionAccess?.id ?? null;
    },
    async () => {
      // Another run created it between the read and the insert: write over it.
      const again = await findAccess(client, subscriptionId);

      return again ? write(again) : null;
    },
  );
};

// MOVING THE OLD VALUES

export type MoveStep =
  | { kind: 'create'; subscriptionId: string; data: AccessData }
  | { kind: 'fill'; subscriptionId: string; accessId: string; data: AccessData; conflicts: number }
  | { kind: 'in-trash'; subscriptionId: string };

const OLD_TO_NEW = [
  ['accessUser', 'login'],
  ['accessPassword', 'password'],
  ['accessNotes', 'notes'],
] as const;

/**
 * What to do with each subscription that still has old values. Pure: the
 * report and the tests read it without the network.
 *   · no access yet → create it with the old values;
 *   · an access → fill only its empty fields. Where both have a value, the
 *     access wins: it was written after the change, so it is the newer one. The
 *     disagreement is counted;
 *   · an access in the trash → left alone, and counted: somebody removed it on
 *     purpose, and the old values stay until the owner looks.
 */
export const planMove = (subscriptions: OldAccess[], accesses: AccessRow[]): MoveStep[] => {
  const bySubscription = new Map(accesses.filter((row) => row.subscriptionId).map((row) => [row.subscriptionId as string, row]));
  const steps: MoveStep[] = [];

  for (const subscription of subscriptions) {
    const old = accessData({
      login: subscription.accessUser,
      password: subscription.accessPassword,
      notes: subscription.accessNotes,
    });

    if (Object.keys(old).length === 0) continue;

    const access = bySubscription.get(subscription.id);

    if (!access) {
      steps.push({ kind: 'create', subscriptionId: subscription.id, data: old });
      continue;
    }

    if (access.deletedAt) {
      steps.push({ kind: 'in-trash', subscriptionId: subscription.id });
      continue;
    }

    const data: AccessData = {};
    let conflicts = 0;

    for (const [, key] of OLD_TO_NEW) {
      const value = old[key];

      if (value === undefined) continue;
      if (blank(access[key])) data[key] = value;
      else if (access[key] !== value) conflicts += 1;
    }

    steps.push({ kind: 'fill', subscriptionId: subscription.id, accessId: access.id, data, conflicts });
  }

  return steps;
};

export type MoveReport = {
  ok: true;
  /** Accesses created from old values. */
  created: number;
  /** Accesses that already existed and got some empty field filled. */
  filled: number;
  /** Fields where the access and the old value disagreed: the access was kept. */
  conflicts: number;
  /** Subscriptions left as they were because their access is in the trash. */
  inTrash: number;
  /** Subscriptions whose old fields were emptied. */
  cleared: number;
  /** Subscriptions not emptied because the access did not read back as written. */
  failed: number;
};

const PAGE = 200;

type Connection<T> = { edges?: { node: T }[]; pageInfo?: { hasNextPage?: boolean | null; endCursor?: string | null } };

const allPages = async <T>(key: string, fetchPage: (after: string | null) => Promise<unknown>): Promise<T[]> => {
  const rows: T[] = [];
  let after: string | null = null;

  // A bound, not a limit anybody should reach: 100 pages of 200.
  for (let page = 0; page < 100; page += 1) {
    const connection = (((await fetchPage(after)) as Record<string, Connection<T> | undefined>)[key] ?? {}) as Connection<T>;

    rows.push(...(connection.edges ?? []).map((edge) => edge.node));

    if (!connection.pageInfo?.hasNextPage || !connection.pageInfo.endCursor) break;

    after = connection.pageInfo.endCursor;
  }

  return rows;
};

const sameAs = (row: AccessRow | null, data: AccessData): boolean =>
  !!row && Object.entries(data).every(([key, value]) => row[key as keyof AccessData] === value);

/**
 * Moves the login, password and notes off every subscription into its access,
 * then empties the old fields. Run as the app: only the app may write the old
 * fields (`writability: APPLICATION`). Pressing it twice finds nothing to do.
 */
export const moveAccess = async (client: Client): Promise<MoveReport> => {
  const subscriptions = await allPages<OldAccess>('subscriptions', (after) =>
    client.query({
      subscriptions: {
        __args: { first: PAGE, ...(after ? { after } : {}) },
        edges: { node: { id: true, accessUser: true, accessPassword: true, accessNotes: true } },
        pageInfo: { hasNextPage: true, endCursor: true },
      },
    }),
  );
  const accesses = await allPages<AccessRow>('subscriptionAccesses', (after) =>
    client.query({
      subscriptionAccesses: {
        __args: { filter: WITH_TRASH, first: PAGE, ...(after ? { after } : {}) },
        edges: { node: ACCESS_FIELDS },
        pageInfo: { hasNextPage: true, endCursor: true },
      },
    }),
  );
  const report: MoveReport = { ok: true, created: 0, filled: 0, conflicts: 0, inTrash: 0, cleared: 0, failed: 0 };

  for (const step of planMove(subscriptions, accesses)) {
    if (step.kind === 'in-trash') {
      report.inTrash += 1;
      continue;
    }

    if (step.kind === 'create') {
      await createUnlessRaced(
        () => client.mutation({ createSubscriptionAccess: { __args: { data: { ...step.data, subscriptionId: step.subscriptionId } }, id: true } }),
        async () => null,
      );
      report.created += 1;
    } else {
      report.conflicts += step.conflicts;

      if (Object.keys(step.data).length > 0) {
        await updateAccess(client, step.accessId, step.data);
        report.filled += 1;
      }
    }

    // The old fields are emptied only once the access reads back with what was
    // written: never lose a password between two records.
    if (!sameAs(await findAccess(client, step.subscriptionId), step.data)) {
      report.failed += 1;
      continue;
    }

    await client.mutation({
      updateSubscription: { __args: { id: step.subscriptionId, data: { accessUser: '', accessPassword: '', accessNotes: '' } }, id: true },
    });
    report.cleared += 1;
  }

  return report;
};
