import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { VIEW_CUSTOMERS, VIEW_CUSTOMER_FUNNEL } from 'src/constants/universal-identifiers';
import {
  type SourceView,
  ensurePlatformViews,
  missingPlatformViews,
  platformViewId,
  renamedPlatformViews,
} from 'src/logic-functions/handlers/automations/platform-views';

// Una lista y un embudo de clientes por plataforma, copiados de las vistas de
// la app con un filtro más. Se crean una vez, con un id fijo, y luego son de
// quien los tiene: pulsar otra vez no crea nada. Siempre en español (#240).

const platforms = [
  { id: 'plat-enlinea', code: 'ENLINEA', name: 'ENLINEA' },
  { id: 'plat-mv', code: 'STREAMBOX', name: 'MV PLAY' },
];

const source = (patch: Partial<SourceView>): SourceView => ({
  id: 'view-customers',
  name: 'Customers',
  universalIdentifier: VIEW_CUSTOMERS,
  objectMetadataId: 'obj-person',
  type: 'TABLE',
  icon: 'IconUserDollar',
  position: 10,
  mainGroupByFieldMetadataId: null,
  kanbanAggregateOperation: null,
  kanbanAggregateOperationFieldMetadataId: null,
  viewFields: [
    { fieldMetadataId: 'f-name', position: 0, isVisible: true, size: 200, aggregateOperation: null },
    { fieldMetadataId: 'f-status', position: 1, isVisible: true, size: 150, aggregateOperation: null },
  ],
  viewFilters: [{ fieldMetadataId: 'f-status', operand: 'IS', value: ['ACTIVE', 'RENEWAL', 'INACTIVE'], subFieldName: null, viewFilterGroupId: null }],
  viewSorts: [],
  viewGroups: [],
  ...patch,
});

const funnel = source({
  id: 'view-funnel',
  name: 'Customer funnel',
  universalIdentifier: VIEW_CUSTOMER_FUNNEL,
  type: 'KANBAN',
  icon: 'IconLayoutKanban',
  position: 13,
  mainGroupByFieldMetadataId: 'f-status',
  kanbanAggregateOperation: 'COUNT',
  viewFilters: [],
  viewGroups: [
    { id: 'g-lead', fieldValue: 'LEAD', isVisible: true },
    { id: 'g-lost', fieldValue: 'LOST', isVisible: false },
    { id: 'g-blocked', fieldValue: 'BLOCKED', isVisible: false },
  ],
});

describe('missingPlatformViews', () => {
  test('a list and a funnel per platform, in Spanish whoever presses, each right after its source', () => {
    const planned = missingPlatformViews([source({}), funnel], platforms, new Set());

    assert.deepEqual(
      planned.map((view) => [view.name, view.position]),
      [
        ['Clientes · ENLINEA', 10.01],
        ['Clientes · STREAMBOX', 10.02],
        ['Embudo de clientes · ENLINEA', 13.01],
        ['Embudo de clientes · STREAMBOX', 13.02],
      ],
    );
    assert.equal(planned[0].id, platformViewId(VIEW_CUSTOMERS, 'plat-enlinea'));
  });

  test('the ids are stable: what exists, under any name, is not planned again', () => {
    const existing = new Set([platformViewId(VIEW_CUSTOMERS, 'plat-enlinea'), platformViewId(VIEW_CUSTOMER_FUNNEL, 'plat-enlinea')]);

    assert.deepEqual(
      missingPlatformViews([source({}), funnel], platforms, existing).map((view) => view.name),
      ['Clientes · STREAMBOX', 'Embudo de clientes · STREAMBOX'],
    );
    assert.notEqual(platformViewId(VIEW_CUSTOMERS, 'plat-mv'), platformViewId(VIEW_CUSTOMER_FUNNEL, 'plat-mv'));
  });

  test('without the source view, no copy', () => {
    assert.deepEqual(missingPlatformViews([funnel], platforms.slice(0, 1), new Set()).map((view) => view.name), ['Embudo de clientes · ENLINEA']);
  });
});

/** The metadata API, recorded: `getViews` answers the sources, and the rest is written down. */
const fakeMetadata = (sources: SourceView[], fail: (query: string) => boolean = () => false) => {
  const calls: { query: string; variables: Record<string, unknown> }[] = [];
  const gql = async <T,>(query: string, variables: Record<string, unknown> = {}): Promise<T> => {
    if (query.includes('getViews')) return { getViews: sources } as T;
    calls.push({ query, variables });
    if (fail(query)) throw new Error('refused');
    if (query.includes('getView(')) {
      return { getView: { viewGroups: ['LEAD', 'LOST', 'BLOCKED', ''].map((value) => ({ id: `new-${value || 'empty'}`, fieldValue: value, isVisible: true })) } } as T;
    }

    return {} as T;
  };

  return { gql, calls, named: (name: string) => calls.filter((call) => call.query.includes(name)) };
};

