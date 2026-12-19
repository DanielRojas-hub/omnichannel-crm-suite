import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_CHAT_FOLDER,
  NAV_LABELS,
  VIEW_LABELS,
} from 'src/constants/universal-identifiers';

// Justo detrás de las conversaciones: es lo que se consulta mientras se atiende.
// Una vista y no el objeto, para que abra ya filtrada en las activas. Se ve como
// «Disponibles · Etiquetas de chat» (Twenty pinta el nombre de la vista y el del
// objeto; el `name` de un ítem VIEW no se muestra).
export default defineNavigationMenuItem({
  universalIdentifier: NAV_LABELS,
  name: 'Labels',
  icon: 'IconTag',
  position: 1.5,
  type: NavigationMenuItemType.VIEW,
  folderUniversalIdentifier: NAV_CHAT_FOLDER,
  viewUniversalIdentifier: VIEW_LABELS,
});
