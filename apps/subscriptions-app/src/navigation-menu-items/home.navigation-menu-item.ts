import { NavigationMenuItemType, defineNavigationMenuItem } from 'twenty-sdk/define';

import { HOME_PAGE_LAYOUT, NAV_HOME } from 'src/constants/universal-identifiers';

// "Home", first in the sidebar: ahead of the Chat inbox (-1), so it is the page
// everyone lands on (plan de mejoras, S13).
export default defineNavigationMenuItem({
  universalIdentifier: NAV_HOME,
  name: 'Home',
  icon: 'IconHome',
  position: -2,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: HOME_PAGE_LAYOUT,
});
