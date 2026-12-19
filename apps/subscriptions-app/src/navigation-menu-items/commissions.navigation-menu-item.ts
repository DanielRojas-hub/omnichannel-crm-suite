import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  COMMISSION_OBJECT,
  NAV_BUSINESS_FOLDER,
  NAV_COMMISSIONS,
} from 'src/constants/universal-identifiers';

// Name and icon come from the object itself.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_COMMISSIONS,
  type: NavigationMenuItemType.OBJECT,
  position: 1,
  folderUniversalIdentifier: NAV_BUSINESS_FOLDER,
  targetObjectUniversalIdentifier: COMMISSION_OBJECT,
});
