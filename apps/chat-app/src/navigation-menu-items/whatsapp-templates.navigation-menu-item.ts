import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import { CHAT_WHATSAPP_TEMPLATE_OBJECT, NAV_CHAT_FOLDER, NAV_WHATSAPP_TEMPLATES } from 'src/constants/universal-identifiers';

// Al objeto, para que la entrada se llame «WhatsApp templates» y no
// «vista · objeto»; la vista «Approved» sigue ahí, como vista del objeto.
// En la carpeta Chat, detrás de las respuestas rápidas.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_WHATSAPP_TEMPLATES,
  position: 3,
  type: NavigationMenuItemType.OBJECT,
  folderUniversalIdentifier: NAV_CHAT_FOLDER,
  targetObjectUniversalIdentifier: CHAT_WHATSAPP_TEMPLATE_OBJECT,
});
