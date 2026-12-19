import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_CHANNELS,
  NAV_CHAT_FOLDER,
  VIEW_CHANNELS,
} from 'src/constants/universal-identifiers';

// Después de las plantillas de WhatsApp: es de consulta, no de todos los días.
// Una vista y no el objeto, para que la entrada se llame «Channels» y abra ya
// filtrada en las activas, en vez de «Inboxes» con todo.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_CHANNELS,
  name: 'Channels',
  icon: 'IconBroadcast',
  position: 4,
  type: NavigationMenuItemType.VIEW,
  folderUniversalIdentifier: NAV_CHAT_FOLDER,
  viewUniversalIdentifier: VIEW_CHANNELS,
});
