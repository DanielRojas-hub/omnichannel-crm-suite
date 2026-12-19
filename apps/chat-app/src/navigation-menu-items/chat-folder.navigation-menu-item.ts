import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import { NAV_CHAT_FOLDER } from 'src/constants/universal-identifiers';

// Lo del chat que no es la bandeja ni los avisos: la supervisión de las
// conversaciones y lo que se prepara para ellas. Va debajo de las carpetas de
// Subscriptions (-0.8 a -0.7) y encima de lo estándar de Twenty (0 a 6).
export default defineNavigationMenuItem({
  universalIdentifier: NAV_CHAT_FOLDER,
  type: NavigationMenuItemType.FOLDER,
  name: 'Chat',
  icon: 'IconMessages',
  position: -0.65,
});
