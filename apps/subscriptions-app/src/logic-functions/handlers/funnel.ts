import { addDays, dayOf } from './dates';
import { type RouteMessage, said } from './messages';
import { type Money } from './money';
import { personName } from './names';
import { platformFromChat } from './platform-from-chat';
import {
  type Client,
  type PersonCustomerData,
  type PersonRecord,
  type SubscriptionRecord,
  listActivePlatforms,
  loadPackage,
  loadPayment,
  loadPerson,
  loadService,
  loadSubscription,
  updatePersonCustomerFields,
} from './records';
import { type LostReason, PROSPECT_STAGES, type Stage, type StageEvent, asStage, nextStage } from './stages';
import { createTaskOnce } from './tasks';

// The customer funnel, on the person (`customerStatus`, handlers/stages.ts).
//
// Until 2026-09 the funnel lived in Opportunity cards, two of them per
// customer; now there is one, on the customer. These are the same functions
// the workflows already call — same names, same inputs — with the body
// changed: a workflow step runs its function by id, so no workflow had to be
// rebuilt. Nothing here sends a message.
//
// Every stage comes from `nextStage`; every write carries only what changed,
// and a stage that moves is dated (`stageChangedAt`). Where they buy is filled
// once, when still empty: from the chat when it says it before a payment does
// — a label naming a platform, or the brand of the inbox they wrote to
// (platform-from-chat.ts) —, else from the payment or the subscription.
//
// NOBODY OWNS A CUSTOMER (#312)
// The team works in shifts, and whoever used to "look after" a customer was
// often not there when the customer wrote or a follow-up fell due. The work is
// the platform's now: any agent who sells for it handles any of its customers.
// So the tasks the moves leave go to nobody — the platform's team — and show
// on the Home of every agent who sells for the customer's platform, where one
// of them takes it (home.ts, «Tareas del equipo»).
//
// The chat objects are read through raw GraphQL (`gql`) and not the typed
// client: the app compiles and installs without the Chat app, and the typed
// client only knows the objects of the workspace it was generated against.

export type Gql = (query: string, variables?: Record<string, unknown>) => Promise<unknown>;

export type FunnelResult = {
  ok: boolean;
  error?: string;
  skipped?: string;
  /** The same as `error` and `skipped`, for the app's pages to word (messages.ts). Only on the manual moves. */
  errorMessage?: RouteMessage;
  skippedMessage?: RouteMessage;
  personId: string | null;
  /** The stage the person is in after the call. */
  stage: string | null;
  /** Whether the stage changed. */
  moved: boolean;
};

const skip = (reason: string, person: PersonRecord | null = null, message?: RouteMessage): FunnelResult => ({
  ok: true,
  skipped: reason,
  ...(message ? { skippedMessage: message } : {}),
  personId: person?.id ?? null,
  stage: person?.customerStatus ?? null,
  moved: false,
});

const failure = (error: string, message?: RouteMessage): FunnelResult => ({
  ok: false,
  error,
  ...(message ? { errorMessage: message } : {}),
  personId: null,
  stage: null,
  moved: false,
});

/** The platform, only while still empty: it is set once, and never overwritten from here. */
const fillEmpty = (person: PersonRecord, candidates: { platformId?: string | null }): Pick<PersonCustomerData, 'platformId'> =>
  !person.platformId && candidates.platformId ? { platformId: candidates.platformId } : {};

/**
 * Writes the person's new stage, dated, with whatever else comes along; only
 * what differs from what they have. `extra` is written even when the stage
 * stays: a quote is kept on a customer who does not move. Leaving Lost clears
 * the reason: a customer who came back and pays is not "lost for price" on
 * their record any more (the timeline keeps it).
 */
const movePerson = async (
  client: Client,
  person: PersonRecord,
  next: Stage | null,
  extra: PersonCustomerData,
  now: string,
): Promise<FunnelResult> => {
  const current = asStage(person.customerStatus);
  const moved = next !== null && next !== current;
  const data: PersonCustomerData = {
    ...extra,
    ...(moved ? { customerStatus: next, stageChangedAt: now } : {}),
    ...(moved && current === 'LOST' ? { lostReason: null } : {}),
  };

  if (!moved) delete data.lostReason;
  if (Object.keys(data).length > 0) await updatePersonCustomerFields(client, person.id, data);

  return { ok: true, personId: person.id, stage: moved ? next : person.customerStatus, moved };
};

