import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_FOLDER,
  NAV_SUBSCRIPTIONS,
  SUBSCRIPTION_OBJECT,
} from 'src/constants/universal-identifiers';

// Name and icon come from the object itself.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_SUBSCRIPTIONS,
  type: NavigationMenuItemType.OBJECT,
  position: 3,
  folderUniversalIdentifier: NAV_FOLDER,
  targetObjectUniversalIdentifier: SUBSCRIPTION_OBJECT,
});
