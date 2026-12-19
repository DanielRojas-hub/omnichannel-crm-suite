import { CoreApiClient } from 'twenty-client-sdk/core';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { RestApiClient } from 'twenty-client-sdk/rest';

import {
  CHAT_INBOX_PAGE_LAYOUT,
  FORM_FOLLOW_UP_FRONT_COMPONENT,
  FORM_MARK_LOST_FRONT_COMPONENT,
  FORM_ONBOARD_FRONT_COMPONENT,
  FORM_PAY_TEAM_FRONT_COMPONENT,
  FORM_QUOTE_FRONT_COMPONENT,
  FORM_REGISTER_PAYMENT_FRONT_COMPONENT,
  VIEW_COMMISSIONS_PENDING,
  VIEW_CUSTOMER_FUNNEL,
  VIEW_MY_TASKS,
  VIEW_PAYMENTS_WITHOUT_COMMISSION,
  VIEW_SUBSCRIPTIONS_EXPIRING,
  VIEW_SUBSCRIPTIONS_TRIALS,
  VIEW_TASKS_UNASSIGNED,
} from 'src/constants/universal-identifiers';
import type { HomeSummary } from 'src/logic-functions/handlers/home';
import { subscriptionToRenew } from 'src/logic-functions/handlers/renewal';
import { postRoute } from 'src/ui/forms-api';
import { claimArgs, claimOutcome, localWindow } from 'src/ui/home-logic';

// What the Home page reads. The day comes from the home-summary route; the
// forms, views and pages it opens are found by their universal identifiers,
// once, because the host wants the ids this workspace gave them.

export type HomeAnswer = HomeSummary | { ok: false; error?: string };

export const loadHome = async (platformId: string | null): Promise<HomeAnswer> =>
  (await postRoute('home-summary', { platformId, ...localWindow(new Date()) })) as HomeAnswer;

/** The owner's setup steps of the «Team and platforms» card (#240, setup.logic-function.ts). */
export type SetupAnswer = {
  ok: boolean;
  code?: string;
  error?: string;
  employeeId?: string;
  created?: boolean | number;
  renamed?: number;
  skipped?: number;
};

export const runSetup = async (
  action: 'create-employee' | 'sync-employee-names' | 'platform-views' | 'label-notes',
  member?: string,
): Promise<SetupAnswer> => (await postRoute('setup', { action, ...(member ? { member } : {}) })) as SetupAnswer;

/** What the Chat app answers when asked to create labels (its `chat-create-labels`). */
export type CreateLabelsAnswer = {
  ok: boolean;
  code?: string;
  error?: string;
  created?: string[];
  existing?: string[];
  invalid?: string[];
  failed?: { title: string; status: number }[];
};

/**
 * Creates in Chatwoot the chat labels that are missing (#282), through the Chat
 * app's route: the labels and the Chatwoot account are Chat's. Only an admin
 * passes there (Applications). Not `postRoute`, which is this app's routes.
 * Without Chat, or with a Chat older than the route, the call fails and says so.
 */
export const createChatLabels = async (labels: { title: string; description: string | null }[]): Promise<CreateLabelsAnswer> => {
  try {
    return (await new RestApiClient().post('/s/chat/create-labels', { labels })) as CreateLabelsAnswer;
  } catch (caught) {
    return { ok: false, code: 'NO_CHAT_ROUTE', error: caught instanceof Error ? caught.message : String(caught) };
  }
};

export type FormKey = 'quote' | 'lost' | 'followUp' | 'payment' | 'onboard' | 'payTeam';

export type HomeTargets = {
  forms: Partial<Record<FormKey, string>>;
  /** People › Customer funnel: every platform's, now that nobody owns a customer (#312). */
  funnelViewId: string | null;
  myTasksViewId: string | null;
  /** Payments › Sales without commission, for the owner's line under "This month". */
  withoutCommissionViewId: string | null;
  /** Subscriptions › Expiring in 7 days, which counts today too (#252). */
  expiringViewId: string | null;
  trialsViewId: string | null;
  /** Tasks › Unassigned: the team's, every platform's (#312). */
  teamTasksViewId: string | null;
  /** Commissions › Pending, for the owner's "Commissions to pay". */
  pendingCommissionsViewId: string | null;
  /** The Chat inbox page; null without Chat. */
  inboxPageId: string | null;
};

