import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  LAYOUT_SERVICE,
  PLANS_ON_SERVICE_FIELD,
  SERVICE_OBJECT,
  SUBSCRIPTIONS_ON_SERVICE_FIELD,
  VIEW_SERVICE_RECORD_FIELDS,
  VIEW_WIDGET_SERVICE_PLANS,
  VIEW_WIDGET_SERVICE_SUBSCRIPTIONS,
} from 'src/constants/universal-identifiers';

// Record page of Service. Twenty prefers an app-declared RECORD_PAGE
// layout over the engine's default one (`recordPageLayoutByObjectMetadataIdFamilySelector`),
// so this is what opens. Overview first: the fields in sections, then the
// related records an agent needs at hand, without leaving the page.
export default definePageLayout({
  universalIdentifier: LAYOUT_SERVICE,
  name: 'Service record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: SERVICE_OBJECT,
  tabs: [
    {
      universalIdentifier: '21f51bbb-007b-58b5-ab57-09680e2a4d5e',
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '97035596-47ae-5f9f-9cc3-789f7ba1f8c8',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_SERVICE_RECORD_FIELDS,
            newFieldDefaultVisibility: true,
            shouldAllowUserToSeeHiddenFields: true,
          },
        },
        {
          universalIdentifier: '2759b0fb-b588-579d-bcdf-819d13d313fe',
          title: 'Plans',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: PLANS_ON_SERVICE_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_SERVICE_PLANS,
          },
        },
        {
          universalIdentifier: '55a430fc-343d-5302-bea5-690b2e35649c',
          title: 'Subscriptions',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: SUBSCRIPTIONS_ON_SERVICE_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_SERVICE_SUBSCRIPTIONS,
          },
        },
      ],
    },
    {
      universalIdentifier: 'ebfd5e2f-8134-5250-a700-9d5550be429e',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '352880d2-4e6e-5e28-8212-f96054e4d377',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
  ],
});
