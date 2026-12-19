import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_CUSTOMERS_VIEW,
  NAV_FOLDER,
  VIEW_CUSTOMERS,
} from 'src/constants/universal-identifiers';

// "Customers" is a view on People (the app's customer fields, leads left out),
// so the item points at the view and carries its own name and icon.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_CUSTOMERS_VIEW,
  type: NavigationMenuItemType.VIEW,
  name: 'Customers',
  icon: 'IconUserDollar',
  position: 1,
  folderUniversalIdentifier: NAV_FOLDER,
  viewUniversalIdentifier: VIEW_CUSTOMERS,
});
