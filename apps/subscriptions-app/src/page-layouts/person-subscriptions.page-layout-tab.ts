import {
  PageLayoutTabLayoutMode,
  STANDARD_PAGE_LAYOUT,
  definePageLayoutTab,
} from 'twenty-sdk/define';

import {
  PERSON_NEXT_STEP_WIDGETS,
  PAYMENTS_ON_PERSON_FIELD,
  PERSON_SUBSCRIPTIONS_TAB,
  SUBSCRIPTIONS_ON_PERSON_FIELD,
  VIEW_PERSON_TOTALS_FIELDS,
  VIEW_WIDGET_PERSON_PAYMENTS,
  VIEW_WIDGET_PERSON_SUBSCRIPTIONS,
} from 'src/constants/universal-identifiers';

// The person's commercial picture, one tab away: the next step of their stage,
// the totals for the owner, and every subscription with its platform, service,
// status and expiry; each row opens the subscription, whose page lists its
// payments. And, since 2026-09-26, every payment of the customer in one table,
// through `payment.person`: the same table the conversation's "Customer" tab shows.
//
// "Customer" since 2026-09-24 (plan de mejoras, PR11); it was "Subscriptions".
// It is the app's tab, the first after Home, so a wide page opens it on the
// right. On top, the next step for the stage the customer is in: a note per
// stage, shown by `conditionalDisplay` (S5). The "Customer" button of the page,
// with its panel, went on 2026-09-26: the agent works from the conversation,
// whose "Customer" tab has the customer's details, stage and next step, and
// whose commands quote, follow up and open a new service.
//
// The notes are in Spanish, the business's language (#237): a rich text is not
// translated, and they used to say everything twice, «Haz seguimiento… / Follow
// up until…». The conversation's customer details say the next step in the
// viewer's language.

/** A rich-text body: the same lines as BlockNote blocks and as Markdown. */
const noteBody = (key: string, lines: string[]) => ({
  blocknote: JSON.stringify(
    lines.map((text, index) => ({
      id: `${key}-${index}`,
      type: 'paragraph',
      props: { textColor: 'default', backgroundColor: 'default', textAlignment: 'left' },
      content: [{ type: 'text', text, styles: {} }],
      children: [],
    })),
  ),
  markdown: lines.join('\n\n'),
});

const NEXT_STEPS: { stage: keyof typeof PERSON_NEXT_STEP_WIDGETS; lines: string[] }[] = [
  { stage: 'LEAD', lines: ['Mándale un precio: «Cotizar al cliente» en su conversación, o ⌘K → Cotización enviada.'] },
  { stage: 'QUOTED', lines: ['Haz seguimiento hasta que decida; si duda, ofrécele una prueba.'] },
  { stage: 'TRIAL', lines: ['Cotízale el plan antes de que termine la prueba.'] },
  { stage: 'RENEWAL', lines: ['Ofrécele renovar y registra el pago: «Registrar pago» en la suscripción que vence.'] },
  { stage: 'INACTIVE', lines: ['Recupéralo: escríbele con una oferta.'] },
  { stage: 'BLOCKED', lines: ['No atiendas a este cliente.'] },
];
//
// definePageLayoutTab and not definePageLayout: a tab is added to the standard
// Person page without taking the page over — the Chat app adds its own the same way.
export default definePageLayoutTab({
  universalIdentifier: PERSON_SUBSCRIPTIONS_TAB,
  pageLayoutUniversalIdentifier:
    STANDARD_PAGE_LAYOUT.personRecordPage.universalIdentifier,
  title: 'Customer',
  icon: 'IconUserDollar',
  position: 12, // right after Home (10), before the standard tabs (20 on)
  layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
  widgets: [
    ...NEXT_STEPS.map(({ stage, lines }) => ({
      universalIdentifier: PERSON_NEXT_STEP_WIDGETS[stage],
      title: 'Next step',
      type: 'STANDALONE_RICH_TEXT' as const,
      conditionalDisplay: { '==': [{ var: 'selectedRecords.0.customerStatus' }, stage] },
      configuration: { configurationType: 'STANDALONE_RICH_TEXT' as const, body: noteBody(PERSON_NEXT_STEP_WIDGETS[stage], lines) },
    })),
    {
      // What the customer paid, left as commission and left to the business
      // (handlers/person-totals.ts), for the owner and the admin.
      //
      // WHY THE CONDITION AND NOT A ROLE: Twenty has no widget per role; the
      // visibility context is only the device and the record
      // (`WidgetVisibilityContext.ts`). But the record only carries the fields
      // its reader may read: for the Agent, who cannot read the totals, the
      // value never arrives and the block is not drawn — nor for a customer
      // with no confirmed payment yet, whose totals are empty.
      universalIdentifier: '1159979b-6c01-5c06-bdae-2af71337d89f',
      title: 'Totals',
      type: 'FIELDS',
      conditionalDisplay: { '!=': [{ var: 'selectedRecords.0.revenueTotal.amountMicros' }, null] },
      configuration: {
        configurationType: 'FIELDS',
        viewUniversalIdentifier: VIEW_PERSON_TOTALS_FIELDS,
        newFieldDefaultVisibility: false,
        shouldAllowUserToSeeHiddenFields: false,
      },
    },
    {
      universalIdentifier: '5ca7cb01-57ce-52f4-a7ef-23affa387ddd',
      title: 'Subscriptions',
      type: 'FIELD',
      configuration: {
        configurationType: 'FIELD',
        fieldMetadataId: SUBSCRIPTIONS_ON_PERSON_FIELD,
        fieldDisplayMode: 'TABLE',
        viewId: VIEW_WIDGET_PERSON_SUBSCRIPTIONS,
      },
    },
    {
      // The customer's payments, through the customer the app copies onto each
      // payment (handlers/payment-net.ts). Read-only: a payment is registered
      // with its form. Its row on the fields list is hidden by the installer
      // (layouts.ts), or it would show again as a list of chips.
      universalIdentifier: '27299cbd-185d-5cba-ab76-9c31b6de8f11',
      title: 'Payments',
      type: 'FIELD',
      configuration: {
        configurationType: 'FIELD',
        fieldMetadataId: PAYMENTS_ON_PERSON_FIELD,
        fieldDisplayMode: 'TABLE',
        viewId: VIEW_WIDGET_PERSON_PAYMENTS,
        isUIEditable: false,
      },
    },
  ],
});