// ── chat side, through raw GraphQL ──────────────────────────────────────────

type ConversationRow = {
  id: string;
  personId: string | null;
  assigneeMemberId: string | null;
  chatInboxId: string | null;
  labels: string[] | null;
  createdAt: string | null;
};

const loadConversation = async (gql: Gql, id: string): Promise<ConversationRow | null> => {
  const data = (await gql(
    'query($id: UUID!) { chatConversations(filter: { id: { eq: $id } }, first: 1) { edges { node { id personId assigneeMemberId chatInboxId labels createdAt } } } }',
    { id },
  )) as { chatConversations?: { edges?: { node: ConversationRow }[] } };

  return data.chatConversations?.edges?.[0]?.node ?? null;
};

/**
 * The brand typed on the inbox, if any. A Chat app older than the field has
 * none to give, and that is no reason to leave a lead unopened: any error
 * here is "no brand".
 */
const inboxBrand = async (gql: Gql, inboxId: string): Promise<string | null> => {
  try {
    const data = (await gql('query($id: UUID!) { chatInboxes(filter: { id: { eq: $id } }, first: 1) { edges { node { brand } } } }', {
      id: inboxId,
    })) as { chatInboxes?: { edges?: { node: { brand?: string | null } }[] } };

    return data.chatInboxes?.edges?.[0]?.node.brand?.trim() || null;
  } catch {
    return null;
  }
};

/** The platform the chat gives a person who has none: a label naming one, else the inbox's brand. */
const platformOfChat = async (
  client: Client,
  gql: Gql,
  person: PersonRecord,
  { labels, inboxId }: { labels: string[]; inboxId: string | null },
): Promise<string | null> => {
  if (person.platformId) return null;

  const brand = inboxId ? await inboxBrand(gql, inboxId) : null;

  if (labels.length === 0 && !brand) return null;

  return platformFromChat({ labels, brand }, await listActivePlatforms(client));
};

// ── the moves ───────────────────────────────────────────────────────────────

/**
 * A conversation opens a lead: a stranger, or a lost lead who writes again.
 * Runs on `chatConversation.created` and on the update that links it to a
 * person (the link often arrives after the row). An older catalog also ran it
 * on every assignment, to make the first assignee the owner; with no owner
 * (#312) such a call only repeats this.
 *
 * "A new conversation" is one that began after the person was lost: an old
 * one linked late does not bring a lost lead back.
 */
export const openLead = async (
  client: Client,
  gql: Gql,
  { conversationId, now = new Date().toISOString() }: { conversationId: string; now?: string },
): Promise<FunnelResult> => {
  const conversation = await loadConversation(gql, conversationId);

  if (!conversation) return failure(`Conversation ${conversationId} not found`);
  if (!conversation.personId) return skip('the conversation has no person yet');

  const person = await loadPerson(client, conversation.personId);

  if (!person) return failure(`Person ${conversation.personId} not found`);

  const isNew = !person.stageChangedAt || !conversation.createdAt || conversation.createdAt > person.stageChangedAt;
  const next = nextStage(asStage(person.customerStatus), { kind: 'conversation', isNew });
  const platformId = await platformOfChat(client, gql, person, { labels: conversation.labels ?? [], inboxId: conversation.chatInboxId });

  return movePerson(
    client,
    person,
    next,
    {
      ...fillEmpty(person, { platformId }),
      // A lead with no date yet counts from today.
      ...(next === 'LEAD' && !person.stageChangedAt ? { stageChangedAt: now } : {}),
    },
    now,
  );
};

/** Chatwoot labels the agent applies from the inbox, and what each one means. */
export const LABEL_EVENTS: Record<string, 'quote' | 'trial' | 'lost'> = {
  cotizado: 'quote',
  quoted: 'quote',
  prueba: 'trial',
  trial: 'trial',
  perdido: 'lost',
  lost: 'lost',
};

/**
 * The agent tags the conversation in Chatwoot; the customer moves. Labels never
 * touch a live customer. The other labels may name a platform: a person without
 * one gets it, whatever their stage. Only labels here — the inbox's brand came
 * with the conversation, in `openLead`.
 */
