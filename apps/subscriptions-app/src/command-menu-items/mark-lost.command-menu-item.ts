import {
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineCommandMenuItem,
  everyEquals,
  numberOfSelectedRecords,
  selectedRecords,
  targetObjectWritePermissions,
} from 'twenty-sdk/define';

import { CMD_MARK_LOST, FORM_MARK_LOST_FRONT_COMPONENT } from 'src/constants/universal-identifiers';

// On a lead (Lead, Quoted, On trial), with one record and whoever can write
// people: see new-subscription.command-menu-item.ts. Hidden on everyone else.
// `!everyEquals` and not `noneEquals`: both answer false on an empty list, so
// while the record is not loaded the button shows instead of hiding; the route
// decides anyway.
export default defineCommandMenuItem({
  universalIdentifier: CMD_MARK_LOST,
  label: 'Mark lost',
  shortLabel: 'Mark lost',
  // In ⌘K, not on top of the page (2026-09-24). The "Customer" button that also carried it went with its panel on 2026-09-26.
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  frontComponentUniversalIdentifier: FORM_MARK_LOST_FRONT_COMPONENT,
  conditionalAvailabilityExpression:
    numberOfSelectedRecords === 1 &&
    targetObjectWritePermissions.person &&
    !everyEquals(selectedRecords, 'customerStatus', 'ACTIVE') &&
    !everyEquals(selectedRecords, 'customerStatus', 'RENEWAL') &&
    !everyEquals(selectedRecords, 'customerStatus', 'INACTIVE') &&
    !everyEquals(selectedRecords, 'customerStatus', 'LOST') &&
    !everyEquals(selectedRecords, 'customerStatus', 'BLOCKED'),
});
