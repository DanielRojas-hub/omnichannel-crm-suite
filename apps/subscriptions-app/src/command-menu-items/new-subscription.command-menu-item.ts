import {
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineCommandMenuItem,
  everyEquals,
  numberOfSelectedRecords,
  selectedRecords,
  targetObjectWritePermissions,
} from 'twenty-sdk/define';

import { CMD_NEW_SUBSCRIPTION, FORM_ONBOARD_FRONT_COMPONENT } from 'src/constants/universal-identifiers';

// The record forms need exactly one record: Twenty hands the side panel the
// record only when a single one is selected, so with several the form would
// open on nothing. And they show only to whoever can write what the form
// creates (here, subscriptions); the route checks the role anyway.
//
// The condition is written as code with the SDK's variables, and the build
// turns it into Twenty's expression language (`===` → `==`, `&&` → `and`).
// Written as a quoted string it would be stored as a string literal instead of
// a condition.
//
// Not on a blocked customer (#224): nothing is sold to them, and the route
// refuses it too. `!everyEquals`: see mark-lost.command-menu-item.ts.
export default defineCommandMenuItem({
  universalIdentifier: CMD_NEW_SUBSCRIPTION,
  label: 'New subscription',
  shortLabel: 'New subscription',
  // In ⌘K, not on top of the page (2026-09-24). The "Customer" button that carried it went with its panel on 2026-09-26: the agent has these as commands of the conversation (New service pinned there).
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  frontComponentUniversalIdentifier: FORM_ONBOARD_FRONT_COMPONENT,
  conditionalAvailabilityExpression:
    numberOfSelectedRecords === 1 && targetObjectWritePermissions.subscription && !everyEquals(selectedRecords, 'customerStatus', 'BLOCKED'),
});