export const syncLabels = async (
  client: Client,
  gql: Gql,
  { conversationId, now = new Date().toISOString() }: { conversationId: string; now?: string },
): Promise<FunnelResult> => {
  const conversation = await loadConversation(gql, conversationId);

  if (!conversation) return failure(`Conversation ${conversationId} not found`);

  const labels = conversation.labels ?? [];
  const kind = labels.map((label) => LABEL_EVENTS[label.trim().toLowerCase()]).find((value) => !!value);
  const others = labels.filter((label) => !LABEL_EVENTS[label.trim().toLowerCase()]);

  if (!kind && others.length === 0) return skip('no funnel label on the conversation');
  if (!conversation.personId) return skip('the conversation has no person');

  const person = await loadPerson(client, conversation.personId);

  if (!person) return failure(`Person ${conversation.personId} not found`);

  const platform = fillEmpty(person, {
    platformId: others.length > 0 ? await platformOfChat(client, gql, person, { labels: others, inboxId: null }) : null,
  });
  const current = asStage(person.customerStatus);
  const next = kind ? nextStage(current, { kind }) : current;

  if (next === current && !platform.platformId) {
    return skip(kind ? `the label does not move a person who is ${current ?? 'without a stage'}` : 'no funnel label on the conversation', person);
  }

  return movePerson(client, person, next, { ...platform, ...(next === 'LOST' ? { lostReason: 'OTHER' } : {}) }, now);
};

/** The person behind an opportunity: the forms opened on a card before the funnel moved still send one. */
const personOfOpportunity = async (client: Client, opportunityId: string): Promise<string | null> => {
  const result = await client.query({
    opportunities: { __args: { filter: { id: { eq: opportunityId } }, first: 1 }, edges: { node: { pointOfContactId: true } } },
  });

  return (result as { opportunities?: { edges?: { node: { pointOfContactId?: string | null } }[] } }).opportunities?.edges?.[0]?.node
    .pointOfContactId ?? null;
};

/**
 * The manual moves: "Quote sent" (with the package and amount), "Mark lost"
 * (with a reason), and any stage set by hand. A quote is kept even on a
 * customer who does not move: an active customer can be quoted another
 * service. Lost is for prospects only.
 */
export const moveStage = async (
  client: Client,
  {
    personId,
    opportunityId,
    stage,
    pricePackageId,
    amount,
    lostReason,
    currencyCode,
    now = new Date().toISOString(),
  }: {
    personId?: string | null;
    opportunityId?: string | null;
    stage: Stage;
    pricePackageId?: string | null;
    amount?: number | null;
    lostReason?: LostReason | null;
    currencyCode: string;
    now?: string;
  },
): Promise<FunnelResult> => {
  const id = personId ?? (opportunityId ? await personOfOpportunity(client, opportunityId) : null);

  if (!id) {
    return opportunityId
      ? failure(`Opportunity ${opportunityId} has no person`, said('NOT_FOUND', { thing: 'PERSON' }))
      : failure('person is required', said('REQUIRED'));
  }

  const person = await loadPerson(client, id);

  if (!person) return failure(`Person ${id} not found`, said('NOT_FOUND', { thing: 'PERSON' }));

  const pricePackage = pricePackageId ? await loadPackage(client, pricePackageId) : null;

  if (pricePackageId && !pricePackage) return failure(`Package ${pricePackageId} not found`, said('NOT_FOUND', { thing: 'PACKAGE' }));

  const service = pricePackage?.servicePlan?.serviceId ? await loadService(client, pricePackage.servicePlan.serviceId) : null;
  const money: Money | null =
    typeof amount === 'number' && Number.isFinite(amount)
      ? { amountMicros: Math.round(amount * 1_000_000), currencyCode: pricePackage?.price?.currencyCode ?? currencyCode }
      : (pricePackage?.price ?? null);
  const current = asStage(person.customerStatus);

  // A quote is selling, and a blocked customer is not sold to (#224): the
  // stage stayed, but the quote was written on them all the same.
  if (stage === 'QUOTED' && current === 'BLOCKED') {
    return failure(
      `${personName(person) || 'The person'} is blocked: no quote is registered for them`,
      said('CUSTOMER_BLOCKED', { customer: personName(person) }),
    );
  }

  const next =
    stage === 'QUOTED' ? nextStage(current, { kind: 'quote' }) : stage === 'LOST' ? nextStage(current, { kind: 'lost' }) : stage;

  if (stage === 'LOST' && next !== 'LOST') {
    return skip(`only a lead can be lost; this person is ${current ?? 'without a stage'}`, person, said('ONLY_LEAD_CAN_BE_LOST', { stage: current ?? '' }));
  }

  return movePerson(
    client,
    person,
    next,
    {
      ...(stage === 'QUOTED' && pricePackage ? { quotedPackageId: pricePackage.id } : {}),
      ...(stage === 'QUOTED' && money ? { quotedAmount: money } : {}),
      ...(next === 'LOST' ? { lostReason: lostReason ?? 'OTHER' } : {}),
      ...fillEmpty(person, { platformId: service?.platformId }),
    },
    now,
  );
};

