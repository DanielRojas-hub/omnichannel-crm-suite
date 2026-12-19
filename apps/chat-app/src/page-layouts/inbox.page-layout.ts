import { definePageLayout, PageLayoutTabLayoutMode } from 'twenty-sdk/define';

import {
  INBOX_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  INBOX_PAGE_LAYOUT_TAB_UNIVERSAL_IDENTIFIER,
  INBOX_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  INBOX_PAGE_WIDGET_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// La bandeja tiene que ocupar el viewport entero, que es lo que el perfil de
// agente de soporte necesita. Hasta Twenty 2.40 eso solo lo daba una pestaña
// CANVAS; desde 2.41 CANVAS está deprecado (el build avisa) y lo mismo se pide
// con VERTICAL_LIST y `heightBehavior: 'TAB_VIEWPORT'` en el widget, que tiene
// que ser el único de su tipo y el último de la pestaña (#141).
export default definePageLayout({
  universalIdentifier: INBOX_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  name: 'Inbox',
  type: 'STANDALONE_PAGE',
  tabs: [
    {
      universalIdentifier: INBOX_PAGE_LAYOUT_TAB_UNIVERSAL_IDENTIFIER,
      title: 'Inbox',
      position: 0,
      icon: 'IconInbox',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: INBOX_PAGE_WIDGET_UNIVERSAL_IDENTIFIER,
          title: ' ',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              INBOX_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
  ],
});
