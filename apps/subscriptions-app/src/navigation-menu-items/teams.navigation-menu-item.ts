import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_BUSINESS_FOLDER,
  NAV_TEAMS,
  TEAM_OBJECT,
} from 'src/constants/universal-identifiers';

// Name and icon come from the object itself.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_TEAMS,
  type: NavigationMenuItemType.OBJECT,
  position: 4,
  folderUniversalIdentifier: NAV_BUSINESS_FOLDER,
  targetObjectUniversalIdentifier: TEAM_OBJECT,
});
