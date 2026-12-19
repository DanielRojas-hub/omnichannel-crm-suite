import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_BUSINESS_FOLDER,
  NAV_PAYOUTS,
  PAYOUT_OBJECT,
} from 'src/constants/universal-identifiers';

// Name and icon come from the object itself.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_PAYOUTS,
  type: NavigationMenuItemType.OBJECT,
  position: 2,
  folderUniversalIdentifier: NAV_BUSINESS_FOLDER,
  targetObjectUniversalIdentifier: PAYOUT_OBJECT,
});
