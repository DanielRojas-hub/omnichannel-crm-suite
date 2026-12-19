import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_CATALOG_FOLDER,
} from 'src/constants/universal-identifiers';

// What is sold and at what price. The Agent reads it to quote; the Owner edits it.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_CATALOG_FOLDER,
  type: NavigationMenuItemType.FOLDER,
  name: 'Catalog',
  icon: 'IconBooks',
  position: -0.7,
});
