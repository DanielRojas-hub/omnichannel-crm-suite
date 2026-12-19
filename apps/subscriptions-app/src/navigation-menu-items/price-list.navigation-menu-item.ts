import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_CATALOG_FOLDER,
  NAV_PRICE_LIST,
  VIEW_PRICE_LIST,
} from 'src/constants/universal-identifiers';

// The packages with their price: the page to quote from. It replaces the
// Packages entry (NAV_PACKAGES), which was an OBJECT item: Twenty refuses to
// change an item's type in place, so this one has a new identifier.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_PRICE_LIST,
  type: NavigationMenuItemType.VIEW,
  name: 'Price list',
  icon: 'IconListDetails',
  position: 1,
  folderUniversalIdentifier: NAV_CATALOG_FOLDER,
  viewUniversalIdentifier: VIEW_PRICE_LIST,
});
