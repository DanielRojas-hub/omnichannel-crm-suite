import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  ACCESSES_ON_SUBSCRIPTION_FIELD,
  LAYOUT_SUBSCRIPTION,
  PAYMENTS_ON_SUBSCRIPTION_FIELD,
  SUBSCRIPTION_OBJECT,
  VIEW_SUBSCRIPTION_RECORD_FIELDS,
  VIEW_WIDGET_SUBSCRIPTION_ACCESS,
  VIEW_WIDGET_SUBSCRIPTION_PAYMENTS,
} from 'src/constants/universal-identifiers';

// Record page of Subscription. Twenty prefers an app-declared RECORD_PAGE
// layout over the engine's default one (`recordPageLayoutByObjectMetadataIdFamilySelector`),
// so this is what opens. Overview first: the fields in sections, then the
// related records an agent needs at hand, without leaving the page.
export default definePageLayout({
  universalIdentifier: LAYOUT_SUBSCRIPTION,
  name: 'Subscription record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  tabs: [
    {
      universalIdentifier: '3d9e6e46-98fb-5ad5-b042-33c9516c2e3b',
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '6b2ac974-156b-5d8f-b2f7-01e5d640c018',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_SUBSCRIPTION_RECORD_FIELDS,
            newFieldDefaultVisibility: true,
            shouldAllowUserToSeeHiddenFields: true,
          },
        },
        {
          // Where the login and password live since #292: its own record, so
          // that no workflow run keeps a copy. Inline-editable, like any table.
          universalIdentifier: '3b5d9880-9ac4-5ab5-90b9-875681bc416b',
          title: 'Access',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: ACCESSES_ON_SUBSCRIPTION_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_SUBSCRIPTION_ACCESS,
          },
        },
        {
          universalIdentifier: 'c1a70233-4170-55cd-9bb7-121f449a9ded',
          title: 'Payments',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: PAYMENTS_ON_SUBSCRIPTION_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_SUBSCRIPTION_PAYMENTS,
          },
        },
      ],
    },
    {
      universalIdentifier: 'ee4e1635-e9b5-5bb8-baf6-cbf7fe5a8d15',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '5f193935-0af8-51b0-97f5-8b537ac798ce',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
    {
      universalIdentifier: '95e79794-42ca-55e2-aebf-0d0dd2d10256',
      title: 'Notes',
      position: 40,
      icon: 'IconNotes',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'e1873939-c951-50e6-882f-83c0248888fb',
          title: 'Notes',
          type: 'NOTES',
          configuration: { configurationType: 'NOTES' },
        },
      ],
    },
    {
      universalIdentifier: 'bd876f36-4dbf-51f1-8b93-8682f94ef3f6',
      title: 'Tasks',
      position: 30,
      icon: 'IconCheckbox',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '5c81a41a-2249-5979-b9d1-c3496c1db1ba',
          title: 'Tasks',
          type: 'TASKS',
          configuration: { configurationType: 'TASKS' },
        },
      ],
    },
  ],
});
