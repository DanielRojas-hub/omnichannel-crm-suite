import { addMinutes, dayOf, timeLeft } from './dates';
import { leaveTrialEndedTask } from './funnel';
import { personName } from './names';
import { type Client, type SubscriptionRecord } from './records';

// The two time-driven passes over subscriptions.
//
// `findExpiringSubscriptions` feeds the reminder workflows: what expires within
// a window (days for paid subscriptions, minutes for trials) and has not been
// reminded for *this* expiry. `sweepSubscriptions` keeps statuses honest:
// ACTIVE with an expiry in the past becomes EXPIRED; it runs every five
// minutes so a two-hour trial expires on time, and the workflow that tells
// the customer listens to that status change. Neither sends anything itself;
// a trial that ends without a purchase leaves a task for the platform's team
// (funnel.ts, #229, #312).

export type ExpiringRecord = {
  subscriptionId: string;
  subscriptionName: string;
  personId: string | null;
  customerName: string;
  serviceName: string;
  platformName: string;
  expiresAt: string | null;
  /** `expiresAt` as a plain `YYYY-MM-DD`, for messages. */
  expiresOn: string;
  daysLeft: number;
  minutesLeft: number;
  /** `90 min`, `2 h`, `3 d`: what to write in a message. */
  timeLeft: string;
  isTrial: boolean;
};

/**
 * `ExpiringRecord` the way a workflow step declares it. The items of
 * `find-expiring-subscriptions` and the `record` of `describe-subscription`
 * are both `toRecord`, so both declare this.
 */
export const EXPIRING_RECORD = {
  type: 'object',
  properties: {
    subscriptionId: { type: 'string', label: 'Subscription id' },
    subscriptionName: { type: 'string', label: 'Subscription' },
    // What the recipient of every notice reads: "Person", like the welcome's chip.
    personId: { type: 'string', label: 'Person' },
    customerName: { type: 'string', label: 'Customer' },
    serviceName: { type: 'string', label: 'Service' },
    platformName: { type: 'string', label: 'Platform' },
    expiresAt: { type: 'string', label: 'Expires at' },
    expiresOn: { type: 'string', label: 'Expires on (date only)' },
    daysLeft: { type: 'number', label: 'Days left' },
    minutesLeft: { type: 'number', label: 'Minutes left' },
    timeLeft: { type: 'string', label: 'Time left (in words)' },
    isTrial: { type: 'boolean', label: 'Is a trial' },
  },
} as const;

// One hop (see records.ts): person, platform and service hang directly off
// the subscription, so one query carries everything the message needs.
const SELECTION = {
  id: true,
  name: true,
  status: true,
  startsAt: true,
  expiresAt: true,
  reminderSentAt: true,
  isTrial: true,
  personId: true,
  platformId: true,
  serviceId: true,
  servicePlanId: true,
  // The stage: a trial that ends without a purchase leaves the platform's team a task.
  person: { id: true, name: { firstName: true, lastName: true }, customerStatus: true },
  platform: { id: true, name: true },
  service: { id: true, name: true },
} as const;

const toRecord = (row: SubscriptionRecord, now: string): ExpiringRecord => ({
  subscriptionId: row.id,
  subscriptionName: row.name ?? '',
  personId: row.personId ?? row.person?.id ?? null,
  customerName: personName(row.person),
  serviceName: row.service?.name ?? '',
  platformName: row.platform?.name ?? '',
  expiresAt: row.expiresAt,
  expiresOn: dayOf(row.expiresAt),
  daysLeft: row.expiresAt
    ? Math.ceil((new Date(row.expiresAt).getTime() - new Date(now).getTime()) / 86_400_000)
    : 0,
  minutesLeft: row.expiresAt ? Math.ceil((new Date(row.expiresAt).getTime() - new Date(now).getTime()) / 60_000) : 0,
  timeLeft: timeLeft(row.expiresAt, now),
  isTrial: row.isTrial === true,
});

/** One subscription, shaped like the loop items: for the workflows that start from a status change. */
export const describeSubscription = async (
  client: Client,
  { subscriptionId, now = new Date().toISOString() }: { subscriptionId: string; now?: string },
): Promise<{ ok: boolean; error?: string; record: ExpiringRecord | null }> => {
  const result = await client.query({
    subscriptions: { __args: { filter: { id: { eq: subscriptionId } }, first: 1 }, edges: { node: SELECTION } },
  });
  const row = rowsOf(result)[0];

  return row ? { ok: true, record: toRecord(row, now) } : { ok: false, error: `Subscription ${subscriptionId} not found`, record: null };
};

/** Pure: which of these rows still need a reminder for their current expiry (`windowMinutes` before it). */
export const needsReminder = (row: SubscriptionRecord, windowMinutes: number): boolean => {
  if (!row.expiresAt) return false;
  if (!row.reminderSentAt) return true;

  // A reminder sent before this expiry's window opened was for a previous
  // expiry: the subscription was renewed since and deserves a fresh one.
  return new Date(row.reminderSentAt).getTime() < new Date(addMinutes(row.expiresAt, -windowMinutes)).getTime();
};

const rowsOf = (result: unknown): SubscriptionRecord[] =>
  ((result as { subscriptions?: { edges?: { node: unknown }[] } }).subscriptions?.edges ?? []).map(
    (edge) => edge.node as SubscriptionRecord,
  );

export const findExpiringSubscriptions = async (
  client: Client,
  {
    windowMinutes,
    trials = false,
    now = new Date().toISOString(),
  }: { windowMinutes: number; trials?: boolean; now?: string },
): Promise<{ ok: true; count: number; records: ExpiringRecord[]; subscriptionIds: string[] }> => {
  const until = addMinutes(now, windowMinutes);
  const result = await client.query({
    subscriptions: {
      __args: {
        filter: {
          and: [
            { status: { eq: 'ACTIVE' } },
            // Trials and paid subscriptions have different clocks: each pass takes only its own.
            trials ? { isTrial: { eq: true } } : { or: [{ isTrial: { eq: false } }, { isTrial: { is: 'NULL' } }] },
            { expiresAt: { gte: now } },
            { expiresAt: { lte: until } },
          ],
        },
        first: 200,
        orderBy: [{ expiresAt: 'AscNullsLast' }],
      },
      edges: { node: SELECTION },
    },
  });
  const rows = rowsOf(result).filter((row) => needsReminder(row, windowMinutes));

  // The reminder loops search the subscriptions by these ids: a searched
  // subscription has fields in the editor, an item of `records` has none.
  return {
    ok: true,
    count: rows.length,
    records: rows.map((row) => toRecord(row, now)),
    subscriptionIds: rows.map((row) => row.id),
  };
};

export const sweepSubscriptions = async (
  client: Client,
  { now = new Date().toISOString() }: { now?: string } = {},
): Promise<{ ok: true; checked: number; expired: number; expiredRecords: ExpiringRecord[] }> => {
  const result = await client.query({
    subscriptions: {
      __args: {
        filter: { and: [{ status: { eq: 'ACTIVE' } }, { expiresAt: { lt: now } }] },
        first: 200,
      },
      edges: { node: SELECTION },
    },
  });
  const rows = rowsOf(result);

  for (const row of rows) {
    await client.mutation({
      updateSubscription: { __args: { id: row.id, data: { status: 'EXPIRED' } }, id: true },
    });
  }

  // After all of them: the statuses are the sweep's job, and a task that cannot
  // be left must not keep the next subscription from expiring.
  for (const row of rows) await leaveTrialEndedTask(client, row, now);

  return { ok: true, checked: rows.length, expired: rows.length, expiredRecords: rows.map((row) => toRecord(row, now)) };
};
