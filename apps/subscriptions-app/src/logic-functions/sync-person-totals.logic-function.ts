import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SYNC_PERSON_TOTALS } from 'src/constants/universal-identifiers';
import { eventMovesTotals, personOfSubscription, recomputePersonTotals } from 'src/logic-functions/handlers/person-totals';
import { settings } from 'src/logic-functions/handlers/settings';

// A payment that is born, changes money, status or subscription, is deleted or
// comes back moves its customer's totals (handlers/person-totals.ts).
//
// `payment.*`, because a deletion and a restore move the totals too and
// `updatedFields` only filters an `updated`; so the fields are checked here
// (`eventMovesTotals`), and an update that touches none of them (a name, a
// note) costs nothing. As the app: whoever edited the payment may be an agent,
// who cannot read the totals.

type Properties = {
  updatedFields?: string[];
  before?: { subscriptionId?: string | null };
  after?: { subscriptionId?: string | null };
};

export default defineLogicFunction({
  universalIdentifier: FN_SYNC_PERSON_TOTALS,
  name: 'sync-person-totals',
  description:
    "Keeps a customer's totals (paid, commissions, what the business keeps) up to date when one of their payments changes, is deleted or comes back.",
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'payment.*' },
  handler: async (payload: DatabaseEventPayload) => {
    const properties = (payload.properties ?? {}) as Properties;

    if (!eventMovesTotals(payload.name, properties.updatedFields)) {
      return { ok: true, skipped: 'nothing that moves a total changed' };
    }

    const client = new CoreApiClient({ runAs: 'application' });
    const { currencyCode } = settings();
    // Both sides of a payment moved to another subscription.
    const subscriptionIds = [...new Set([properties.after?.subscriptionId, properties.before?.subscriptionId].filter((id): id is string => !!id))];
    const personIds = new Set<string>();

    for (const subscriptionId of subscriptionIds) {
      const personId = await personOfSubscription(client, subscriptionId);

      if (personId) personIds.add(personId);
    }

    const results = [];

    for (const personId of personIds) results.push(await recomputePersonTotals(client, personId, currencyCode));

    return { ok: true, results };
  },
});
