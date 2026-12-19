import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  LAYOUT_PACKAGE,
  PAYMENTS_ON_PACKAGE_FIELD,
  PRICE_PACKAGE_OBJECT,
  VIEW_PACKAGE_RECORD_FIELDS,
  VIEW_WIDGET_PACKAGE_PAYMENTS,
} from 'src/constants/universal-identifiers';

// Record page of Package. Twenty prefers an app-declared RECORD_PAGE
// layout over the engine's default one (`recordPageLayoutByObjectMetadataIdFamilySelector`),
// so this is what opens. Overview first: the fields in sections, then the
// related records an agent needs at hand, without leaving the page.
export default definePageLayout({
  universalIdentifier: LAYOUT_PACKAGE,
  name: 'Package record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  tabs: [
    {
      universalIdentifier: 'b405c556-83e5-5e94-ad69-14ab0c92dcf8',
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '44ca69b1-7488-5326-9086-f60dcdb356c4',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_PACKAGE_RECORD_FIELDS,
            newFieldDefaultVisibility: true,
            shouldAllowUserToSeeHiddenFields: true,
          },
        },
        {
          universalIdentifier: '94c8b695-1722-5f15-9507-b36fb1ee04da',
          title: 'Payments',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: PAYMENTS_ON_PACKAGE_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_PACKAGE_PAYMENTS,
          },
        },
      ],
    },
    {
      universalIdentifier: 'cfd07342-3edb-5dda-b1f2-6fbd8942dbb7',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '7c9ec6c4-14ca-57df-8fa7-1799e1872a15',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
  ],
});
