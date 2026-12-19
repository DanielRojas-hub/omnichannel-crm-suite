import {
  NavigationMenuItemType,
  defineNavigationMenuItem,
} from 'twenty-sdk/define';

import {
  NAV_CHAT_FOLDER,
  NAV_MY_NOTIFICATIONS,
  VIEW_MY_NOTIFICATIONS,
} from 'src/constants/universal-identifiers';

// Los avisos de quien mira, en la carpeta Chat, tras las etiquetas (plan de
// mejoras, PR13). Estaban arriba, justo debajo de la bandeja; arriba quedan
// ahora cuatro entradas —Inicio, Bandeja, Mis tareas y Mi embudo—, e Inicio ya
// dice lo que espera a cada uno. Los del equipo, con los que no tienen
// destinatario, están en el selector de vistas. Tiene identificador nuevo porque
// un `apply` no cambia la vista de un ítem, y el anterior, «Notices», abría la
// del equipo; la carpeta y la posición sí las cambia.
export default defineNavigationMenuItem({
  universalIdentifier: NAV_MY_NOTIFICATIONS,
  name: 'My notifications',
  icon: 'IconBell',
  position: 1.75,
  folderUniversalIdentifier: NAV_CHAT_FOLDER,
  type: NavigationMenuItemType.VIEW,
  viewUniversalIdentifier: VIEW_MY_NOTIFICATIONS,
});
