import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_BUSINESS_FOLDER,
} from 'src/constants/universal-identifiers';

// The team and its money. Twenty hides what a role cannot read: the Agent sees
// only Employees here (everyone sees the team; commissions, payouts and teams
// are the owner's).
export default defineNavigationMenuItem({
  universalIdentifier: NAV_BUSINESS_FOLDER,
  type: NavigationMenuItemType.FOLDER,
  name: 'Business',
  icon: 'IconBriefcase',
  position: -0.75,
});
