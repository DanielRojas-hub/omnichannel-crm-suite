import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SYNC_SUBSCRIPTION_NAME } from 'src/constants/universal-identifiers';
import { syncSubscriptionName } from 'src/logic-functions/handlers/sync-names';

export default defineLogicFunction({
  universalIdentifier: FN_SYNC_SUBSCRIPTION_NAME,
  name: 'sync-subscription-name',
  description: 'Fills the name of a new subscription (person · platform · service) and copies the platform from the service when it was left blank.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'subscription.created' },
  handler: async (payload: DatabaseEventPayload) => ({
    name: await syncSubscriptionName(new CoreApiClient(), payload.recordId),
  }),
});
