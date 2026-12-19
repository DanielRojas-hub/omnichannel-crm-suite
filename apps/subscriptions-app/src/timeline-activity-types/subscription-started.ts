import { defineTimelineActivityType } from 'twenty-sdk/define';

import {
  SUB_PERSON_FIELD,
  SUBSCRIPTION_OBJECT,
  TIMELINE_SUBSCRIPTION_STARTED,
} from 'src/constants/universal-identifiers';

// Shows up in the person's timeline when a record links through this relation, so
// the history of a customer reads as a story and not as a list of ids.
export default defineTimelineActivityType({
  universalIdentifier: TIMELINE_SUBSCRIPTION_STARTED,
  name: 'subscriptionStarted',
  label: 'started a subscription',
  icon: 'IconRepeat',
  emit: {
    on: 'linked',
    objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
    through: { relationFieldUniversalIdentifier: SUB_PERSON_FIELD },
  },
});