/**
 * Whether another paid subscription of the person is still up for renewal:
 * expiring within the reminder window, or expired within the grace days. A
 * customer up for renewal who pays one of two stays up for renewal.
 */
const otherRenewalDue = async (
  client: Client,
  { personId, subscriptionId, now, expiryReminderDays, graceDays }: { personId: string; subscriptionId: string; now: string; expiryReminderDays: number; graceDays: number },
): Promise<boolean> => {
  const result = await client.query({
    subscriptions: {
      __args: {
        filter: {
          and: [
            { personId: { eq: personId } },
            { id: { neq: subscriptionId } },
            { or: [{ isTrial: { eq: false } }, { isTrial: { is: 'NULL' } }] },
            {
              or: [
                { and: [{ status: { eq: 'ACTIVE' } }, { expiresAt: { lte: addDays(now, expiryReminderDays) } }] },
                { and: [{ status: { eq: 'EXPIRED' } }, { expiresAt: { gte: addDays(now, -graceDays) } }] },
              ],
            },
          ],
        },
        first: 1,
      },
      totalCount: true,
    },
  });

  return ((result as { subscriptions?: { totalCount?: number | null } }).subscriptions?.totalCount ?? 0) > 0;
};

export type PaymentForFunnel = {
  person: PersonRecord;
  subscriptionId: string;
  platformId: string | null;
  amountMicros: number;
};

/**
 * Where an applied payment leaves its customer: a free one puts a prospect on
 * trial; a paid one makes a customer from anywhere but BLOCKED — with the
 * first paid day as `customerSince` — except one up for renewal of something
 * else too. Shared by `apply-payment` (right after the payment is applied) and
 * `funnel-apply-payment` (the workflow on `appliedAt`), so the second finds
 * nothing to do.
 */
export const moveAfterPayment = async (
  client: Client,
  payment: PaymentForFunnel,
  { now, expiryReminderDays, graceDays }: { now: string; expiryReminderDays: number; graceDays: number },
): Promise<FunnelResult & { becameCustomer: boolean }> => {
  const { person } = payment;
  const current = asStage(person.customerStatus);
  const paid = payment.amountMicros > 0;
  const renewalStillDue =
    paid && current === 'RENEWAL'
      ? await otherRenewalDue(client, { personId: person.id, subscriptionId: payment.subscriptionId, now, expiryReminderDays, graceDays })
      : false;
  const next = nextStage(current, { kind: 'payment', amountMicros: payment.amountMicros, renewalStillDue });
  const result = await movePerson(
    client,
    person,
    next,
    {
      ...fillEmpty(person, { platformId: payment.platformId }),
      ...(paid && !person.customerSince ? { customerSince: dayOf(now) } : {}),
    },
    now,
  );

  return { ...result, becameCustomer: paid && next === 'ACTIVE' && current !== 'ACTIVE' && current !== 'RENEWAL' };
};

/**
 * The workflow on `appliedAt`: the same move as `apply-payment`, for a payment
 * applied some other way. The stage is dated when the payment was applied.
 */
export const applyPaymentToFunnel = async (
  client: Client,
  { paymentId, expiryReminderDays, graceDays }: { paymentId: string; expiryReminderDays: number; graceDays: number },
): Promise<FunnelResult> => {
  const payment = await loadPayment(client, paymentId);

  if (!payment) return failure(`Payment ${paymentId} not found`);
  if (!payment.appliedAt) return skip('the payment has not been applied yet');

  const subscription = payment.subscription;

  if (!subscription?.person) return skip('the payment has no subscription with a person');

  return moveAfterPayment(
    client,
    {
      person: subscription.person,
      subscriptionId: subscription.id,
      platformId: subscription.platformId,
      amountMicros: payment.amount?.amountMicros ?? 0,
    },
    { now: payment.appliedAt, expiryReminderDays, graceDays },
  );
};

