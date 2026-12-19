import {
  defineCommandMenuItem,
  noneDefined,
  numberOfSelectedRecords,
  selectedRecords,
  targetObjectWritePermissions,
} from 'twenty-sdk/define';

import { CHAT_CONVERSATION_OBJECT, CMD_CONVERSATION_NEW_SERVICE, FORM_ONBOARD_FRONT_COMPONENT } from 'src/constants/universal-identifiers';

// «New service», on a Chat conversation (2026-09-26): the new subscription form,
// opened on the conversation with its person already picked; it comes back to
// the conversation when done.
//
// PINNED (2026-09-27): the owner wants it as a button at the bottom of the
// side panel (on the full page, in the header). Since 2026-10-21 without a
// short label: Twenty's footer labels only one pinned item, the first with a
// short label, and that one is New payment
// (conversation-new-payment.command-menu-item.ts); this one is the icon beside
// it, its name in the tooltip. Quote and Follow up stay in «⋯» and ⌘K
// (tests/unit/ficha-de-la-conversacion.test.ts). Until 2026-09-27 the three
// were buttons of the customer card.
//
// With one conversation that has a person, and for whoever can write
// subscriptions. With a package it also registers the first payment, and the
// payment's workflow may tell the customer: that is the form's business, as
// anywhere else it opens.
export default defineCommandMenuItem({
  universalIdentifier: CMD_CONVERSATION_NEW_SERVICE,
  label: 'New service for the customer',
  isPinned: true,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_CONVERSATION_OBJECT,
  frontComponentUniversalIdentifier: FORM_ONBOARD_FRONT_COMPONENT,
  conditionalAvailabilityExpression:
    numberOfSelectedRecords === 1 && targetObjectWritePermissions.subscription && !noneDefined(selectedRecords, 'personId'),
});
