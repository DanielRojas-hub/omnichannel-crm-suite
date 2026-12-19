import {
  defineCommandMenuItem,
  noneDefined,
  numberOfSelectedRecords,
  selectedRecords,
  targetObjectWritePermissions,
} from 'twenty-sdk/define';

import { CHAT_CONVERSATION_OBJECT, CMD_CONVERSATION_QUOTE, FORM_QUOTE_FRONT_COMPONENT } from 'src/constants/universal-identifiers';

// «Quote», on a Chat conversation (2026-09-26): the same "Quote sent" form,
// opened on the conversation, which finds its person and comes back to it when
// done. In «⋯» at the bottom of the side panel, with the page's other actions,
// and in ⌘K: not pinned, because the footer's one labelled button is New
// service (conversation-new-service.command-menu-item.ts). Until 2026-09-27 it
// was also a button of the customer card.
//
// With one conversation that has a person, and for whoever can write people.
// `!noneDefined` fails toward visible while the record loads: `noneDefined` of
// an empty list says no. The conversation does not know the person's stage, so
// a blocked customer is refused by the form and the route, not hidden here.
export default defineCommandMenuItem({
  universalIdentifier: CMD_CONVERSATION_QUOTE,
  label: 'Quote the customer',
  shortLabel: 'Quote',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_CONVERSATION_OBJECT,
  frontComponentUniversalIdentifier: FORM_QUOTE_FRONT_COMPONENT,
  conditionalAvailabilityExpression:
    numberOfSelectedRecords === 1 && targetObjectWritePermissions.person && !noneDefined(selectedRecords, 'personId'),
});
