import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

import { ViewFilterOperand, ViewType } from 'twenty-sdk/define';

import { AGENT } from 'src/constants/role-matrix';
import {
  CHAT_CONVERSATION_CUSTOMER_TAB,
  CHAT_CONVERSATION_OBJECT,
  CHAT_CONVERSATION_PERSON_FIELD,
  CHAT_DASHBOARD_ATTENTION_LAYOUT,
  CHAT_INBOX_PAGE_LAYOUT,
  CONVERSATION_CUSTOMER_CARD_WIDGET,
  CONVERSATION_CUSTOMER_PAYMENTS_WIDGET,
  CONVERSATION_CUSTOMER_SUBSCRIPTIONS_WIDGET,
  CUSTOMER_CARD_FRONT_COMPONENT,
  PAYMENTS_ON_PERSON_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PERSON_FIELD,
  SUBSCRIPTIONS_ON_PERSON_FIELD,
  SUBSCRIPTION_OBJECT,
  SUB_PERSON_FIELD,
  VIEW_WIDGET_CONVERSATION_SUBSCRIPTIONS,
  VIEW_WIDGET_PERSON_PAYMENTS,
} from 'src/constants/universal-identifiers';
import paymentsOnPerson from 'src/fields/payments-on-person.field';
import payment from 'src/objects/payment.object';
import customerCard from 'src/page-layouts/conversation-customer-card.page-layout-widget';
import paymentsWidget from 'src/page-layouts/conversation-customer-payments.page-layout-widget';
import subscriptionsWidget from 'src/page-layouts/conversation-customer-subscriptions.page-layout-widget';
import paymentsView from 'src/views/widget-person--payments.view';
import subscriptionsView from 'src/views/widget-conversation--subscriptions.view';

// LO QUE ESTA APP CUELGA DE LA PESTAÑA «CLIENTE» DE LA CONVERSACIÓN (2026-09-27)
//
// La app depende de Chat desde el 2026-09-26: pone al cliente dentro de la
// conversación, para que el agente lo tenga sin salir de ella. Desde el
// 2026-09-27 todo va en la pestaña «Cliente» de Chat: los datos del cliente (0),
// sus suscripciones (1) y sus pagos (2), encima de las conversaciones de Chat
// (10). Esto fija lo que ese acoplamiento es, para que no crezca sin que nadie lo
// decida, y lo que un apply no comprueba: una tabla encadenada mal escrita se
// instala sin error y no pinta nada.

type Widget = {
  universalIdentifier: string;
  pageLayoutTabUniversalIdentifier: string;
  title: string;
  type: string;
  conditionalDisplay?: unknown;
  position: { layoutMode: string; index: number; heightBehavior?: string };
  configuration: Record<string, unknown>;
};
type ViewConfig = {
  objectUniversalIdentifier: string;
  type: string;
  fields: { fieldMetadataUniversalIdentifier: string }[];
  filters?: { fieldMetadataUniversalIdentifier: string; operand: string; value: unknown }[];
};
type FieldConfig = {
  universalIdentifier: string;
  name: string;
  isUIEditable?: boolean;
  relationTargetObjectMetadataUniversalIdentifier?: string;
  relationTargetFieldMetadataUniversalIdentifier?: string;
};

const configOf = <T>(definition: unknown): T => (definition as { config: T }).config;

const SOLO_CON_PERSONA = { '!=': [{ var: 'selectedRecords.0.personId' }, null] };

/** Las dos tablas: título, definición, segundo salto, vista e índice en «Cliente». */
const TABLES: [string, Widget, string, string, number][] = [
  ['Subscriptions', configOf<Widget>(subscriptionsWidget), SUBSCRIPTIONS_ON_PERSON_FIELD, VIEW_WIDGET_CONVERSATION_SUBSCRIPTIONS, 1],
  ['Payments', configOf<Widget>(paymentsWidget), PAYMENTS_ON_PERSON_FIELD, VIEW_WIDGET_PERSON_PAYMENTS, 2],
];

