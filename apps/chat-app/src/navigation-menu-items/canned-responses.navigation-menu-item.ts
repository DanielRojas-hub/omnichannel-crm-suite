import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import { CHAT_CANNED_RESPONSE_OBJECT, NAV_CANNED_RESPONSES, NAV_CHAT_FOLDER } from 'src/constants/universal-identifiers';

// Al objeto y no a una vista: aquí sí se crea con el «+». En la carpeta Chat,
// detrás de las conversaciones.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_CANNED_RESPONSES,
  position: 2,
  type: NavigationMenuItemType.OBJECT,
  folderUniversalIdentifier: NAV_CHAT_FOLDER,
  targetObjectUniversalIdentifier: CHAT_CANNED_RESPONSE_OBJECT,
});
