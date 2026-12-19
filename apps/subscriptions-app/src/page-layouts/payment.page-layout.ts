import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  COMMISSIONS_ON_PAYMENT_FIELD,
  LAYOUT_PAYMENT,
  PAYMENT_OBJECT,
  VIEW_PAYMENT_MONEY_FIELDS,
  VIEW_PAYMENT_RECORD_FIELDS,
  VIEW_WIDGET_PAYMENT_COMMISSIONS,
} from 'src/constants/universal-identifiers';

// Record page of Payment. Twenty prefers an app-declared RECORD_PAGE
// layout over the engine's default one (`recordPageLayoutByObjectMetadataIdFamilySelector`),
// so this is what opens. Overview first, with the fields in sections. The
// commission the payment earned has its own tab: a role that cannot read
// commissions (the Agent) meets the notice there, not in the middle of the
// payment.
export default definePageLayout({
  universalIdentifier: LAYOUT_PAYMENT,
  name: 'Payment record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: PAYMENT_OBJECT,
  tabs: [
    {
      universalIdentifier: 'e4f64413-0b6d-5d99-981a-8203c7a0d9c1',
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '94db7761-7cb0-5617-a74c-e4a2ac68f18c',
          title: 'Fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_PAYMENT_RECORD_FIELDS,
            newFieldDefaultVisibility: true,
            shouldAllowUserToSeeHiddenFields: true,
          },
        },
      ],
    },
    {
      universalIdentifier: '1c6be939-c043-509f-b67a-e9d176c4080a',
      title: 'Commission',
      position: 15,
      icon: 'IconCoins',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          // What the business keeps of this payment (handlers/payment-net.ts).
          universalIdentifier: 'a015b9b5-fd57-5729-8825-09554c675309',
          title: 'What the business keeps',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: VIEW_PAYMENT_MONEY_FIELDS,
            newFieldDefaultVisibility: false,
            shouldAllowUserToSeeHiddenFields: false,
          },
        },
        {
          // The same widget that was under the fields: Twenty compares a
          // widget's tab, so it moves here in place.
          universalIdentifier: '253b3edf-49da-51f5-8391-f372ba805650',
          title: 'Commissions',
          type: 'FIELD',
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: COMMISSIONS_ON_PAYMENT_FIELD,
            fieldDisplayMode: 'TABLE',
            viewId: VIEW_WIDGET_PAYMENT_COMMISSIONS,
          },
        },
      ],
    },
    {
      universalIdentifier: 'ef340239-66f3-556c-8668-2b04a435c3d8',
      title: 'Timeline',
      position: 20,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: '25e84926-854e-517e-b5f4-5ec611d646f4',
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
  ],
});
