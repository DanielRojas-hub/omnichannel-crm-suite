import { CoreApiClient } from 'twenty-client-sdk/core';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { RestApiClient } from 'twenty-client-sdk/rest';

import { type Catalog, type Money, fullName, peopleQuery, phoneText } from 'src/ui/forms-logic';

// What the agent's forms read and send.
//
// Reads go through the typed client with the caller's own token, so they see
// what the caller's role sees. Never select `platform.commissionRate`: the
// Agent role hides it, and a query that selects a hidden field is refused
// whole. Sends go to the app's routes, which act with the caller's role
// intersected with the app's — the same checks as anywhere else in Twenty.
//
// Row types are declared instead of inferred: the typed client exists only
// once the app is applied, so a first build in a clean workspace (CI) checks
// against the generic package.

type Connection<T> = { edges?: { node: T }[] } | null | undefined;

const nodes = <T>(connection: unknown): T[] => ((connection as Connection<T>)?.edges ?? []).map((edge) => edge.node);

export type PersonBrief = {
  id: string;
  name: string;
  priceTier: string | null;
  /** An email or a phone, to tell two people with the same name apart. */
  contact: string | null;
  /** The last quote: the forms that sell start from it. */
  quotedPackageId: string | null;
  quotedAmount: Money | null;
  /** Where they are in the funnel: nothing is sold to a BLOCKED one (#224). */
  stage: string | null;
};

type RawMoney = { amountMicros: number | string | null; currencyCode: string | null } | null;

type PersonRow = {
  id: string;
  name: { firstName: string | null; lastName: string | null } | null;
  priceTier: string | null;
  emails: { primaryEmail: string | null } | null;
  phones: { primaryPhoneNumber: string | null; primaryPhoneCallingCode: string | null } | null;
  quotedPackageId: string | null;
  quotedAmount: RawMoney;
  customerStatus: string | null;
};

const PERSON = {
  id: true,
  name: { firstName: true, lastName: true },
  priceTier: true,
  emails: { primaryEmail: true },
  phones: { primaryPhoneNumber: true, primaryPhoneCallingCode: true },
  quotedPackageId: true,
  quotedAmount: { amountMicros: true, currencyCode: true },
  customerStatus: true,
} as const;

// Twenty serializes `amountMicros` as a number or a numeric string depending on
// the path; the forms only ever divide it.
const money = (price: RawMoney): Money | null =>
  price && price.amountMicros !== null && price.amountMicros !== '' && Number.isFinite(Number(price.amountMicros))
    ? { amountMicros: Number(price.amountMicros), currencyCode: price.currencyCode }
    : null;

const brief = (row: PersonRow): PersonBrief => {
  const phone = phoneText(row.phones);

  return {
    id: row.id,
    name: fullName(row.name),
    priceTier: row.priceTier,
    contact: row.emails?.primaryEmail || phone,
    quotedPackageId: row.quotedPackageId ?? null,
    quotedAmount: money(row.quotedAmount ?? null),
    stage: row.customerStatus ?? null,
  };
};

/** The whole price list in one query: it is small, and the pickers cascade over it. */
export const loadCatalog = async (): Promise<Catalog> => {
  const result = await new CoreApiClient().query({
    services: {
      __args: { first: 200 },
      edges: { node: { id: true, name: true, isActive: true, sortOrder: true, platform: { id: true, name: true } } },
    },
    servicePlans: {
      __args: { first: 200 },
      edges: { node: { id: true, name: true, serviceId: true, isActive: true, sortOrder: true } },
    },
    pricePackages: {
      __args: { first: 200 },
      edges: {
        node: {
          id: true,
          name: true,
          servicePlanId: true,
          priceTier: true,
          isActive: true,
          sortOrder: true,
          price: { amountMicros: true, currencyCode: true },
        },
      },
    },
  });

  type PackageRow = Omit<Catalog['packages'][number], 'price'> & { price: RawMoney };

  return {
    services: nodes<Catalog['services'][number]>(result.services),
    plans: nodes<Catalog['plans'][number]>(result.servicePlans),
    packages: nodes<PackageRow>(result.pricePackages).map((row) => ({ ...row, price: money(row.price) })),
  };
};

