import { defineTimelineActivityType } from 'twenty-sdk/define';

import {
  PAYMENT_SUBSCRIPTION_FIELD,
  PAYMENT_OBJECT,
  TIMELINE_PAYMENT_REGISTERED,
} from 'src/constants/universal-identifiers';

// Shows up in the subscription's timeline when a record links through this relation, so
// the history of a customer reads as a story and not as a list of ids.
export default defineTimelineActivityType({
  universalIdentifier: TIMELINE_PAYMENT_REGISTERED,
  name: 'paymentRegistered',
  label: 'paid for a subscription',
  icon: 'IconReceipt',
  emit: {
    on: 'linked',
    objectUniversalIdentifier: PAYMENT_OBJECT,
    through: { relationFieldUniversalIdentifier: PAYMENT_SUBSCRIPTION_FIELD },
  },
});
