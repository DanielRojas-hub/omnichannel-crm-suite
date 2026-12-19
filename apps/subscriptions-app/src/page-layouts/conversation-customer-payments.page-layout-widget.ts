import { PageLayoutTabLayoutMode, definePageLayoutWidget } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_CUSTOMER_TAB,
  CHAT_CONVERSATION_PERSON_FIELD,
  CONVERSATION_CUSTOMER_PAYMENTS_WIDGET,
  PAYMENTS_ON_PERSON_FIELD,
  VIEW_WIDGET_PERSON_PAYMENTS,
} from 'src/constants/universal-identifiers';

// THE CUSTOMER'S PAYMENTS, INSIDE THE CONVERSATION (2026-09-26)
//
// Index 2 of Chat's "Customer" tab, after their subscriptions (1); see
// conversation-customer-subscriptions.page-layout-widget.ts for why this app
// hangs its tables there, why they got new ids on 2026-09-27 and about the
// pencil in the table header.
//
// A payment hangs off its subscription, three relations from a conversation,
// and a record page reaches two. So the table goes through `payment.person`,
// the customer the app copies onto each payment (handlers/payment-net.ts):
// conversation → person → payments. Read-only: a payment is registered with its
// form, which is what extends the subscription and accrues the commission. The
// newest on top, without the money fields the Agent cannot read.
export default definePageLayoutWidget({
  universalIdentifier: CONVERSATION_CUSTOMER_PAYMENTS_WIDGET,
  pageLayoutTabUniversalIdentifier: CHAT_CONVERSATION_CUSTOMER_TAB,
  title: 'Payments',
  type: 'FIELD',
  conditionalDisplay: { '!=': [{ var: 'selectedRecords.0.personId' }, null] },
  position: {
    layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
    index: 2,
  },
  configuration: {
    configurationType: 'FIELD',
    fieldMetadataId: CHAT_CONVERSATION_PERSON_FIELD,
    nestedRelationFieldMetadataId: PAYMENTS_ON_PERSON_FIELD,
    fieldDisplayMode: 'TABLE',
    viewId: VIEW_WIDGET_PERSON_PAYMENTS,
    isUIEditable: false,
  },
});