type StaleRow = PersonRecord & { createdAt: string | null };

/**
 * Prospects nobody moved: after `staleDays` in the same stage a follow-up task
 * for the platform's team, after twice that they are lost (no response) and the
 * team gets a task dated that day, so the lead does not leave the Home in
 * silence (#229). The follow-up closes with the move (tasks.ts). A lead without
 * a stage date counts from the day it was created.
 */
export const staleLeads = async (
  client: Client,
  { staleDays, now = new Date().toISOString() }: { staleDays: number; now?: string },
): Promise<{ ok: true; checked: number; tasks: number; lost: number }> => {
  const staleBefore = addDays(now, -staleDays);
  const result = await client.query({
    people: {
      __args: {
        filter: {
          and: [
            { customerStatus: { in: [...PROSPECT_STAGES] } },
            { or: [{ stageChangedAt: { lt: staleBefore } }, { and: [{ stageChangedAt: { is: 'NULL' } }, { createdAt: { lt: staleBefore } }] }] },
          ],
        },
        first: 200,
      },
      edges: {
        node: {
          id: true,
          name: { firstName: true, lastName: true },
          customerStatus: true,
          stageChangedAt: true,
          createdAt: true,
        },
      },
    },
  });
  const rows = ((result as { people?: { edges?: { node: StaleRow }[] } }).people?.edges ?? []).map((edge) => edge.node);
  const lostBefore = addDays(now, -2 * staleDays);
  let tasks = 0;
  let lost = 0;

  for (const person of rows) {
    const since = person.stageChangedAt ?? person.createdAt ?? now;
    const targets = { personId: person.id };

    if (since < lostBefore) {
      await movePerson(client, person, nextStage(asStage(person.customerStatus), { kind: 'lost' }), { lostReason: 'NO_RESPONSE' }, now);
      lost += 1;

      const told = await createTaskOnce(client, {
        title: `Perdido, sin respuesta: ${personName(person) || 'lead'}`,
        body: `Sin movimiento desde el ${dayOf(since)}: el barrido diario lo dio por perdido (sin respuesta). Si vuelve a escribir, muévelo otra vez en el embudo.`,
        dueAt: now,
        targets,
      });

      if (told.created) tasks += 1;
      continue;
    }

    const task = await createTaskOnce(client, {
      title: `Seguimiento: ${personName(person) || 'lead'}`,
      body: `Sin movimiento desde el ${dayOf(since)}. Contesta la conversación, o mueve al cliente en el embudo.`,
      dueAt: addDays(now, 1),
      targets,
    });

    if (task.created) tasks += 1;
  }

  return { ok: true, checked: rows.length, tasks, lost };
};

/**
 * A paid subscription is about to expire: its customer is up for renewal. The
 * reminder loop calls this once per subscription it reminds.
 */
export const openRenewal = async (
  client: Client,
  { subscriptionId, now = new Date().toISOString() }: { subscriptionId: string; now?: string },
): Promise<FunnelResult> => {
  const subscription = await loadSubscription(client, subscriptionId);

  if (!subscription) return failure(`Subscription ${subscriptionId} not found`);
  if (!subscription.person) return skip('the subscription has no person');
  if (subscription.isTrial) return skip('trials are not renewed, they are sold');

  const person = subscription.person;

  return movePerson(
    client,
    person,
    nextStage(asStage(person.customerStatus), { kind: 'expiring' }),
    fillEmpty(person, { platformId: subscription.platformId }),
    now,
  );
};

/** What each value the workflows send meant on the old renewal cards, as an event on the customer. */
const SUBSCRIPTION_EVENTS: Record<'AT_RISK' | 'CHURNED' | 'WON', StageEvent> = {
  AT_RISK: { kind: 'expired' },
  CHURNED: { kind: 'lapsed' },
  WON: { kind: 'payment', amountMicros: 1 },
};