// Retirados el 2026-09-27: las pestañas «Subscriptions» y «Payments» de esta app
// en la página de la conversación, y sus tablas. Twenty borra una pestaña con
// sus widgets antes de actualizar ninguno: una tabla «mudada» con el id de
// antes desaparecería en silencio.
const RETIRED = [
  '0cd1c694-ff0e-5aac-a12d-44a2430b7dfe',
  'c79428b7-844f-5247-afec-25dca0af9aaa',
  '173ccdbb-dcc7-5658-aa56-6a2fa9fc941b',
  '3c897e75-5638-57c7-9f91-0e954601567b',
];
const CHAT_CONVERSATION_PAGE_LAYOUT = 'a5661405-5bea-4834-85df-83b988358089';

const SRC = join(import.meta.dirname, '..', '..', 'src');
const CHAT_SRC = join(import.meta.dirname, '..', '..', '..', 'chat-app', 'src');
const CHAT_CONSTANTS = readFileSync(join(CHAT_SRC, 'constants', 'universal-identifiers.ts'), 'utf8');
const LAYOUT_FILES = readdirSync(join(SRC, 'page-layouts')).map((file) => [file, readFileSync(join(SRC, 'page-layouts', file), 'utf8')] as const);

/** El valor de una constante de Chat, leído como texto: algunas van partidas en dos líneas. */
const chatConstant = (name: string): string | undefined =>
  new RegExp(`export const ${name} =\\s*'([0-9a-f-]{36})'`).exec(CHAT_CONSTANTS)?.[1];

/** El índice que un widget suelto de Chat declara, leído de su fichero. */
const chatIndex = (file: string): number =>
  Number(/index: (\d+),/.exec(readFileSync(join(CHAT_SRC, 'page-layouts', file), 'utf8'))?.[1] ?? Number.NaN);

describe('the coupling with Chat', () => {
  test('every Chat id this app copies still matches Chat', () => {
    for (const [ours, theirs] of [
      [CHAT_CONVERSATION_OBJECT, 'CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER'],
      [CHAT_INBOX_PAGE_LAYOUT, 'INBOX_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER'],
      [CHAT_DASHBOARD_ATTENTION_LAYOUT, 'LAYOUT_DASHBOARD_ATTENTION'],
      [CHAT_CONVERSATION_CUSTOMER_TAB, 'CONV_TAB_CUSTOMER'],
      [CHAT_CONVERSATION_PERSON_FIELD, 'CONV_PERSON_FIELD'],
    ]) {
      assert.equal(chatConstant(theirs), ours, `${theirs} changed in chat-app`);
    }
  });

  test('the page layouts name only the conversation\'s "Customer" tab and its person relation', () => {
    const named = new Set(LAYOUT_FILES.flatMap(([, source]) => source.match(/\bCHAT_[A-Z_]+\b/g) ?? []));

    assert.deepEqual([...named].sort(), ['CHAT_CONVERSATION_CUSTOMER_TAB', 'CHAT_CONVERSATION_PERSON_FIELD']);
  });

  test('no tab of this app on the conversation page: everything goes in Chat\'s "Customer" tab', () => {
    assert.deepEqual(
      LAYOUT_FILES.filter(([, source]) => source.includes(CHAT_CONVERSATION_PAGE_LAYOUT)).map(([file]) => file),
      [],
    );
  });

  test('the retired tabs and tables are not reused: the tables got new ids', () => {
    for (const [file, source] of LAYOUT_FILES) {
      for (const id of RETIRED) assert.ok(!source.includes(id), `${file} names the retired ${id}`);
    }
    for (const [title, widget] of TABLES) assert.ok(!RETIRED.includes(widget.universalIdentifier), title);
  });
});

