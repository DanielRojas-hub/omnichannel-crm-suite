import {
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineCommandMenuItem,
  everyEquals,
  numberOfSelectedRecords,
  selectedRecords,
  targetObjectWritePermissions,
} from 'twenty-sdk/define';

import { CMD_FOLLOW_UP_TASK, FORM_FOLLOW_UP_FRONT_COMPONENT } from 'src/constants/universal-identifiers';

// On a customer, with one record and whoever can write tasks: see new-subscription.command-menu-item.ts.
// Not on a blocked one (#224): their page says «Do not serve this customer».
export default defineCommandMenuItem({
  universalIdentifier: CMD_FOLLOW_UP_TASK,
  label: 'Follow-up task',
  shortLabel: 'Follow-up',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  frontComponentUniversalIdentifier: FORM_FOLLOW_UP_FRONT_COMPONENT,
  conditionalAvailabilityExpression:
    numberOfSelectedRecords === 1 && targetObjectWritePermissions.task && !everyEquals(selectedRecords, 'customerStatus', 'BLOCKED'),
});
