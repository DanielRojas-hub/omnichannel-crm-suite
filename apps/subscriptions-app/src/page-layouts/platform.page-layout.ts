import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  LAYOUT_PLATFORM,
  PLATFORM_OBJECT,
  SERVICES_ON_PLATFORM_FIELD,
  SUBSCRIPTIONS_ON_PLATFORM_FIELD,
  VIEW_PLATFORM_RECORD_FIELDS,
  VIEW_WIDGET_PLATFORM_SERVICES,
  VIEW_WIDGET_PLATFORM_SUBSCRIPTIONS,
} from 'src/constants/universal-identifiers';

// Record page of Platform. Twenty prefers an app-declared RECORD_PAGE
// layout over the engine's default one (`recordPageLayoutByObjectMetadataIdFamilySelector`),
// so this is what opens. Overview first: the fields in sections, then the
// related records an agent needs at hand, without leaving the page.
export default definePageLayout({
  universalIdentifier: LAYOUT_PLATFORM,
  name: 'Platform record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: PLATFORM_OBJECT,
  tabs: [
    {
      universalIdentifier: '04e0c9eb-6a7a-5a71-86a8-751fc06af161',
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '22d3a543-7c48-5800-83c9-e26de876cc62',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_PLATFORM_RECORD_FIELDS,
            newFieldDefaultVisibility: true,
            shouldAllowUserToSeeHiddenFields: true,
          },
        },
        {
          universalIdentifier: '48c49148-b0a8-545b-b84d-c5d4fd283acc',
          title: 'Services',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: SERVICES_ON_PLATFORM_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_PLATFORM_SERVICES,
          },
        },
        {
          universalIdentifier: 'eccbdf0b-6463-53dd-8b4f-696f4fb321b5',
          title: 'Subscriptions',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: SUBSCRIPTIONS_ON_PLATFORM_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_PLATFORM_SUBSCRIPTIONS,
          },
        },
      ],
    },
    {
      universalIdentifier: '4d980a58-c114-5dc0-b189-e1ef05ef9271',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '4c4bfbd8-4fac-55fb-82d3-37c86b66bd47',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
    {
      universalIdentifier: '4f9650ad-03eb-5e8e-ac87-99eafb5c2aa4',
      title: 'Notes',
      position: 40,
      icon: 'IconNotes',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '07873f6d-e16b-51ac-b3d1-6a9fd0bc3286',
          title: 'Notes',
          type: 'NOTES',
          configuration: { configurationType: 'NOTES' },
        },
      ],
    },
    {
      universalIdentifier: 'f7aa0199-a442-5bf5-b3f8-e2eeab792ee0',
      title: 'Files',
      position: 50,
      icon: 'IconFiles',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '647af356-84de-530e-9bb9-e29b94902b93',
          title: 'Files',
          type: 'FILES',
          configuration: { configurationType: 'FILES' },
        },
      ],
    },
  ],
});