describe('on Chat\'s "Customer" tab (2026-09-27)', () => {
  const details = configOf<Widget>(customerCard);

  test('details, subscriptions and payments at 0, 1 and 2, before Chat\'s conversations (10) and its note (11)', () => {
    assert.deepEqual(
      [details, ...TABLES.map(([, widget]) => widget)].map((widget) => [widget.pageLayoutTabUniversalIdentifier, widget.position.index]),
      [
        [CHAT_CONVERSATION_CUSTOMER_TAB, 0],
        [CHAT_CONVERSATION_CUSTOMER_TAB, 1],
        [CHAT_CONVERSATION_CUSTOMER_TAB, 2],
      ],
    );
    assert.equal(chatIndex('conversation-customer-conversations.page-layout-widget.ts'), 10, 'Chat\'s conversations moved from 10');
    assert.equal(chatIndex('conversation-customer-no-person.page-layout-widget.ts'), 11, 'Chat\'s note moved from 11');
  });

  test('the details: our component, on top, only with a customer', () => {
    assert.equal(details.universalIdentifier, CONVERSATION_CUSTOMER_CARD_WIDGET);
    assert.equal(details.title, 'Details');
    assert.equal(details.type, 'FRONT_COMPONENT');
    assert.deepEqual(details.position, { layoutMode: 'VERTICAL_LIST', index: 0, heightBehavior: 'FIT_CONTENT' });
    assert.deepEqual(details.configuration, { configurationType: 'FRONT_COMPONENT', frontComponentUniversalIdentifier: CUSTOMER_CARD_FRONT_COMPONENT });
    assert.deepEqual(details.conditionalDisplay, SOLO_CON_PERSONA);
  });

  for (const [title, widget, secondHop, viewId, index] of TABLES) {
    test(`${title}: one read-only table, conversation → person → ${title.toLowerCase()}, only with a customer`, () => {
      assert.equal(widget.title, title);
      assert.equal(widget.type, 'FIELD');
      assert.deepEqual(widget.position, { layoutMode: 'VERTICAL_LIST', index });
      assert.deepEqual(widget.configuration, {
        configurationType: 'FIELD',
        fieldMetadataId: CHAT_CONVERSATION_PERSON_FIELD,
        nestedRelationFieldMetadataId: secondHop,
        fieldDisplayMode: 'TABLE',
        viewId,
        isUIEditable: false,
      });
      assert.deepEqual(widget.conditionalDisplay, SOLO_CON_PERSONA);
    });
  }

  test('the new table ids are ours and different', () => {
    assert.deepEqual(
      TABLES.map(([, widget]) => widget.universalIdentifier),
      [CONVERSATION_CUSTOMER_SUBSCRIPTIONS_WIDGET, CONVERSATION_CUSTOMER_PAYMENTS_WIDGET],
    );
  });
});

describe('the views of those tables', () => {
  /** The only filter: that relation is the page's current record, which the widget makes the person. */
  const scopedBy = (fieldMetadataUniversalIdentifier: string) => [
    { fieldMetadataUniversalIdentifier, operand: ViewFilterOperand.IS, value: { selectedRecordIds: [], isCurrentRecordSelected: true } },
  ];
  const filtersOf = (config: ViewConfig) =>
    config.filters?.map(({ fieldMetadataUniversalIdentifier, operand, value }) => ({ fieldMetadataUniversalIdentifier, operand, value }));

  test('subscriptions: filtered by their person, the inverse of the second hop', () => {
    const config = configOf<ViewConfig>(subscriptionsView);

    assert.equal(config.objectUniversalIdentifier, SUBSCRIPTION_OBJECT);
    assert.equal(config.type, ViewType.TABLE_WIDGET);
    assert.deepEqual(filtersOf(config), scopedBy(SUB_PERSON_FIELD));
  });

  test('payments: filtered by the customer the app copies onto each payment', () => {
    const config = configOf<ViewConfig>(paymentsView);

    assert.equal(config.objectUniversalIdentifier, PAYMENT_OBJECT);
    assert.equal(config.type, ViewType.TABLE_WIDGET);
    assert.deepEqual(filtersOf(config), scopedBy(PAYMENT_PERSON_FIELD));
  });

  test('payments: no column the Agent cannot read, or the whole table fails for them', () => {
    const hidden = new Set(AGENT.hiddenFields.filter(({ object }) => object === 'payment').map(({ field }) => field));
    const shown = configOf<ViewConfig>(paymentsView).fields.map((field) => field.fieldMetadataUniversalIdentifier);

    assert.ok(hidden.size > 0, 'the Agent hides some payment fields');
    assert.deepEqual(shown.filter((field) => hidden.has(field)), []);
  });
});

