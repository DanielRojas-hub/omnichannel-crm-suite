import { type Money, readMoney } from './money';
import { personName } from './names';
import { type Client, type PersonCustomerData, type PersonRecord, loadPerson, updatePersonCustomerFields } from './records';
import { type Stage, asLostReason, asStage } from './stages';

// "Move the funnel to the customers": the one-off step after the funnel moved
// from the Opportunity cards to the person (handlers/funnel.ts). Pressed by an
// administrator from Maintenance, before Opportunity is deactivated.
//
// WHAT IT CARRIES OVER, per person with cards
//   · A live customer (ACTIVE) with an open renewal card is up for renewal.
//   · A lead takes the stage of their most recent open sales card: New is a
//     lead, Quoted is Quoted, On trial is On trial. With no open card and the
//     last one lost, they are lost, with its reason.
//   · Only when still empty: the platform, the quote (package and amount of a
//     quoted or trial card) and the stage date. Not the card's owner: nobody
//     owns a customer any more, the platform's team does (#312).
//   · Never touched: Inactive, Blocked, and an Active customer beyond renewal —
//     the payments already put them there, and the payments are the truth.
//
// Idempotent: a second press finds everything in place and writes nothing, so
// it can be pressed again after Opportunity is deactivated — deactivating hides
// the object from the screens but not from the API (measured on 2.41, S9). It
// refuses only when the cards cannot be read at all: a half migration is worse
// than none.

export type Card = {
  id: string;
  funnelKind: string | null;
  funnelStage: string | null;
  lostReason: string | null;
  pointOfContactId: string | null;
  platformId: string | null;
  pricePackageId: string | null;
  amount: Money | null;
  createdAt: string | null;
  updatedAt: string | null;
};

const OPEN_SALE = ['NEW', 'QUOTED', 'TRIAL'];
const OPEN_RENEWAL = ['RENEWAL', 'AT_RISK'];
const SALE_STAGE: Record<string, Stage> = { NEW: 'LEAD', QUOTED: 'QUOTED', TRIAL: 'TRIAL' };

const newestFirst = (a: Card, b: Card): number => (b.createdAt ?? '').localeCompare(a.createdAt ?? '');

export type MigrationPlan = { data: PersonCustomerData; conflict: string | null };

/** What a person's cards say about them, as the fields to write. Pure. */
export const planMigration = (
  person: Pick<PersonRecord, 'customerStatus' | 'platformId' | 'quotedPackageId' | 'stageChangedAt'>,
  cards: Card[],
  now: string,
): MigrationPlan => {
  const current = asStage(person.customerStatus);
  const sorted = [...cards].sort(newestFirst);
  const openSale = sorted.find((card) => card.funnelKind === 'ACQUISITION' && OPEN_SALE.includes(card.funnelStage ?? ''));
  const openRenewal = sorted.find((card) => card.funnelKind === 'RENEWAL' && OPEN_RENEWAL.includes(card.funnelStage ?? ''));
  const lastSale = sorted.find((card) => card.funnelKind === 'ACQUISITION');
  const data: PersonCustomerData = {};
  let conflict: string | null = null;
  let source: Card | undefined;

  if (current === 'ACTIVE' && openRenewal) {
    data.customerStatus = 'RENEWAL';
    source = openRenewal;
  } else if (current === null || current === 'LEAD') {
    if (openSale) {
      const stage = SALE_STAGE[openSale.funnelStage ?? ''];

      if (stage !== current) data.customerStatus = stage;
      source = openSale;
    } else if (lastSale?.funnelStage === 'LOST') {
      data.customerStatus = 'LOST';
      data.lostReason = asLostReason(lastSale.lostReason) ?? 'OTHER';
      source = lastSale;
    }
    if (openRenewal) conflict = 'a lead with an open renewal card';
  } else if (current === 'ACTIVE' && openSale) {
    conflict = `a customer with an open sales card (${openSale.funnelStage})`;
  }

  // The card that speaks for the person: the one that set the stage, else the newest.
  const card = source ?? openSale ?? openRenewal ?? sorted[0];

  if (data.customerStatus) data.stageChangedAt = card?.updatedAt ?? now;
  else if (!person.stageChangedAt && card?.updatedAt && (current === null || current === 'LEAD')) data.stageChangedAt = card.updatedAt;
  if (!person.platformId && card?.platformId) data.platformId = card.platformId;
  if (!person.quotedPackageId && card && ['QUOTED', 'TRIAL'].includes(card.funnelStage ?? '')) {
    if (card.pricePackageId) data.quotedPackageId = card.pricePackageId;
    if (card.amount) data.quotedAmount = card.amount;
  }

  return { data, conflict };
};

const CARD = {
  id: true,
  funnelKind: true,
  funnelStage: true,
  lostReason: true,
  pointOfContactId: true,
  platformId: true,
  pricePackageId: true,
  amount: { amountMicros: true, currencyCode: true },
  createdAt: true,
  updatedAt: true,
} as const;

const PAGE = 200;

type Page = {
  opportunities?: {
    edges?: { node: Card & { amount?: unknown } }[];
    pageInfo?: { hasNextPage?: boolean | null; endCursor?: string | null } | null;
  } | null;
};

const loadCards = async (client: Client): Promise<Card[]> => {
  const cards: Card[] = [];
  let after: string | null = null;

  for (;;) {
    const result = (await client.query({
      opportunities: {
        __args: { filter: { pointOfContactId: { is: 'NOT_NULL' } }, first: PAGE, ...(after ? { after } : {}) },
        pageInfo: { hasNextPage: true, endCursor: true },
        edges: { node: CARD },
      },
    })) as Page;

    for (const edge of result.opportunities?.edges ?? []) cards.push({ ...edge.node, amount: readMoney(edge.node.amount) });

    const next: string | null = result.opportunities?.pageInfo?.hasNextPage ? (result.opportunities.pageInfo.endCursor ?? null) : null;

    if (!next) return cards;

    after = next;
  }
};

export type MigrateFunnelResult =
  | { ok: true; people: number; changed: number; unchanged: number; conflicts: string[] }
  | { ok: false; error: string };

export const migrateFunnel = async (client: Client, { now = new Date().toISOString() }: { now?: string } = {}): Promise<MigrateFunnelResult> => {
  let cards: Card[];

  try {
    cards = await loadCards(client);
  } catch {
    return { ok: false, error: 'The opportunities cannot be read: there is nothing to move.' };
  }

  const byPerson = new Map<string, Card[]>();

  for (const card of cards) {
    if (!card.pointOfContactId) continue;
    byPerson.set(card.pointOfContactId, [...(byPerson.get(card.pointOfContactId) ?? []), card]);
  }

  let people = 0;
  let changed = 0;
  let unchanged = 0;
  const conflicts: string[] = [];

  for (const [personId, theirs] of byPerson) {
    const person = await loadPerson(client, personId);

    // A card of a person deleted since: nobody to move.
    if (!person) continue;

    people += 1;

    const plan = planMigration(person, theirs, now);

    if (plan.conflict) conflicts.push(`${personName(person) || personId}: ${plan.conflict}`);
    if (Object.keys(plan.data).length === 0) {
      unchanged += 1;
      continue;
    }

    await updatePersonCustomerFields(client, personId, plan.data);
    changed += 1;
  }

  return { ok: true, people, changed, unchanged, conflicts };
};
