import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  LAYOUT_PLAN,
  PACKAGES_ON_PLAN_FIELD,
  SERVICE_PLAN_OBJECT,
  SUBSCRIPTIONS_ON_PLAN_FIELD,
  VIEW_PLAN_RECORD_FIELDS,
  VIEW_WIDGET_PLAN_PACKAGES,
  VIEW_WIDGET_PLAN_SUBSCRIPTIONS,
} from 'src/constants/universal-identifiers';

// Record page of Plan. Twenty prefers an app-declared RECORD_PAGE
// layout over the engine's default one (`recordPageLayoutByObjectMetadataIdFamilySelector`),
// so this is what opens. Overview first: the fields in sections, then the
// related records an agent needs at hand, without leaving the page.
export default definePageLayout({
  universalIdentifier: LAYOUT_PLAN,
  name: 'Plan record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: SERVICE_PLAN_OBJECT,
  tabs: [
    {
      universalIdentifier: '02a44d2d-3bc5-5993-a0df-817ffb366049',
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '14d37962-f2bf-5f5e-8f58-8e07680a55fc',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_PLAN_RECORD_FIELDS,
            newFieldDefaultVisibility: true,
            shouldAllowUserToSeeHiddenFields: true,
          },
        },
        {
          universalIdentifier: '714f2ddb-9d47-525e-9b70-88bba486da97',
          title: 'Packages',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: PACKAGES_ON_PLAN_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_PLAN_PACKAGES,
          },
        },
        {
          universalIdentifier: 'dd00fdde-3926-5da9-bf78-7bf4b2f1ac45',
          title: 'Subscriptions',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: SUBSCRIPTIONS_ON_PLAN_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_PLAN_SUBSCRIPTIONS,
          },
        },
      ],
    },
    {
      universalIdentifier: '8c6dc23d-1d3a-56bc-a14b-be67953cc061',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'fe4df0cd-cfc1-570e-8ad5-af425db8acc4',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
  ],
});
