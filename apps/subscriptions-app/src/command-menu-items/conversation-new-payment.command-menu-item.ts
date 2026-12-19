import {
  defineCommandMenuItem,
  noneDefined,
  numberOfSelectedRecords,
  selectedRecords,
  targetObjectWritePermissions,
} from 'twenty-sdk/define';

import { CHAT_CONVERSATION_OBJECT, CMD_CONVERSATION_NEW_PAYMENT, FORM_REGISTER_PAYMENT_FRONT_COMPONENT } from 'src/constants/universal-identifiers';

// «New payment», on a Chat conversation (2026-10-21): the "Register payment"
// form, opened on the conversation, on the subscriptions of its person; it
// comes back to the conversation when done.
//
// PINNED, AND THE LABELLED ONE: the owner wants it as the big button at the
// bottom of the side panel, next to New service. Twenty's footer labels only
// one pinned item — the first with a short label — and an app item's icon is
// the app's, so New service gave up its short label and stays as the icon
// beside it (its name in the tooltip). On the full page both sit in the
// header, this one with its label.
//
// With one conversation that has a person, and for whoever can write
// payments. A person with nothing to pay, or a blocked one, is told by the form.
// The payment's workflow may tell the customer: that is the form's business, as
// anywhere else it opens.
export default defineCommandMenuItem({
  universalIdentifier: CMD_CONVERSATION_NEW_PAYMENT,
  label: 'New payment from the customer',
  shortLabel: 'New payment',
  isPinned: true,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_CONVERSATION_OBJECT,
  frontComponentUniversalIdentifier: FORM_REGISTER_PAYMENT_FRONT_COMPONENT,
  conditionalAvailabilityExpression:
    numberOfSelectedRecords === 1 && targetObjectWritePermissions.payment && !noneDefined(selectedRecords, 'personId'),
});
