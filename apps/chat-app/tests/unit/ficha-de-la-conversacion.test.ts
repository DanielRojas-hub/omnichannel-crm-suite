import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

import { ViewFilterOperand, ViewSortDirection, ViewType } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER,
  CONVERSATIONS_ON_PERSON_FIELD,
  CONV_DISPLAY_ID_FIELD,
  CONV_IS_LIVE_FIELD,
  CONV_LAST_MESSAGE_AT_FIELD,
  CONV_PERSON_FIELD,
  CONV_SNOOZED_UNTIL_FIELD,
  CONV_TEAM_FIELD,
  CONV_TAB_ATTACH,
  CONV_TAB_CUSTOMER,
  CONV_TAB_CUSTOMER_CONVERSATIONS_WIDGET,
  CONV_TAB_CUSTOMER_NO_PERSON_WIDGET,
  CONV_TAB_FICHA,
  CONV_TAB_FICHA_WIDGET,
  CONV_TAB_NOTES,
  CONV_TAB_TASKS,
  CONV_TAB_TIMELINE,
  VIEW_CONVERSATION_PERSON_CONVERSATIONS,
  VIEW_CONVERSATION_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';
import pushConversationEdit from 'src/logic-functions/chat-push-conversation-edit.logic-function';
import conversation from 'src/objects/chat-conversation.object';
import conversationsWidget from 'src/page-layouts/conversation-customer-conversations.page-layout-widget';
import noPersonWidget from 'src/page-layouts/conversation-customer-no-person.page-layout-widget';
import fieldsWidget from 'src/page-layouts/conversation-record-fields.page-layout-widget';
import layout from 'src/page-layouts/conversation-record.page-layout';
import view from 'src/views/conversation-person-conversations.view';
import recordFields from 'src/views/conversation-record-fields.view';

// LA FICHA DE LA CONVERSACIÓN: «CONVERSACIÓN» Y «CLIENTE» (2026-09-27)
//
// Dos cosas que solo se verían en la pantalla. Un apply no valida la tabla
// encadenada —conversación → persona → sus conversaciones—: una cadena mal
// escrita se instala sin error y no pinta nada. Y dentro de «Cliente» los índices
// del 0 al 9 son de Subscriptions, que pone ahí los datos, las suscripciones y
// los pagos: Twenty no impide que dos widgets compartan índice, y el orden entre
// ellos quedaría a lo que devuelva la base.

type Widget = {
  type: string;
  conditionalDisplay?: unknown;
  configuration: Record<string, unknown>;
};
type Tab = { universalIdentifier: string; title: string; position: number; layoutMode?: string; widgets?: Widget[] };
type LooseWidget = Widget & {
  universalIdentifier: string;
  pageLayoutTabUniversalIdentifier: string;
  title: string;
  position: { layoutMode: string; index: number };
};
type ViewConfig = {
  objectUniversalIdentifier: string;
  type: string;
  fields: { fieldMetadataUniversalIdentifier: string; position: number; isVisible: boolean }[];
  filters?: { fieldMetadataUniversalIdentifier: string; operand: string; value: unknown }[];
  sorts?: { fieldMetadataUniversalIdentifier: string; direction: string }[];
};

const tabs = (layout as unknown as { config: { tabs: Tab[] } }).config.tabs;
const viewConfig = (view as unknown as { config: ViewConfig }).config;
const loose = (widget: unknown) => (widget as { config: LooseWidget }).config;

const tab = (id: string): Tab => {
  const found = tabs.find((candidate) => candidate.universalIdentifier === id);

  assert.ok(found, `falta la pestaña ${id}`);

  return found;
};

const SOLO_CON_PERSONA = { '!=': [{ var: 'selectedRecords.0.personId' }, null] };
const SOLO_SIN_PERSONA = { '==': [{ var: 'selectedRecords.0.personId' }, null] };