export const loadPerson = async (id: string): Promise<PersonBrief | null> => {
  const result = await new CoreApiClient().query({
    people: { __args: { filter: { id: { eq: id } }, first: 1 }, edges: { node: PERSON } },
  });
  const row = nodes<PersonRow>(result.people)[0];

  return row ? brief(row) : null;
};

/** A person found by the search, with what tells two of the same name apart: contact, stage and platform (#241). */
export type PersonHit = PersonBrief & { platform: string | null };

/** How many a search brings; one more says there are more than it shows. */
export const SEARCH_LIMIT = 20;

const HIT = {
  ...PERSON,
  platform: { name: true, code: true },
} as const;

type HitRow = PersonRow & {
  platform: { name: string | null; code: string | null } | null;
};

/**
 * People by name, email or phone, for the alta and Home. A phone by its digits
 * (`peopleQuery`); several words, every one in some field. Throws when the
 * search fails: «nobody» and «could not search» are not the same answer (#241).
 */
export const searchPeople = async (term: string): Promise<{ hits: PersonHit[]; more: boolean }> => {
  const query = peopleQuery(term);

  if (query.kind === 'none') return { hits: [], more: false };

  const filter =
    query.kind === 'phone'
      ? { phones: { primaryPhoneNumber: { ilike: `%${query.digits}%` } } }
      : {
          and: query.words.map((word) => ({
            or: [
              { name: { firstName: { ilike: `%${word}%` } } },
              { name: { lastName: { ilike: `%${word}%` } } },
              { emails: { primaryEmail: { ilike: `%${word}%` } } },
              { phones: { primaryPhoneNumber: { ilike: `%${word}%` } } },
            ],
          })),
        };
  const result = await new CoreApiClient().query({
    people: {
      __args: { filter, orderBy: [{ updatedAt: 'DescNullsLast' }], first: SEARCH_LIMIT + 1 },
      edges: { node: HIT },
    },
  });
  const rows = nodes<HitRow>(result.people);

  return {
    hits: rows.slice(0, SEARCH_LIMIT).map((row) => ({
      ...brief(row),
      platform: row.platform?.code || row.platform?.name || null,
    })),
    more: rows.length > SEARCH_LIMIT,
  };
};

// A conversation, by REST: this app's typed client does not know the Chat
// objects. No Chat app, or an id that is not a conversation, reads as none.
export const conversationOf = async (id: string): Promise<{ personId: string | null } | null> => {
  try {
    const answer = (await new RestApiClient().get(`/rest/chatConversations/${encodeURIComponent(id)}`)) as {
      data?: Record<string, { id?: string; personId?: string | null } | null>;
    };
    const row = Object.values(answer?.data ?? {})[0];

    return row?.id ? { personId: row.personId ?? null } : null;
  } catch {
    return null;
  }
};

/** The customer of the record a form was opened on, and the conversation when it was one. */
export type RecordCustomer = { customer: PersonBrief | null; conversationId: string | null };

/**
 * The person behind the record a command was opened on: the person itself, a
 * subscription's customer or a conversation's contact. The front component is
 * not told which object the record belongs to, so each is tried by id; a miss
 * is simply empty. Not opportunities: once the funnel moved to the customer the
 * object is deactivated, and a query that names it would fail whole.
 *
 * A conversation is said as such (2026-09-26): the forms opened from its
 * commands go back to it when they are done (`leaveForm`), and the
 * follow-up task is linked to it too.
 */
export const customerFromRecord = async (recordId: string): Promise<RecordCustomer> => {
  const result = await new CoreApiClient().query({
    people: { __args: { filter: { id: { eq: recordId } }, first: 1 }, edges: { node: PERSON } },
    subscriptions: { __args: { filter: { id: { eq: recordId } }, first: 1 }, edges: { node: { id: true, person: PERSON } } },
  });
  const row = nodes<PersonRow>(result.people)[0] ?? nodes<{ person: PersonRow | null }>(result.subscriptions)[0]?.person;

  if (row) return { customer: brief(row), conversationId: null };

  const conversation = await conversationOf(recordId);

  if (!conversation) return { customer: null, conversationId: null };

  return { customer: conversation.personId ? await loadPerson(conversation.personId) : null, conversationId: recordId };
};