describe('payment.person and person.payments', () => {
  const personField = configOf<{ fields: FieldConfig[] }>(payment).fields.find((field) => field.universalIdentifier === PAYMENT_PERSON_FIELD);
  const inverse = configOf<FieldConfig>(paymentsOnPerson);

  test('point at each other', () => {
    assert.ok(personField, 'payment has no person field');
    assert.equal(personField.relationTargetFieldMetadataUniversalIdentifier, PAYMENTS_ON_PERSON_FIELD);
    assert.equal(inverse.universalIdentifier, PAYMENTS_ON_PERSON_FIELD);
    assert.equal(inverse.relationTargetObjectMetadataUniversalIdentifier, PAYMENT_OBJECT);
    assert.equal(inverse.relationTargetFieldMetadataUniversalIdentifier, PAYMENT_PERSON_FIELD);
  });

  test('are written by the app only', () => {
    assert.equal(personField?.isUIEditable, false);
    assert.equal(inverse.isUIEditable, false);
  });
});

describe('the commands on a conversation (2026-09-27)', () => {
  const dir = join(SRC, 'command-menu-items');
  const onConversations = readdirSync(dir)
    .map((file) => [file, readFileSync(join(dir, file), 'utf8')] as const)
    .filter(([, source]) => /availabilityObjectUniversalIdentifier: CHAT_CONVERSATION_OBJECT\b/.test(source));

  test('quote, follow up, a new service and a new payment, all only with a customer', () => {
    assert.deepEqual(onConversations.map(([file]) => file).sort(), [
      'conversation-follow-up.command-menu-item.ts',
      'conversation-new-payment.command-menu-item.ts',
      'conversation-new-service.command-menu-item.ts',
      'conversation-quote.command-menu-item.ts',
    ]);

    for (const [file, source] of onConversations) {
      assert.match(source, /!noneDefined\(selectedRecords, 'personId'\)/, file);
    }
  });

  test('New payment and New service are pinned, next to the heart; the other two stay in ⋯', () => {
    const pinned = onConversations.filter(([, source]) => /^\s*isPinned: true,$/m.test(source));

    assert.deepEqual(pinned.map(([file]) => file).sort(), [
      'conversation-new-payment.command-menu-item.ts',
      'conversation-new-service.command-menu-item.ts',
    ]);

    for (const [file, source] of onConversations.filter(([candidate]) => !pinned.some(([name]) => name === candidate))) {
      assert.match(source, /^\s*isPinned: false,$/m, file);
    }
  });

  test('the footer labels only one pinned item, the first with a short label: New payment is the only one with it', () => {
    const labelled = onConversations.filter(([, source]) => /^\s*isPinned: true,$/m.test(source) && /^\s*shortLabel:/m.test(source));

    assert.deepEqual(labelled.map(([file]) => file), ['conversation-new-payment.command-menu-item.ts']);
    assert.match(labelled[0][1], /^\s*shortLabel: 'New payment',$/m);
  });

  test('the person\'s "Customer" panel is gone', () => {
    assert.deepEqual(
      readdirSync(join(SRC, 'front-components')).filter((file) => file.includes('customer-panel')),
      [],
    );
  });
});