describe('ficha de la conversación: las pestañas', () => {
  test('Conversación, Cliente y al final las herramientas', () => {
    const ordered = [...tabs].sort((a, b) => a.position - b.position);

    assert.deepEqual(
      ordered.map(({ title, position }) => [title, position]),
      [['Conversation', 0], ['Customer', 10], ['Tasks', 30], ['Notes', 40], ['Timeline', 45], ['Attachments', 50]],
    );
    assert.equal(ordered[0].universalIdentifier, CONV_TAB_FICHA);
    assert.equal(ordered[1].universalIdentifier, CONV_TAB_CUSTOMER);
    assert.deepEqual(
      [CONV_TAB_TASKS, CONV_TAB_NOTES, CONV_TAB_TIMELINE, CONV_TAB_ATTACH],
      ordered.slice(2).map((candidate) => candidate.universalIdentifier),
    );
  });

  test('ninguna posición repetida', () => {
    const positions = tabs.map((candidate) => candidate.position);

    assert.equal(new Set(positions).size, positions.length);
  });

  test('cada título tiene su español: el validador de Chat no avisa de un hueco, y saldría en inglés', () => {
    const catalog = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'locales', 'es-ES.json'), 'utf8')) as Record<
      string,
      Record<string, string>
    >;

    for (const { title } of tabs) {
      assert.ok(catalog['pageLayoutTab.title'][title], `sin español: ${title}`);
    }
    assert.equal(catalog['pageLayoutTab.title'].Conversation, 'Conversación');
    assert.equal(catalog['pageLayoutTab.title'].Customer, 'Cliente');
  });
});

describe('ficha de la conversación: la pestaña «Cliente» (2026-09-27)', () => {
  const conversations = loose(conversationsWidget);
  const noPerson = loose(noPersonWidget);

  test('no declara widgets: del 0 al 9 son de Subscriptions, y lo de Chat va suelto', () => {
    assert.deepEqual(tab(CONV_TAB_CUSTOMER).widgets ?? [], []);
    assert.equal(tab(CONV_TAB_CUSTOMER).layoutMode, 'VERTICAL_LIST');
  });

  test('las conversaciones del cliente: sueltas, con su id de siempre y en el 10', () => {
    assert.equal(conversations.universalIdentifier, CONV_TAB_CUSTOMER_CONVERSATIONS_WIDGET);
    assert.equal(conversations.pageLayoutTabUniversalIdentifier, CONV_TAB_CUSTOMER);
    assert.deepEqual(conversations.position, { layoutMode: 'VERTICAL_LIST', index: 10 });
  });

  test('una tabla de solo lectura, conversación → persona → sus conversaciones, solo con persona', () => {
    assert.equal(conversations.type, 'FIELD');
    assert.deepEqual(conversations.configuration, {
      configurationType: 'FIELD',
      fieldMetadataId: CONV_PERSON_FIELD,
      nestedRelationFieldMetadataId: CONVERSATIONS_ON_PERSON_FIELD,
      fieldDisplayMode: 'TABLE',
      viewId: VIEW_CONVERSATION_PERSON_CONVERSATIONS,
      isUIEditable: false,
    });
    assert.deepEqual(conversations.conditionalDisplay, SOLO_CON_PERSONA);
  });

  test('su vista: conversaciones de la persona actual, solo las vivas y la última primero', () => {
    assert.equal(viewConfig.objectUniversalIdentifier, CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER);
    assert.equal(viewConfig.type, ViewType.TABLE_WIDGET);
    assert.deepEqual(
      viewConfig.filters?.map(({ fieldMetadataUniversalIdentifier, operand, value }) => ({ fieldMetadataUniversalIdentifier, operand, value })),
      [
        {
          fieldMetadataUniversalIdentifier: CONV_PERSON_FIELD,
          operand: ViewFilterOperand.IS,
          value: { selectedRecordIds: [], isCurrentRecordSelected: true },
        },
        { fieldMetadataUniversalIdentifier: CONV_IS_LIVE_FIELD, operand: ViewFilterOperand.IS, value: true },
      ],
    );
    assert.deepEqual(
      viewConfig.sorts?.map(({ fieldMetadataUniversalIdentifier, direction }) => ({ fieldMetadataUniversalIdentifier, direction })),
      [{ fieldMetadataUniversalIdentifier: CONV_LAST_MESSAGE_AT_FIELD, direction: ViewSortDirection.DESC }],
    );
  });

  test('la vista abre con el título: si está, Twenty lo exige primero y visible', () => {
    const first = [...viewConfig.fields].sort((a, b) => a.position - b.position)[0];

    assert.equal(first.fieldMetadataUniversalIdentifier, CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER);
    assert.equal(first.isVisible, true);
  });

  test('sin cliente, un aviso en el 11: si no, Twenty quitaría la pestaña sin explicar por qué', () => {
    assert.equal(noPerson.universalIdentifier, CONV_TAB_CUSTOMER_NO_PERSON_WIDGET);
    assert.equal(noPerson.pageLayoutTabUniversalIdentifier, CONV_TAB_CUSTOMER);
    assert.equal(noPerson.type, 'STANDALONE_RICH_TEXT');
    assert.deepEqual(noPerson.position, { layoutMode: 'VERTICAL_LIST', index: 11 });
    assert.deepEqual(noPerson.conditionalDisplay, SOLO_SIN_PERSONA);
  });

  test('el aviso dice dónde enlazar a la persona, y no nombra a Subscriptions: Chat puede ir solo', () => {
    const { markdown, blocknote } = noPerson.configuration.body as { markdown: string; blocknote: string };

    assert.match(markdown, /«Conversación» → Persona/);
    assert.doesNotMatch(markdown, /subscri|suscrip/i);
    assert.equal((JSON.parse(blocknote) as { content: { text: string }[] }[])[0].content[0].text, markdown);
  });
});

