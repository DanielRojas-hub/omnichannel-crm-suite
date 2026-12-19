import { defineCommandMenuItem, targetObjectWritePermissions } from 'twenty-sdk/define';

import { CMD_OFFBOARD_MEMBER, FORM_OFFBOARD_FRONT_COMPONENT } from 'src/constants/universal-identifiers';

// ⌘K from any page, before removing someone in Settings → Members (#228). Opened
// on one of their employee rows, the form starts with them. Only for whoever
// can write employees, which is the owner and the admin; the condition only
// hides the button, and the route checks the role anyway.
export default defineCommandMenuItem({
  universalIdentifier: CMD_OFFBOARD_MEMBER,
  label: 'Offboard a member',
  shortLabel: 'Offboard',
  isPinned: false,
  availabilityType: 'GLOBAL',
  frontComponentUniversalIdentifier: FORM_OFFBOARD_FRONT_COMPONENT,
  conditionalAvailabilityExpression: targetObjectWritePermissions.employee,
});
