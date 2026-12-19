import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_FOLDER,
  NAV_PAYMENTS,
  PAYMENT_OBJECT,
} from 'src/constants/universal-identifiers';

// Name and icon come from the object itself.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_PAYMENTS,
  type: NavigationMenuItemType.OBJECT,
  position: 4,
  folderUniversalIdentifier: NAV_FOLDER,
  targetObjectUniversalIdentifier: PAYMENT_OBJECT,
});