/** A subscription changed state: expired (the workflow sends AT_RISK), churned or won back. */
export const moveBySubscription = async (
  client: Client,
  { subscriptionId, stage, now = new Date().toISOString() }: { subscriptionId: string; stage: 'AT_RISK' | 'CHURNED' | 'WON'; now?: string },
): Promise<FunnelResult> => {
  const subscription = await loadSubscription(client, subscriptionId);

  if (!subscription) return failure(`Subscription ${subscriptionId} not found`);
  if (!subscription.person) return skip('the subscription has no person');
  if (subscription.isTrial && stage !== 'WON') return skip('a trial is not renewed: the stale-leads sweep follows it');

  const person = subscription.person;

  return movePerson(client, person, nextStage(asStage(person.customerStatus), SUBSCRIPTION_EVENTS[stage]), {}, now);
};

/**
 * Customers with nothing live, past the grace days after their last expiry,
 * become inactive: up for renewal, or still active because nobody moved them.
 * The platform's team gets a task dated that day: they leave the Home and the
 * funnel, and used to do it in silence (#229). Starts from the paid
 * subscriptions expired before the grace deadline, newest first; a customer
 * already inactive is not looked at again.
 */
export const churn = async (
  client: Client,
  { graceDays, now = new Date().toISOString() }: { graceDays: number; now?: string },
): Promise<{ ok: true; checked: number; inactive: number; tasks: number }> => {
  const deadline = addDays(now, -graceDays);
  const expired = await client.query({
    subscriptions: {
      __args: {
        filter: {
          and: [
            { status: { eq: 'EXPIRED' } },
            { expiresAt: { lt: deadline } },
            { or: [{ isTrial: { eq: false } }, { isTrial: { is: 'NULL' } }] },
          ],
        },
        first: 200,
        orderBy: [{ expiresAt: 'DescNullsLast' }],
      },
      edges: { node: { id: true, personId: true } },
    },
  });
  const personIds = [
    ...new Set(
      ((expired as { subscriptions?: { edges?: { node: { personId?: string | null } }[] } }).subscriptions?.edges ?? [])
        .map((edge) => edge.node.personId)
        .filter((id): id is string => !!id),
    ),
  ];
  let checked = 0;
  let inactive = 0;
  let tasks = 0;

  for (const personId of personIds) {
    const person = await loadPerson(client, personId);
    const current = asStage(person?.customerStatus);

    if (!person || (current !== 'ACTIVE' && current !== 'RENEWAL')) continue;

    checked += 1;

    // Nothing live, and nothing that lapsed within the grace days.
    const recent = await client.query({
      subscriptions: {
        __args: {
          filter: { and: [{ personId: { eq: personId } }, { or: [{ status: { eq: 'ACTIVE' } }, { expiresAt: { gte: deadline } }] }] },
          first: 1,
        },
        totalCount: true,
      },
    });

    if (((recent as { subscriptions?: { totalCount?: number | null } }).subscriptions?.totalCount ?? 0) > 0) continue;

    const result = await movePerson(client, person, nextStage(current, { kind: 'lapsed' }), {}, now);

    if (!result.moved) continue;

    inactive += 1;

    const task = await createTaskOnce(client, {
      title: `Ahora inactivo: ${personName(person) || 'cliente'}`,
      body: `Nada renovado en los ${graceDays} días siguientes al último vencimiento: el barrido diario lo pasó a Inactivo. Llámale o escríbele para recuperarlo, y registra el pago cuando vuelva.`,
      dueAt: now,
      targets: { personId },
    });

    if (task.created) tasks += 1;
  }

  return { ok: true, checked, inactive, tasks };
};

/**
 * A free trial ran out (the subscription sweep, expiring.ts). If they have not
 * bought — still on trial — the platform's team gets a task dated that day:
 * nothing else happens, and the prospect used to hang there until the
 * stale-leads sweep gave them up (#229). The stage stays: what comes next,
 * a quote or a loss, is theirs to decide.
 */
export const leaveTrialEndedTask = async (
  client: Client,
  subscription: Pick<SubscriptionRecord, 'id' | 'isTrial' | 'person' | 'service'>,
  now: string,
): Promise<boolean> => {
  const person = subscription.person;

  if (!subscription.isTrial || !person || asStage(person.customerStatus) !== 'TRIAL') return false;

  const service = subscription.service?.name?.trim();
  const task = await createTaskOnce(client, {
    title: `Terminó la prueba: ${personName(person) || 'cliente'}`,
    body: `La prueba gratuita${service ? ` de ${service}` : ''} terminó y no ha comprado. Pregúntale cómo le fue y ofrécele un paquete.`,
    dueAt: now,
    targets: { personId: person.id, subscriptionId: subscription.id },
  });

  return task.created;
};
