import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import { HOME_FRONT_COMPONENT, HOME_PAGE_LAYOUT, HOME_PAGE_LAYOUT_TAB, HOME_PAGE_WIDGET } from 'src/constants/universal-identifiers';

// "Home": a page of its own with one component, the whole viewport
// (VERTICAL_LIST and TAB_VIEWPORT, as the Chat inbox does since 2.41, #141).
export default definePageLayout({
  universalIdentifier: HOME_PAGE_LAYOUT,
  name: 'Home',
  type: 'STANDALONE_PAGE',
  tabs: [
    {
      universalIdentifier: HOME_PAGE_LAYOUT_TAB,
      title: 'Home',
      position: 0,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: HOME_PAGE_WIDGET,
          title: ' ',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: { configurationType: 'FRONT_COMPONENT', frontComponentUniversalIdentifier: HOME_FRONT_COMPONENT },
        },
      ],
    },
  ],
});
