import { PageLayoutTabLayoutMode, definePageLayoutWidget } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_CUSTOMER_TAB,
  CHAT_CONVERSATION_PERSON_FIELD,
  CONVERSATION_CUSTOMER_SUBSCRIPTIONS_WIDGET,
  SUBSCRIPTIONS_ON_PERSON_FIELD,
  VIEW_WIDGET_CONVERSATION_SUBSCRIPTIONS,
} from 'src/constants/universal-identifiers';

// THE CUSTOMER'S SUBSCRIPTIONS, INSIDE THE CONVERSATION (2026-09-26)
//
// The agent answers from Chat's conversation page, in the side panel of the
// inbox, and has to have the customer there without leaving it. Since
// 2026-09-27 everything about the customer is in Chat's "Customer" tab, in
// order: their details (0), this table (1), their payments (2) and Chat's table
// of their conversations (10). Until that day it was a tab of its own.
//
// A new id on purpose: see the constants. Twenty deletes the old tab before it
// updates widgets, and the old table would have gone with it.
//
// One table that goes two relations deep: the conversation's `person` (Chat's
// field) and then `person.subscriptions` (ours). Read-only: no "Add New" row,
// which would create a subscription outside the "New subscription" form. A row
// opens the subscription on top, with its accesses and payments.
//
// Only with a customer: the condition reads the conversation's `personId`. The
// header of the table carries Twenty's pencil to change the conversation's
// person: that relation has to stay editable for an agent to link someone, and
// it cannot be turned off here.
//
// Declared in the manifest, so Chat must be installed first: see the constants.
export default definePageLayoutWidget({
  universalIdentifier: CONVERSATION_CUSTOMER_SUBSCRIPTIONS_WIDGET,
  pageLayoutTabUniversalIdentifier: CHAT_CONVERSATION_CUSTOMER_TAB,
  title: 'Subscriptions',
  type: 'FIELD',
  conditionalDisplay: { '!=': [{ var: 'selectedRecords.0.personId' }, null] },
  position: {
    layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
    index: 1,
  },
  configuration: {
    configurationType: 'FIELD',
    fieldMetadataId: CHAT_CONVERSATION_PERSON_FIELD,
    nestedRelationFieldMetadataId: SUBSCRIPTIONS_ON_PERSON_FIELD,
    fieldDisplayMode: 'TABLE',
    viewId: VIEW_WIDGET_CONVERSATION_SUBSCRIPTIONS,
    isUIEditable: false,
  },
});
