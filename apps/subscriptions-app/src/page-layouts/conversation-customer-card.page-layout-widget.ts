import { PageLayoutTabLayoutMode, PageLayoutWidgetVerticalListHeightBehavior, definePageLayoutWidget } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_CUSTOMER_TAB,
  CONVERSATION_CUSTOMER_CARD_WIDGET,
  CUSTOMER_CARD_FRONT_COMPONENT,
} from 'src/constants/universal-identifiers';

// THE CUSTOMER'S DETAILS, ON TOP OF CHAT'S "CUSTOMER" TAB (2026-09-27)
//
// A loose widget at index 0 of the "Customer" tab of Chat's conversation page:
// then their subscriptions (1) and payments (2), and Chat's table of their
// conversations (10). Until that day it was the customer card on top of the
// "Record" tab; the id stayed, and moving between two tabs that both survive is
// an update in place. Only with a customer: the condition reads the
// conversation's `personId`, the one thing of the person the page knows.
//
// What it shows, in customer-card.front-component.tsx. The price of a
// component as a record-page widget in Twenty 2.42.6: whoever has Twenty open
// while an apply creates or changes it sees «No Data», and reloading does not
// fix it — the change arrives by SSE without the `__typename` the renderer goes
// by, and stays that way in the browser's IndexedDB (`twenty-front-metadata-store`,
// which has to be deleted). So it is deployed with nobody connected (the
// owner's call; runbooks/railway.md).
//
// `heightBehavior` goes inside `position` on a loose widget: at the root it is
// dropped without a word (chat-app, person-home-conversations.page-layout-widget.ts).
export default definePageLayoutWidget({
  universalIdentifier: CONVERSATION_CUSTOMER_CARD_WIDGET,
  pageLayoutTabUniversalIdentifier: CHAT_CONVERSATION_CUSTOMER_TAB,
  title: 'Details',
  type: 'FRONT_COMPONENT',
  conditionalDisplay: { '!=': [{ var: 'selectedRecords.0.personId' }, null] },
  position: {
    layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
    index: 0,
    heightBehavior: PageLayoutWidgetVerticalListHeightBehavior.FIT_CONTENT,
  },
  configuration: {
    configurationType: 'FRONT_COMPONENT',
    frontComponentUniversalIdentifier: CUSTOMER_CARD_FRONT_COMPONENT,
  },
});
