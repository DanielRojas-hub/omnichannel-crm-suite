import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  COMMISSION_OBJECT,
  LAYOUT_COMMISSION,
  VIEW_COMMISSION_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// Record page of Commission. Twenty prefers an app-declared RECORD_PAGE
// layout over the engine's default one (`recordPageLayoutByObjectMetadataIdFamilySelector`),
// so this is what opens. Overview first: the fields in sections, then the
// related records an agent needs at hand, without leaving the page.
export default definePageLayout({
  universalIdentifier: LAYOUT_COMMISSION,
  name: 'Commission record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: COMMISSION_OBJECT,
  tabs: [
    {
      universalIdentifier: 'dfd99972-7f72-529f-8c35-81b34d42f921',
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '664fcaf9-2cce-59f6-abb7-ac8fe4bc21c5',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_COMMISSION_RECORD_FIELDS,
            newFieldDefaultVisibility: true,
            shouldAllowUserToSeeHiddenFields: true,
          },
        },
      ],
    },
    {
      universalIdentifier: '3ab0590b-a679-592a-9c92-d6436f6b24c1',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'a57348d1-a2a7-57f2-a3a2-054b245b8cb0',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
  ],
});
