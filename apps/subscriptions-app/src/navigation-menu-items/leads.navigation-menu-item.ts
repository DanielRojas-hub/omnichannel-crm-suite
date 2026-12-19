import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_FOLDER,
  NAV_LEADS,
  VIEW_LEADS,
} from 'src/constants/universal-identifiers';

// People who wrote or were added and have not paid yet, next to the customers.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_LEADS,
  type: NavigationMenuItemType.VIEW,
  name: 'Leads',
  icon: 'IconUserQuestion',
  position: 2,
  folderUniversalIdentifier: NAV_FOLDER,
  viewUniversalIdentifier: VIEW_LEADS,
});
