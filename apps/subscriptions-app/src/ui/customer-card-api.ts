import { CoreApiClient } from 'twenty-client-sdk/core';

import { type CardSubscription } from 'src/ui/customer-card-logic';
import { conversationOf } from 'src/ui/forms-api';
import { type Money, fullName, phoneText } from 'src/ui/forms-logic';

// What the customer's details read, with the viewer's own token: they show what
// their role may see. Never the person's money totals, which the Agent role
// does not read (campos-ocultos-fuera-de-la-interfaz.test.ts), and a query that
// names one field a role cannot read is refused whole. The phone and the email
// are in since 2026-09-27: every role reads them (role-matrix.ts hides only the
// three totals), and the details are where the agent looks for them.

export type CardCustomer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  stage: string | null;
  /** When they entered the stage they are in. */
  since: string | null;
  lostReason: string | null;
  priceTier: string | null;
  /** The day of their first paid payment. */
  customerSince: string | null;
  platform: string | null;
  /** To open the platform from its chip, as the name opens the person. */
  platformId: string | null;
  quotedPackage: string | null;
  /** The quoted package's own price: its name already says it (#237). */
  quotedPackagePrice: Money | null;
  quotedAmount: Money | null;
};

export type Card = { customer: CardCustomer; subscriptions: CardSubscription[] };

type RawMoney = { amountMicros: number | string | null; currencyCode: string | null } | null | undefined;

type PersonRow = {
  id: string;
  name: { firstName: string | null; lastName: string | null } | null;
  phones: { primaryPhoneNumber: string | null; primaryPhoneCallingCode: string | null } | null;
  emails: { primaryEmail: string | null } | null;
  customerStatus: string | null;
  stageChangedAt: string | null;
  lostReason: string | null;
  priceTier: string | null;
  customerSince: string | null;
  platform: { id: string; name: string | null; code: string | null } | null;
  quotedPackage: { name: string | null; price: RawMoney } | null;
  quotedAmount: RawMoney;
};

const moneyOf = (value: RawMoney): Money | null => {
  const micros = value?.amountMicros;

  return micros !== null && micros !== undefined && micros !== '' && Number.isFinite(Number(micros))
    ? { amountMicros: Number(micros), currencyCode: value?.currencyCode ?? null }
    : null;
};

type Connection<T> = { edges?: { node: T }[] } | null | undefined;

const nodes = <T>(connection: unknown): T[] => ((connection as Connection<T>)?.edges ?? []).map((edge) => edge.node);

/**
 * The customer of a conversation, and their live or lapsed subscriptions.
 * None when the conversation has no person —the widget is not drawn then— or
 * when the id is not a conversation.
 */
export const loadCard = async (conversationId: string): Promise<Card | null> => {
  const conversation = await conversationOf(conversationId);
  const personId = conversation?.personId;

  if (!personId) return null;

  const result = await new CoreApiClient().query({
    people: {
      __args: { filter: { id: { eq: personId } }, first: 1 },
      edges: {
        node: {
          id: true,
          name: { firstName: true, lastName: true },
          phones: { primaryPhoneNumber: true, primaryPhoneCallingCode: true },
          emails: { primaryEmail: true },
          customerStatus: true,
          stageChangedAt: true,
          lostReason: true,
          priceTier: true,
          customerSince: true,
          platform: { id: true, name: true, code: true },
          quotedPackage: { name: true, price: { amountMicros: true, currencyCode: true } },
          quotedAmount: { amountMicros: true, currencyCode: true },
        },
      },
    },
    subscriptions: {
      __args: { filter: { and: [{ personId: { eq: personId } }, { status: { in: ['ACTIVE', 'EXPIRED'] } }] }, first: 50 },
      edges: { node: { id: true, status: true, expiresAt: true, isTrial: true } },
    },
  });
  const row = nodes<PersonRow>(result.people)[0];

  if (!row) return null;

  return {
    customer: {
      id: row.id,
      name: fullName(row.name),
      phone: phoneText(row.phones),
      email: row.emails?.primaryEmail?.trim() || null,
      stage: row.customerStatus,
      since: row.stageChangedAt,
      lostReason: row.lostReason,
      priceTier: row.priceTier,
      customerSince: row.customerSince,
      platform: row.platform?.code || row.platform?.name || null,
      platformId: row.platform?.id ?? null,
      quotedPackage: row.quotedPackage?.name ?? null,
      quotedPackagePrice: moneyOf(row.quotedPackage?.price),
      quotedAmount: moneyOf(row.quotedAmount),
    },
    subscriptions: nodes<{ id: string; status: string | null; expiresAt: string | null; isTrial: boolean | null }>(result.subscriptions).map(
      (subscription) => ({ ...subscription, isTrial: subscription.isTrial === true }),
    ),
  };
};
