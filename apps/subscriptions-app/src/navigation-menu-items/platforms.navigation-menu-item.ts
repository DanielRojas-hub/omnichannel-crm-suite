import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_CATALOG_FOLDER,
  NAV_PLATFORMS,
  PLATFORM_OBJECT,
} from 'src/constants/universal-identifiers';

// Name and icon come from the object itself.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_PLATFORMS,
  type: NavigationMenuItemType.OBJECT,
  position: 2,
  folderUniversalIdentifier: NAV_CATALOG_FOLDER,
  targetObjectUniversalIdentifier: PLATFORM_OBJECT,
});
