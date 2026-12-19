// One list of customers and one funnel per platform ("Customers · ENLINEA",
// "Customer funnel · ENLINEA"): the app's two views with a filter on the
// person's platform, so whoever sells for one company sees its customers.
// Order, not security — one workspace, several companies (plan de mejoras):
// anyone can open any of them, or drop the filter.
//
// Shared views, created for each active platform that has none yet: by the
// admin's "Arrange pages", or by the owner from their Home (#240). Each copy
// has a stable id (source view + platform), so pressing again finds it; after
// that it is theirs, and nothing here changes it — but its name, while it
// still is the English one the app used to give. A copy someone deleted is
// not brought back: its id is taken.
//
// In Spanish, whoever presses (#240): Twenty does not translate a view it did
// not get from an app manifest, and they came out in the language of whoever
// pressed, «Clientes · AUD» next to «Customers · ENLINEA».
//
// A copy is the app's view as it is in the workspace when the button is
// pressed: its fields, filters, sorts and, for the funnel, which columns show.
// The columns themselves Twenty creates with the view, one per stage. Through
// the metadata API with the delegated token of whoever pressed it. A shared
// view needs the VIEWS permission, and since Twenty 2.42 it has to be in both
// roles: the user's (admin and Owner have it) and the app's function role,
// which is why default-role.ts carries it (#303).

import { VIEW_CUSTOMERS, VIEW_CUSTOMER_FUNNEL } from 'src/constants/universal-identifiers';

import { type PlatformRef } from '../platform-from-chat';
import { stableId } from './catalog';

type Gql = <T = unknown>(query: string, variables?: Record<string, unknown>, endpoint?: 'graphql' | 'metadata') => Promise<T>;

export type SourceView = {
  id: string;
  name: string;
  universalIdentifier: string | null;
  objectMetadataId: string;
  type: string | null;
  icon: string | null;
  position: number | null;
  mainGroupByFieldMetadataId: string | null;
  kanbanAggregateOperation: string | null;
  kanbanAggregateOperationFieldMetadataId: string | null;
  viewFields: { fieldMetadataId: string; position: number | null; isVisible: boolean | null; size: number | null; aggregateOperation: string | null }[];
  viewFilters: { fieldMetadataId: string; operand: string | null; value: unknown; subFieldName: string | null; viewFilterGroupId: string | null }[];
  viewSorts: { fieldMetadataId: string; direction: string | null; subFieldName: string | null }[];
  viewGroups: { id: string; fieldValue: string; isVisible: boolean | null }[];
};

/** The app's views that get a copy per platform, and the name each copy starts with. */
export type SourceNames = { customers: string; funnel: string };

export const PLATFORM_VIEW_NAMES: SourceNames = { customers: 'Clientes', funnel: 'Embudo de clientes' };

/** What the copies were called when they came in the language of whoever pressed, English for the admin. */
const ENGLISH_NAMES: SourceNames = { customers: 'Customers', funnel: 'Customer funnel' };

const SOURCES: { universalIdentifier: string; name: keyof SourceNames }[] = [
  { universalIdentifier: VIEW_CUSTOMERS, name: 'customers' },
  { universalIdentifier: VIEW_CUSTOMER_FUNNEL, name: 'funnel' },
];

export const platformViewId = (sourceUniversalIdentifier: string, platformId: string): string =>
  stableId(`platform-view:${sourceUniversalIdentifier}:${platformId}`);

const platformLabel = (platform: PlatformRef): string => platform.code ?? platform.name ?? platform.id;

/** The copies that still carry the English name the app gave them, with their Spanish one; a name somebody chose stays. */
export const renamedPlatformViews = (views: { id: string; name: string }[], platforms: PlatformRef[]): { id: string; name: string }[] =>
  SOURCES.flatMap(({ universalIdentifier, name }) =>
    platforms.flatMap((platform) => {
      const id = platformViewId(universalIdentifier, platform.id);
      const view = views.find((entry) => entry.id === id);

      return view && view.name === `${ENGLISH_NAMES[name]} · ${platformLabel(platform)}`
        ? [{ id, name: `${PLATFORM_VIEW_NAMES[name]} · ${platformLabel(platform)}` }]
        : [];
    }),
  );

