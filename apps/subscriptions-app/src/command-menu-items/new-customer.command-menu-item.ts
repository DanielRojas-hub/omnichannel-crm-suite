import { defineCommandMenuItem, targetObjectWritePermissions } from 'twenty-sdk/define';

import { CMD_NEW_CUSTOMER, FORM_ONBOARD_FRONT_COMPONENT } from 'src/constants/universal-identifiers';

// ⌘K from any page. Opened on a person, a subscription or a conversation, the
// form starts with that person; anywhere else, with a search.
// Only for whoever can write people and subscriptions, which is what it
// creates. The condition only hides the button: the route checks the role anyway.
export default defineCommandMenuItem({
  universalIdentifier: CMD_NEW_CUSTOMER,
  label: 'New customer',
  shortLabel: 'New customer',
  isPinned: false,
  availabilityType: 'GLOBAL',
  frontComponentUniversalIdentifier: FORM_ONBOARD_FRONT_COMPONENT,
  conditionalAvailabilityExpression: targetObjectWritePermissions.person && targetObjectWritePermissions.subscription,
});
