import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  EMPLOYEE_OBJECT,
  NAV_BUSINESS_FOLDER,
  NAV_EMPLOYEES,
} from 'src/constants/universal-identifiers';

// Name and icon come from the object itself.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_EMPLOYEES,
  type: NavigationMenuItemType.OBJECT,
  position: 3,
  folderUniversalIdentifier: NAV_BUSINESS_FOLDER,
  targetObjectUniversalIdentifier: EMPLOYEE_OBJECT,
});
