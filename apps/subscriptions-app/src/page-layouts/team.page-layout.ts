import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  COMMISSIONS_ON_TEAM_FIELD,
  EMPLOYEES_ON_TEAM_FIELD,
  LAYOUT_TEAM,
  PAYOUTS_ON_TEAM_FIELD,
  TEAM_OBJECT,
  VIEW_TEAM_RECORD_FIELDS,
  VIEW_WIDGET_TEAM_COMMISSIONS,
  VIEW_WIDGET_TEAM_MEMBERS,
  VIEW_WIDGET_TEAM_PAYOUTS,
} from 'src/constants/universal-identifiers';

// Record page of Team. Twenty prefers an app-declared RECORD_PAGE
// layout over the engine's default one (`recordPageLayoutByObjectMetadataIdFamilySelector`),
// so this is what opens. Overview first: the fields in sections, then the
// related records an agent needs at hand, without leaving the page.
export default definePageLayout({
  universalIdentifier: LAYOUT_TEAM,
  name: 'Team record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: TEAM_OBJECT,
  tabs: [
    {
      universalIdentifier: '536ccac3-ca61-551d-8d96-f5a8aeb5ac35',
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'c7e4c739-4a50-5b3b-acc8-fcb619c376ef',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_TEAM_RECORD_FIELDS,
            newFieldDefaultVisibility: true,
            shouldAllowUserToSeeHiddenFields: true,
          },
        },
        {
          universalIdentifier: '99c4d462-9095-53cb-8d89-89303daa3dc2',
          title: 'Members',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: EMPLOYEES_ON_TEAM_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_TEAM_MEMBERS,
          },
        },
        {
          universalIdentifier: '55592544-00b5-57d4-9418-60e1f32d41b9',
          title: 'Commissions',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: COMMISSIONS_ON_TEAM_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_TEAM_COMMISSIONS,
          },
        },
        {
          universalIdentifier: '26115ecb-1aa8-5966-a8cd-8861100c3bc3',
          title: 'Payouts',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: PAYOUTS_ON_TEAM_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_TEAM_PAYOUTS,
          },
        },
      ],
    },
    {
      universalIdentifier: '30ef604e-0787-5b02-8a35-57a9515712aa',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'a1490dc4-00c4-5477-ab76-7753c44ab7ba',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
    {
      universalIdentifier: '2a852c6d-6b1a-5eff-babe-b233b8985841',
      title: 'Notes',
      position: 40,
      icon: 'IconNotes',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '53f544be-86fe-52d2-ac42-cbb220027bf1',
          title: 'Notes',
          type: 'NOTES',
          configuration: { configurationType: 'NOTES' },
        },
      ],
    },
  ],
});
