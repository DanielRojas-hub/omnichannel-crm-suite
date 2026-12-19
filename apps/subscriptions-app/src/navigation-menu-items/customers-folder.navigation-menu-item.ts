import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_FOLDER,
} from 'src/constants/universal-identifiers';

// The customer's side: who they are, what they bought and what they paid. Every
// role sees it. It was the one "Subscriptions" folder of the whole module; the
// team and the catalog now have their own folders.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_FOLDER,
  type: NavigationMenuItemType.FOLDER,
  name: 'Customers',
  icon: 'IconUsers',
  position: -0.8,
});