export type SubscriptionBrief = {
  id: string;
  name: string;
  /** A CANCELLED one takes no payment (#224). */
  status: string | null;
  serviceId: string | null;
  servicePlanId: string | null;
  customer: PersonBrief | null;
  /** The package of its last payment: a renewal is usually the same one. */
  lastPackageId: string | null;
};

export const loadSubscription = async (id: string): Promise<SubscriptionBrief | null> => {
  const result = await new CoreApiClient().query({
    subscriptions: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: { node: { id: true, name: true, status: true, serviceId: true, servicePlanId: true, person: PERSON } },
    },
    payments: {
      __args: { filter: { subscriptionId: { eq: id } }, orderBy: [{ paidAt: 'DescNullsLast' }], first: 1 },
      edges: { node: { id: true, pricePackageId: true } },
    },
  });
  const row = nodes<{
    id: string;
    name: string | null;
    status: string | null;
    serviceId: string | null;
    servicePlanId: string | null;
    person: PersonRow | null;
  }>(result.subscriptions)[0];

  if (!row) return null;

  return {
    id: row.id,
    name: row.name ?? '',
    status: row.status ?? null,
    serviceId: row.serviceId,
    servicePlanId: row.servicePlanId,
    customer: row.person ? brief(row.person) : null,
    lastPackageId: nodes<{ pricePackageId: string | null }>(result.payments)[0]?.pricePackageId ?? null,
  };
};

/** A subscription the person already holds and that the route would find: PENDING or ACTIVE (records.ts, `findOpenSubscription`). */
export type OpenSubscription = { id: string; name: string; status: string | null; serviceId: string | null };

/**
 * The person's PENDING and ACTIVE subscriptions, newest first: the alta says
 * before saving what the route would otherwise say after (#225) — a pending one
 * is reused, an active one means a second account.
 */
export const loadOpenSubscriptions = async (personId: string): Promise<OpenSubscription[]> => {
  const result = await new CoreApiClient().query({
    subscriptions: {
      __args: {
        filter: { and: [{ personId: { eq: personId } }, { status: { in: ['PENDING', 'ACTIVE'] } }] },
        orderBy: [{ createdAt: 'DescNullsLast' }],
        first: 50,
      },
      edges: { node: { id: true, name: true, status: true, serviceId: true } },
    },
  });

  return nodes<{ id: string; name: string | null; status: string | null; serviceId: string | null }>(result.subscriptions).map((row) => ({
    ...row,
    name: row.name ?? '',
  }));
};

/**
 * The person's subscriptions that take a payment, newest first: all but the
 * CANCELLED ones (#224). «New payment» on a conversation (2026-10-21) picks
 * one of them.
 */
export const loadPayableSubscriptions = async (personId: string): Promise<OpenSubscription[]> => {
  const result = await new CoreApiClient().query({
    subscriptions: {
      __args: {
        filter: { and: [{ personId: { eq: personId } }, { status: { in: ['PENDING', 'ACTIVE', 'EXPIRED'] } }] },
        orderBy: [{ createdAt: 'DescNullsLast' }],
        first: 50,
      },
      edges: { node: { id: true, name: true, status: true, serviceId: true } },
    },
  });

  return nodes<{ id: string; name: string | null; status: string | null; serviceId: string | null }>(result.subscriptions).map((row) => ({
    ...row,
    name: row.name ?? '',
  }));
};

/** A form's id, to open it from another one: the side panel takes the id, which exists only once the app is applied. */
export const formComponentId = async (universalIdentifier: string): Promise<string | null> => {
  const result = await new MetadataApiClient().query({ frontComponents: { id: true, universalIdentifier: true } });
  const rows = ((result as { frontComponents?: { id: string; universalIdentifier?: string | null }[] }).frontComponents ?? []);

  return rows.find((row) => row.universalIdentifier === universalIdentifier)?.id ?? null;
};

/** A customer as the funnel forms need them: who, and where in the funnel — which every person brief says now. */
export type CustomerBrief = PersonBrief;

export const loadCustomer = loadPerson;

/** A route of the app, answered as its JSON body; a failed request reads as a refusal. */
export const postRoute = async (route: string, body: Record<string, unknown>): Promise<unknown> => {
  try {
    return await new RestApiClient().post(`/s/subscriptions/${route}`, body);
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : String(caught) };
  }
};
