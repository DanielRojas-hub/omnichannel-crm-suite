import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  LAYOUT_PAYOUT,
  PAYOUT_OBJECT,
  VIEW_PAYOUT_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// Record page of Payout. Twenty prefers an app-declared RECORD_PAGE
// layout over the engine's default one (`recordPageLayoutByObjectMetadataIdFamilySelector`),
// so this is what opens. Overview first: the fields in sections, then the
// related records an agent needs at hand, without leaving the page.
export default definePageLayout({
  universalIdentifier: LAYOUT_PAYOUT,
  name: 'Payout record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: PAYOUT_OBJECT,
  tabs: [
    {
      universalIdentifier: '6aa0d607-4d49-5b0c-9003-932fb80e8fe7',
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '0e55f1bf-0eec-51f2-a401-4b534c4ccc9d',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_PAYOUT_RECORD_FIELDS,
            newFieldDefaultVisibility: true,
            shouldAllowUserToSeeHiddenFields: true,
          },
        },
      ],
    },
    {
      universalIdentifier: '2519aead-126e-5e56-8e49-83d653f77406',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'd1600a18-6cdb-5535-93bf-7cb4930a3e71',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
  ],
});
