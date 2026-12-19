import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_CATALOG_FOLDER,
  NAV_SERVICES,
  SERVICE_OBJECT,
} from 'src/constants/universal-identifiers';

// Name and icon come from the object itself.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_SERVICES,
  type: NavigationMenuItemType.OBJECT,
  position: 3,
  folderUniversalIdentifier: NAV_CATALOG_FOLDER,
  targetObjectUniversalIdentifier: SERVICE_OBJECT,
});