export type PlannedView = { id: string; name: string; source: SourceView; platform: PlatformRef; position: number };

/** The copies that do not exist yet, in platform order, each right after its source in the list of views. */
export const missingPlatformViews = (sources: SourceView[], platforms: PlatformRef[], existingIds: Set<string>): PlannedView[] =>
  SOURCES.flatMap(({ universalIdentifier, name }) => {
    const source = sources.find((view) => view.universalIdentifier === universalIdentifier);

    if (!source) return [];

    return platforms.map((platform, index) => ({
      id: platformViewId(universalIdentifier, platform.id),
      name: `${PLATFORM_VIEW_NAMES[name]} · ${platformLabel(platform)}`,
      source,
      platform,
      position: (source.position ?? 0) + (index + 1) / 100,
    }));
  }).filter((planned) => !existingIds.has(planned.id));

/** The filter that makes a copy a platform's: the person's platform is this one. */
export const platformFilter = (platformFieldId: string, platformId: string) => ({
  fieldMetadataId: platformFieldId,
  operand: 'IS',
  value: { selectedRecordIds: [platformId] },
});

const SOURCE_VIEWS = `query {
  getViews {
    id name universalIdentifier objectMetadataId type icon position
    mainGroupByFieldMetadataId kanbanAggregateOperation kanbanAggregateOperationFieldMetadataId
    viewFields { fieldMetadataId position isVisible size aggregateOperation }
    viewFilters { fieldMetadataId operand value subFieldName viewFilterGroupId }
    viewSorts { fieldMetadataId direction subFieldName }
    viewGroups { id fieldValue isVisible }
  }
}`;

const VIEW_GROUPS = `query($id: String!) { getView(id: $id) { viewGroups { id fieldValue isVisible } } }`;

const createCopy = async (gql: Gql, planned: PlannedView, platformFieldId: string): Promise<void> => {
  const { source } = planned;

  // If this fails, nothing was created: an id taken by a view the admin
  // deleted ends here, and that view is left as it is.
  await gql(
    `mutation($input: CreateViewInput!) { createView(input: $input) { id } }`,
    {
      input: {
        id: planned.id,
        name: planned.name,
        objectMetadataId: source.objectMetadataId,
        type: source.type,
        icon: source.icon,
        position: planned.position,
        visibility: 'WORKSPACE',
        ...(source.mainGroupByFieldMetadataId ? { mainGroupByFieldMetadataId: source.mainGroupByFieldMetadataId } : {}),
        ...(source.kanbanAggregateOperation ? { kanbanAggregateOperation: source.kanbanAggregateOperation } : {}),
        ...(source.kanbanAggregateOperationFieldMetadataId
          ? { kanbanAggregateOperationFieldMetadataId: source.kanbanAggregateOperationFieldMetadataId }
          : {}),
      },
    },
    'metadata',
  );

  try {
    await fillCopy(gql, planned, platformFieldId);
  } catch (error) {
    // Half a copy — a list with no columns, or with no platform filter —
    // would pass for a finished one and never be looked at again: it goes,
    // and the next press starts over.
    await gql(`mutation($id: String!) { destroyView(id: $id) }`, { id: planned.id }, 'metadata').catch(() => undefined);
    throw error;
  }
};