describe('ensurePlatformViews', () => {
  test('copies the list with its fields and filter, plus the platform', async () => {
    const api = fakeMetadata([source({})]);

    const result = await ensurePlatformViews(api.gql, { platforms: platforms.slice(0, 1), personPlatformFieldId: 'f-platform' });

    assert.deepEqual(result, { created: 1, skipped: 0, renamed: 0 });
    assert.deepEqual(api.named('createView(')[0].variables.input, {
      id: platformViewId(VIEW_CUSTOMERS, 'plat-enlinea'),
      name: 'Clientes · ENLINEA',
      objectMetadataId: 'obj-person',
      type: 'TABLE',
      icon: 'IconUserDollar',
      position: 10.01,
      visibility: 'WORKSPACE',
    });
    assert.equal((api.named('createManyViewFields')[0].variables.inputs as unknown[]).length, 2);
    assert.deepEqual(
      api.named('createViewFilter').map((call) => (call.variables.input as { fieldMetadataId: string; value: unknown }).value),
      [['ACTIVE', 'RENEWAL', 'INACTIVE'], { selectedRecordIds: ['plat-enlinea'] }],
    );
  });

  test('the funnel keeps its columns: Twenty makes one per stage, and the copy shows the ones the source shows', async () => {
    const api = fakeMetadata([funnel]);

    await ensurePlatformViews(api.gql, { platforms: platforms.slice(0, 1), personPlatformFieldId: 'f-platform' });

    const created = api.named('createView(')[0].variables.input as Record<string, unknown>;

    assert.equal(created.mainGroupByFieldMetadataId, 'f-status');
    assert.equal(created.kanbanAggregateOperation, 'COUNT');
    assert.equal(api.named('createManyViewGroups').length, 0, 'the columns are Twenty’s');
    assert.deepEqual(
      api.named('updateViewGroup').map((call) => call.variables.input),
      [
        { id: 'new-LOST', update: { isVisible: false } },
        { id: 'new-BLOCKED', update: { isVisible: false } },
        { id: 'new-empty', update: { isVisible: false } },
      ],
    );
  });

  test('half a copy goes: a failure after the view exists destroys it, and the next press starts over', async () => {
    const api = fakeMetadata([source({})], (query) => query.includes('createViewFilter'));

    const result = await ensurePlatformViews(api.gql, { platforms: platforms.slice(0, 1), personPlatformFieldId: 'f-platform' });

    assert.deepEqual(result, { created: 0, skipped: 1, renamed: 0 });
    assert.deepEqual(api.named('destroyView').map((call) => call.variables.id), [platformViewId(VIEW_CUSTOMERS, 'plat-enlinea')]);
  });

  test('a view that cannot be created is skipped, and nothing is destroyed: its id may be a view the admin deleted', async () => {
    const api = fakeMetadata([source({})], (query) => query.includes('createView('));

    const result = await ensurePlatformViews(api.gql, { platforms, personPlatformFieldId: 'f-platform' });

    assert.deepEqual(result, { created: 0, skipped: 2, renamed: 0 });
    assert.equal(api.named('destroyView').length, 0);
  });

  test('without the platform field or any platform, nothing is asked', async () => {
    const api = fakeMetadata([source({})]);

    assert.deepEqual(await ensurePlatformViews(api.gql, { platforms, personPlatformFieldId: null }), { created: 0, skipped: 0, renamed: 0 });
    assert.deepEqual(await ensurePlatformViews(api.gql, { platforms: [], personPlatformFieldId: 'f-platform' }), { created: 0, skipped: 0, renamed: 0 });
    assert.equal(api.calls.length, 0);
  });
});

// #240: las que salieron en inglés («Customers · ENLINEA», el idioma del admin) pasan al español; un nombre elegido a mano se queda.
describe('renamedPlatformViews', () => {
  test('the English name the app gave becomes the Spanish one; any other stays', () => {
    const views = [
      { id: platformViewId(VIEW_CUSTOMERS, 'plat-enlinea'), name: 'Customers · ENLINEA' },
      { id: platformViewId(VIEW_CUSTOMER_FUNNEL, 'plat-enlinea'), name: 'Embudo ENLINEA (el mío)' },
      { id: platformViewId(VIEW_CUSTOMER_FUNNEL, 'plat-mv'), name: 'Customer funnel · STREAMBOX' },
      { id: 'other', name: 'Customers · ENLINEA' },
    ];

    assert.deepEqual(renamedPlatformViews(views, platforms), [
      { id: platformViewId(VIEW_CUSTOMERS, 'plat-enlinea'), name: 'Clientes · ENLINEA' },
      { id: platformViewId(VIEW_CUSTOMER_FUNNEL, 'plat-mv'), name: 'Embudo de clientes · STREAMBOX' },
    ]);
  });

  test('ensurePlatformViews renames them through updateView, and a refusal leaves the name', async () => {
    const existing = { ...source({ id: platformViewId(VIEW_CUSTOMERS, 'plat-enlinea'), name: 'Customers · ENLINEA', universalIdentifier: null }) };
    const api = fakeMetadata([source({}), existing]);

    const result = await ensurePlatformViews(api.gql, { platforms: platforms.slice(0, 1), personPlatformFieldId: 'f-platform' });

    assert.equal(result.renamed, 1);
    assert.deepEqual(api.named('updateView(').map((call) => call.variables), [
      { id: platformViewId(VIEW_CUSTOMERS, 'plat-enlinea'), input: { name: 'Clientes · ENLINEA' } },
    ]);

    const refused = fakeMetadata([source({}), existing], (query) => query.includes('updateView('));

    assert.equal((await ensurePlatformViews(refused.gql, { platforms: platforms.slice(0, 1), personPlatformFieldId: 'f-platform' })).renamed, 0);
  });
});
