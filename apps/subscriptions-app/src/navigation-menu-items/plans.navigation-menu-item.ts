import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_CATALOG_FOLDER,
  NAV_PLANS,
  SERVICE_PLAN_OBJECT,
} from 'src/constants/universal-identifiers';

// Name and icon come from the object itself.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_PLANS,
  type: NavigationMenuItemType.OBJECT,
  position: 4,
  folderUniversalIdentifier: NAV_CATALOG_FOLDER,
  targetObjectUniversalIdentifier: SERVICE_PLAN_OBJECT,
});