const fillCopy = async (gql: Gql, planned: PlannedView, platformFieldId: string): Promise<void> => {
  const { source } = planned;

  await gql(
    `mutation($inputs: [CreateViewFieldInput!]!) { createManyViewFields(inputs: $inputs) { id } }`,
    {
      inputs: source.viewFields.map((field) => ({
        viewId: planned.id,
        fieldMetadataId: field.fieldMetadataId,
        position: field.position ?? 0,
        isVisible: field.isVisible !== false,
        ...(field.size !== null ? { size: field.size } : {}),
        ...(field.aggregateOperation ? { aggregateOperation: field.aggregateOperation } : {}),
      })),
    },
    'metadata',
  );

  // The source's own filters, then the platform's. Only the ones outside a
  // filter group: the app's views have none, and copying a group's logic is
  // more than a copy should guess.
  const filters = [
    ...source.viewFilters
      .filter((filter) => !filter.viewFilterGroupId)
      .map((filter) => ({
        fieldMetadataId: filter.fieldMetadataId,
        operand: filter.operand,
        value: filter.value,
        ...(filter.subFieldName ? { subFieldName: filter.subFieldName } : {}),
      })),
    platformFilter(platformFieldId, planned.platform.id),
  ];

  for (const filter of filters) {
    await gql(`mutation($input: CreateViewFilterInput!) { createViewFilter(input: $input) { id } }`, { input: { ...filter, viewId: planned.id } }, 'metadata');
  }

  for (const sort of source.viewSorts) {
    await gql(
      `mutation($input: CreateViewSortInput!) { createViewSort(input: $input) { id } }`,
      {
        input: {
          viewId: planned.id,
          fieldMetadataId: sort.fieldMetadataId,
          direction: sort.direction,
          ...(sort.subFieldName ? { subFieldName: sort.subFieldName } : {}),
        },
      },
      'metadata',
    );
  }

  // The funnel's columns: Twenty made one per stage, plus "No value", and
  // showed them all. The copy shows the ones the source shows — not Lost nor
  // Blocked, nor the empty one the app's funnel does not have.
  if (source.mainGroupByFieldMetadataId && source.viewGroups.length > 0) {
    const shown = new Set(source.viewGroups.filter((group) => group.isVisible !== false).map((group) => group.fieldValue));
    const created = await gql<{ getView: { viewGroups: { id: string; fieldValue: string; isVisible: boolean | null }[] } | null }>(
      VIEW_GROUPS,
      { id: planned.id },
      'metadata',
    );

    for (const group of created.getView?.viewGroups ?? []) {
      const visible = shown.has(group.fieldValue);

      if (visible === (group.isVisible !== false)) continue;

      await gql(
        `mutation($input: UpdateViewGroupInput!) { updateViewGroup(input: $input) { id } }`,
        { input: { id: group.id, update: { isVisible: visible } } },
        'metadata',
      );
    }
  }
};

/**
 * Creates the copies that are missing, and gives the Spanish name to the ones
 * that still carry the English one of the app. A copy that cannot be created
 * (its id taken by one somebody deleted, a permission) is counted as skipped,
 * and the rest go on; a name that cannot be changed is left as it is.
 */
export const ensurePlatformViews = async (
  gql: Gql,
  { platforms, personPlatformFieldId }: { platforms: PlatformRef[]; personPlatformFieldId: string | null },
): Promise<{ created: number; skipped: number; renamed: number }> => {
  if (!personPlatformFieldId || platforms.length === 0) return { created: 0, skipped: 0, renamed: 0 };

  const data = await gql<{ getViews: SourceView[] }>(SOURCE_VIEWS, {}, 'metadata');
  const planned = missingPlatformViews(data.getViews, platforms, new Set(data.getViews.map((view) => view.id)));
  let created = 0;
  let skipped = 0;
  let renamed = 0;

  for (const view of renamedPlatformViews(data.getViews, platforms)) {
    try {
      await gql(`mutation($id: String!, $input: UpdateViewInput!) { updateView(id: $id, input: $input) { id } }`, { id: view.id, input: { name: view.name } }, 'metadata');
      renamed += 1;
    } catch {
      // Left as it was.
    }
  }

  for (const view of planned) {
    try {
      await createCopy(gql, view, personPlatformFieldId);
      created += 1;
    } catch {
      skipped += 1;
    }
  }

  return { created, skipped, renamed };
};
