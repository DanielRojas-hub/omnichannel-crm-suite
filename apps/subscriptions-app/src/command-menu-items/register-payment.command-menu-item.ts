import { defineCommandMenuItem, everyEquals, numberOfSelectedRecords, selectedRecords, targetObjectWritePermissions } from 'twenty-sdk/define';

import { CMD_REGISTER_PAYMENT, FORM_REGISTER_PAYMENT_FRONT_COMPONENT, SUBSCRIPTION_OBJECT } from 'src/constants/universal-identifiers';

// One record, and whoever can write payments: see new-subscription.command-menu-item.ts.
// Not on a cancelled subscription (#224): a payment does not bring it back. A
// blocked customer cannot be told from here — the condition sees the
// subscription's own fields — so the form says it, and the route refuses both.
// `!everyEquals`: see mark-lost.command-menu-item.ts.
export default defineCommandMenuItem({
  universalIdentifier: CMD_REGISTER_PAYMENT,
  label: 'Register payment',
  shortLabel: 'Register payment',
  isPinned: true,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  frontComponentUniversalIdentifier: FORM_REGISTER_PAYMENT_FRONT_COMPONENT,
  conditionalAvailabilityExpression:
    numberOfSelectedRecords === 1 && targetObjectWritePermissions.payment && !everyEquals(selectedRecords, 'status', 'CANCELLED'),
});
