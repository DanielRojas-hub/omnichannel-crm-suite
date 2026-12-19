import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_CHAT_FOLDER,
  NAV_CONVERSATIONS,
  VIEW_OPEN_CONVERSATIONS,
} from 'src/constants/universal-identifiers';

// Abre «Open», con quién lleva cada una. «My conversations», «Sin
// asignar» y «SLA breached» están a un clic, en el selector de vistas. Twenty
// lo muestra con el nombre de la vista y el del objeto al lado; el `name` de
// aquí no se ve.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_CONVERSATIONS,
  name: 'Conversations',
  icon: 'IconMessageCircle',
  position: 1,
  type: NavigationMenuItemType.VIEW,
  folderUniversalIdentifier: NAV_CHAT_FOLDER,
  viewUniversalIdentifier: VIEW_OPEN_CONVERSATIONS,
});
