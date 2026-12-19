import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  COMMISSIONS_ON_EMPLOYEE_FIELD,
  EMPLOYEE_OBJECT,
  LAYOUT_EMPLOYEE,
  PAYMENTS_ON_EMPLOYEE_FIELD,
  PAYOUTS_ON_EMPLOYEE_FIELD,
  VIEW_EMPLOYEE_RECORD_FIELDS,
  VIEW_WIDGET_EMPLOYEE_COMMISSIONS,
  VIEW_WIDGET_EMPLOYEE_PAYMENTS_REGISTERED,
  VIEW_WIDGET_EMPLOYEE_PAYOUTS,
} from 'src/constants/universal-identifiers';

// Record page of Employee. Twenty prefers an app-declared RECORD_PAGE
// layout over the engine's default one (`recordPageLayoutByObjectMetadataIdFamilySelector`),
// so this is what opens. Overview first: the fields in sections, then the
// related records an agent needs at hand, without leaving the page.
export default definePageLayout({
  universalIdentifier: LAYOUT_EMPLOYEE,
  name: 'Employee record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: EMPLOYEE_OBJECT,
  tabs: [
    {
      universalIdentifier: 'bba0b8a4-e9c0-51ea-8075-7bd9ef65751f',
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '8b0df36c-758d-57ad-bbbf-7b18bef6f130',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_EMPLOYEE_RECORD_FIELDS,
            newFieldDefaultVisibility: true,
            shouldAllowUserToSeeHiddenFields: true,
          },
        },
        {
          universalIdentifier: '25ac7ac8-da13-5c1d-ba7e-7f01ef18b46b',
          title: 'Commissions',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: COMMISSIONS_ON_EMPLOYEE_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_EMPLOYEE_COMMISSIONS,
          },
        },
        {
          universalIdentifier: '9caad24b-762f-5f84-8202-a78d50e04b13',
          title: 'Payouts',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: PAYOUTS_ON_EMPLOYEE_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_EMPLOYEE_PAYOUTS,
          },
        },
        {
          universalIdentifier: 'ceffb39b-1848-5868-8831-fb18dcde8715',
          title: 'Payments registered',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: PAYMENTS_ON_EMPLOYEE_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_EMPLOYEE_PAYMENTS_REGISTERED,
          },
        },
      ],
    },
    {
      universalIdentifier: '6d313d7a-7426-5ec1-8fb0-0f99b744ede4',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'e9540e3f-d68d-5641-a182-3ec1ac7aabc4',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
  ],
});
