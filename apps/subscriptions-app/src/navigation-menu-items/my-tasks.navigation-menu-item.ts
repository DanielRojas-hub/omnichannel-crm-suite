import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_MY_TASKS,
  VIEW_MY_TASKS,
} from 'src/constants/universal-identifiers';

// Right under the chat inbox and notifications: the open tasks of whoever looks.
// Twenty's Tasks entry, further down, still opens every task.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_MY_TASKS,
  type: NavigationMenuItemType.VIEW,
  name: 'My tasks',
  icon: 'IconChecklist',
  position: -0.9,
  viewUniversalIdentifier: VIEW_MY_TASKS,
});