/** What a page has to go on when the lookup fails: no buttons that lead anywhere. */
export const NO_TARGETS: HomeTargets = {
  forms: {},
  funnelViewId: null,
  myTasksViewId: null,
  withoutCommissionViewId: null,
  expiringViewId: null,
  trialsViewId: null,
  teamTasksViewId: null,
  pendingCommissionsViewId: null,
  inboxPageId: null,
};

const FORMS: Record<FormKey, string> = {
  quote: FORM_QUOTE_FRONT_COMPONENT,
  lost: FORM_MARK_LOST_FRONT_COMPONENT,
  followUp: FORM_FOLLOW_UP_FRONT_COMPONENT,
  payment: FORM_REGISTER_PAYMENT_FRONT_COMPONENT,
  onboard: FORM_ONBOARD_FRONT_COMPONENT,
  payTeam: FORM_PAY_TEAM_FRONT_COMPONENT,
};

type Identified = { id: string; universalIdentifier?: string | null };

/** Every lookup on its own: one that fails leaves its buttons out, not the page. */
export const loadTargets = async (): Promise<HomeTargets> => {
  const client = new MetadataApiClient();
  const [components, views, pages] = await Promise.all([
    client.query({ frontComponents: { id: true, universalIdentifier: true } }).catch(() => null),
    client.query({ getViews: { id: true, universalIdentifier: true } }).catch(() => null),
    client.query({ getPageLayouts: { __args: { pageLayoutType: 'STANDALONE_PAGE' }, id: true, universalIdentifier: true } }).catch(() => null),
  ]);
  const idOf = (rows: unknown, universalIdentifier: string): string | null =>
    ((rows ?? []) as Identified[]).find((row) => row.universalIdentifier === universalIdentifier)?.id ?? null;
  const componentRows = (components as { frontComponents?: unknown } | null)?.frontComponents;
  const viewRows = (views as { getViews?: unknown } | null)?.getViews;
  const forms: Partial<Record<FormKey, string>> = {};

  for (const [key, universalIdentifier] of Object.entries(FORMS) as [FormKey, string][]) {
    const id = idOf(componentRows, universalIdentifier);

    if (id) forms[key] = id;
  }

  return {
    forms,
    funnelViewId: idOf(viewRows, VIEW_CUSTOMER_FUNNEL),
    myTasksViewId: idOf(viewRows, VIEW_MY_TASKS),
    withoutCommissionViewId: idOf(viewRows, VIEW_PAYMENTS_WITHOUT_COMMISSION),
    expiringViewId: idOf(viewRows, VIEW_SUBSCRIPTIONS_EXPIRING),
    trialsViewId: idOf(viewRows, VIEW_SUBSCRIPTIONS_TRIALS),
    teamTasksViewId: idOf(viewRows, VIEW_TASKS_UNASSIGNED),
    pendingCommissionsViewId: idOf(viewRows, VIEW_COMMISSIONS_PENDING),
    inboxPageId: idOf((pages as { getPageLayouts?: unknown } | null)?.getPageLayouts, CHAT_INBOX_PAGE_LAYOUT),
  };
};

/** The subscription a payment for this customer renews (renewal.ts); null when they have none to renew. */
export const subscriptionToRenewOf = async (personId: string): Promise<string | null> => {
  const result = await new CoreApiClient().query({
    subscriptions: {
      __args: {
        filter: { and: [{ personId: { eq: personId } }, { isTrial: { eq: false } }, { status: { in: ['ACTIVE', 'EXPIRED'] } }] },
        first: 20,
      },
      edges: { node: { id: true, status: true, expiresAt: true } },
    },
  });
  const rows = ((result as { subscriptions?: { edges?: { node: { id: string; status: string | null; expiresAt: string | null } }[] } }).subscriptions?.edges ?? []).map(
    (edge) => edge.node,
  );

  return subscriptionToRenew(rows)?.id ?? null;
};

/**
 * «I'll take it»: one of the team's tasks becomes the caller's (#312), only
 * while nobody has it (home-logic.ts), so two agents on the same task do not
 * take it from each other: the second one hears that somebody already did.
 */
export const claimTask = async (taskId: string, memberId: string): Promise<'taken' | 'already' | 'failed'> => {
  try {
    const result = await new CoreApiClient().mutation({ updateTasks: { __args: claimArgs(taskId, memberId), id: true } });

    return claimOutcome((result as { updateTasks?: unknown }).updateTasks);
  } catch {
    return 'failed';
  }
};
