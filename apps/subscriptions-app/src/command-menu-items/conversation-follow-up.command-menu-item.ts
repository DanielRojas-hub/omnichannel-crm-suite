import {
  defineCommandMenuItem,
  noneDefined,
  numberOfSelectedRecords,
  selectedRecords,
  targetObjectWritePermissions,
} from 'twenty-sdk/define';

import { CHAT_CONVERSATION_OBJECT, CMD_CONVERSATION_FOLLOW_UP, FORM_FOLLOW_UP_FRONT_COMPONENT } from 'src/constants/universal-identifiers';

// «Follow up», on a Chat conversation (2026-09-26): the follow-up task form,
// opened on the conversation. The task goes to whoever presses it, linked to the
// customer and to the conversation, and the form comes back to the
// conversation. In «⋯» and ⌘K, not pinned: see
// conversation-quote.command-menu-item.ts.
//
// With one conversation that has a person, and for whoever can write tasks.
export default defineCommandMenuItem({
  universalIdentifier: CMD_CONVERSATION_FOLLOW_UP,
  label: 'Follow up the customer',
  shortLabel: 'Follow up',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_CONVERSATION_OBJECT,
  frontComponentUniversalIdentifier: FORM_FOLLOW_UP_FRONT_COMPONENT,
  conditionalAvailabilityExpression:
    numberOfSelectedRecords === 1 && targetObjectWritePermissions.task && !noneDefined(selectedRecords, 'personId'),
});
