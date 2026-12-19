import {
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineCommandMenuItem,
  everyEquals,
  numberOfSelectedRecords,
  selectedRecords,
  targetObjectWritePermissions,
} from 'twenty-sdk/define';

import { CMD_QUOTE_SENT, FORM_QUOTE_FRONT_COMPONENT } from 'src/constants/universal-identifiers';

// On a customer, with one record and whoever can write people: see
// new-subscription.command-menu-item.ts. Also on a lost lead: quoting it again
// is how it comes back; and on a customer who already buys, whose quote is
// kept without moving them. Not on a blocked one (#224): nothing is sold to
// them, and the route refuses it too.
export default defineCommandMenuItem({
  universalIdentifier: CMD_QUOTE_SENT,
  label: 'Quote sent',
  shortLabel: 'Quote sent',
  // In ⌘K, not on top of the page (2026-09-24). The "Customer" button that carried it went with its panel on 2026-09-26: the agent has these as commands of the conversation («Quote the customer» in ⋯).
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  frontComponentUniversalIdentifier: FORM_QUOTE_FRONT_COMPONENT,
  conditionalAvailabilityExpression:
    numberOfSelectedRecords === 1 && targetObjectWritePermissions.person && !everyEquals(selectedRecords, 'customerStatus', 'BLOCKED'),
});