describe('ficha de la conversación: la pestaña «Conversación»', () => {
  const widget = loose(fieldsWidget);

  test('no declara widgets: los campos van sueltos', () => {
    assert.deepEqual(tab(CONV_TAB_FICHA).widgets ?? [], []);
  });

  test('los campos, sueltos y en el 10: del 0 al 9 quedan para Subscriptions', () => {
    assert.equal(widget.universalIdentifier, CONV_TAB_FICHA_WIDGET);
    assert.equal(widget.pageLayoutTabUniversalIdentifier, CONV_TAB_FICHA);
    assert.equal(widget.type, 'FIELDS');
    assert.deepEqual(widget.position, { layoutMode: 'VERTICAL_LIST', index: 10 });
    assert.equal(widget.configuration.viewUniversalIdentifier, VIEW_CONVERSATION_RECORD_FIELDS);
  });

  test('ya no hay tarjeta «Persona» de Twenty en ninguna pestaña', () => {
    const cards = [...tabs.flatMap((candidate) => candidate.widgets ?? []), loose(conversationsWidget)].filter(
      (w) => w.configuration.fieldDisplayMode === 'CARD',
    );

    assert.deepEqual(cards, []);
  });
});

describe('ficha de la conversación: los campos (2026-09-26)', () => {
  const fields = (recordFields as unknown as { config: ViewConfig }).config.fields;
  const objectFields = (conversation as unknown as {
    config: { fields: { universalIdentifier: string; isUIEditable?: boolean }[] };
  }).config.fields;
  const shown = (id: string) => fields.find((field) => field.fieldMetadataUniversalIdentifier === id)?.isVisible;
  const editable = (id: string) => objectFields.find((field) => field.universalIdentifier === id)?.isUIEditable !== false;

  test('«Número» oculto: no es algo que el agente necesite a la vista', () => {
    assert.equal(shown(CONV_DISPLAY_ID_FIELD), false);
  });

  test('«Pospuesto hasta» visible y editable: se pospone ahí', () => {
    assert.equal(shown(CONV_SNOOZED_UNTIL_FIELD), true);
    assert.equal(editable(CONV_SNOOZED_UNTIL_FIELD), true);
  });

  test('el equipo, oculto y de solo lectura: fuera la asignación de equipos', () => {
    assert.equal(shown(CONV_TEAM_FIELD), false);
    assert.equal(editable(CONV_TEAM_FIELD), false);
  });

  test('el listener lleva la fecha a Chatwoot y ya no mira el equipo', () => {
    const { updatedFields } = (pushConversationEdit as unknown as {
      config: { databaseEventTriggerSettings: { updatedFields: string[] } };
    }).config.databaseEventTriggerSettings;

    assert.ok(updatedFields.includes('snoozedUntil'));
    assert.ok(!updatedFields.includes('chatTeam'));
  });
});
