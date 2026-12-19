// Where the app's fields sit on the pages Twenty already owns.
//
// A field the app adds to an existing object lands wherever Twenty puts it:
// on the record page, in the last group ("System"); on a list, as the last
// column. The manifest cannot say otherwise — a `defineViewField` on a view
// that already has one for that field is rejected as a duplicate, and an
// apply never moves a view field to another group nor hides a group (Twenty
// compares neither `viewFieldGroupId` nor a group's `isVisible`) — so the
// installer does it, through the metadata API, with the same delegated token
// the workflow builder uses. Idempotent: nothing moves twice.
//
// The pages are found by object and type, not by the SDK's universal
// identifiers: the executor's copy of the SDK is not the one this app was
// built with, and a constant that is missing there silently finds nothing.
// For the same reason a group is found by the fields it holds, not by its
// label.

import { VIEW_PERSON_TOTALS_FIELDS } from 'src/constants/universal-identifiers';

type Gql = <T = unknown>(query: string, variables?: Record<string, unknown>, endpoint?: 'graphql' | 'metadata') => Promise<T>;

export type ViewRow = {
  id: string;
  name: string;
  type: string | null;
  universalIdentifier: string | null;
  objectMetadataId: string;
  viewFieldGroups: { id: string; name: string | null; position: number | null; isVisible?: boolean | null }[] | null;
  viewFields: { id: string; fieldMetadataId: string; position: number | null; viewFieldGroupId: string | null; isVisible?: boolean | null }[];
};

export type ObjectRow = { id: string; nameSingular: string; fields: { id: string; name: string }[] };

export type LayoutMove = { viewFieldId: string; update: { position: number; viewFieldGroupId?: string } };

/**
 * On the person record page, first in the group of emails and phones: what the
 * agent needs to know before writing. The funnel first — the stage, where they
 * buy, since when, what was quoted and, if lost, why — then the price list and
 * the day they became a customer.
 */
const PERSON_FIRST = [
  'customerStatus',
  'platform',
  'stageChangedAt',
  'quotedPackage',
  'quotedAmount',
  'lostReason',
  'priceTier',
  'customerSince',
];

/** The person's company fields. A group that only shows these is hidden: this business sells to people, not to companies. */
const PERSON_COMPANY_FIELDS = ['jobTitle', 'linkedinLink', 'xLink'];

const fieldIds = (objects: ObjectRow[], nameSingular: string): Map<string, string> => {
  const object = objects.find((row) => row.nameSingular === nameSingular);

  return new Map((object?.fields ?? []).map((field) => [field.name, field.id]));
};

/**
 * The app's own FIELDS_WIDGET views on standard objects: blocks of a few
 * fields, not the record page. Without this, a person has two such views and
 * the first found could be the totals block.
 */
const APP_FIELDS_VIEWS = new Set([VIEW_PERSON_TOTALS_FIELDS]);

/** The record page of an object: its FIELDS_WIDGET view, not one of the app's blocks. */
export const recordPage = (views: ViewRow[], objects: ObjectRow[], nameSingular: string): ViewRow | undefined => {
  const object = objects.find((row) => row.nameSingular === nameSingular);

  return views.find(
    (view) =>
      view.objectMetadataId === object?.id &&
      view.type === 'FIELDS_WIDGET' &&
      !APP_FIELDS_VIEWS.has(view.universalIdentifier ?? ''),
  );
};

export const layoutMoves = (views: ViewRow[], objects: ObjectRow[]): LayoutMove[] => {
  const moves: LayoutMove[] = [];

  // 1. Person record page: the funnel and the customer fields first in the group of emails and phones ("General").
  const person = recordPage(views, objects, 'person');
  const personFields = fieldIds(objects, 'person');

  if (person) {
    const byField = new Map(person.viewFields.map((viewField) => [viewField.fieldMetadataId, viewField]));
    const general =
      byField.get(personFields.get('emails') ?? '')?.viewFieldGroupId ??
      byField.get(personFields.get('phones') ?? '')?.viewFieldGroupId;
    const ours = new Set(PERSON_FIRST.map((name) => personFields.get(name)));
    const first = Math.min(
      0,
      ...person.viewFields
        .filter((viewField) => viewField.viewFieldGroupId === general && !ours.has(viewField.fieldMetadataId))
        .map((viewField) => viewField.position ?? 0),
    );

    PERSON_FIRST.forEach((name, index) => {
      const viewField = byField.get(personFields.get(name) ?? '');
      const position = first - PERSON_FIRST.length + index;

      if (!viewField || !general) return;
      if (viewField.viewFieldGroupId === general && viewField.position === position) return;

      moves.push({ viewFieldId: viewField.id, update: { position, viewFieldGroupId: general } });
    });
  }

  // 2. Package lists: the unit right after the duration.
  const packageFields = fieldIds(objects, 'pricePackage');
  const durationId = packageFields.get('duration');
  const unitId = packageFields.get('durationUnit');
  const packageObject = objects.find((row) => row.nameSingular === 'pricePackage');

  for (const view of views) {
    if (!packageObject || view.objectMetadataId !== packageObject.id || view.type !== 'TABLE') continue;

    const duration = view.viewFields.find((viewField) => viewField.fieldMetadataId === durationId);
    const unit = view.viewFields.find((viewField) => viewField.fieldMetadataId === unitId);

    if (!duration || !unit || duration.position === null || unit.position === null) continue;
    if (unit.position > duration.position && unit.position < duration.position + 1) continue;

    moves.push({ viewFieldId: unit.id, update: { position: duration.position + 0.5 } });
  }

  return moves;
};

/**
 * The groups to hide on the person record page: the ones whose visible fields
 * are all company fields ("Work" with the job title, "Social" with LinkedIn
 * and X). A group where someone put anything else stays.
 */
export const hiddenGroups = (views: ViewRow[], objects: ObjectRow[]): string[] => {
  const person = recordPage(views, objects, 'person');

  if (!person) return [];

  const personFields = fieldIds(objects, 'person');
  const company = new Set(PERSON_COMPANY_FIELDS.map((name) => personFields.get(name)).filter((id) => id !== undefined));

  return (person.viewFieldGroups ?? [])
    .filter((group) => group.isVisible !== false)
    .filter((group) => {
      const shown = person.viewFields.filter((viewField) => viewField.viewFieldGroupId === group.id && viewField.isVisible !== false);

      return shown.length > 0 && shown.every((viewField) => company.has(viewField.fieldMetadataId));
    })
    .map((group) => group.id);
};

/**
 * The fields to hide on the person record page: the ones that already have
 * their own widget in the Home column and so were showing twice, a hand apart.
 *
 * `chatConversations` belongs to chat-app, not to this one. It is here because
 * this installer is where "the app's fields sit on the pages Twenty already
 * owns" is decided for the whole suite — the same reason it hides the company
 * groups of a person. The name is matched, not the identifier, so a chat-app
 * that is not installed simply finds nothing.
 */
const PERSON_HIDDEN_FIELDS = [
  'chatConversations',
  // The customer's totals have their own block, on top of the Subscriptions
  // tab, drawn only for whoever may read them: as rows of the page they would
  // be empty labels for the Agent.
  'revenueTotal',
  'commissionTotal',
  'businessTotal',
  // The customer's payments have their table in the "Customer" tab (2026-09-26):
  // as a row they were a list of chips of every payment.
  'payments',
];

/**
 * The view fields to hide on the person record page. Only the ones still
 * visible: hiding twice is a write for nothing, and this runs on every press.
 */
export const hiddenFields = (views: ViewRow[], objects: ObjectRow[]): string[] => {
  const person = recordPage(views, objects, 'person');

  if (!person) return [];

  const personFields = fieldIds(objects, 'person');
  const hide = new Set(PERSON_HIDDEN_FIELDS.map((name) => personFields.get(name)).filter((id) => id !== undefined));

  return person.viewFields
    .filter((viewField) => viewField.isVisible !== false && hide.has(viewField.fieldMetadataId))
    .map((viewField) => viewField.id);
};

const VIEWS = `query {
  getViews { id name type universalIdentifier objectMetadataId viewFieldGroups { id name position isVisible } viewFields { id fieldMetadataId position isVisible viewFieldGroupId } }
}`;

const OBJECTS = `query {
  objects(paging: { first: 200 }) { edges { node { id nameSingular fields(paging: { first: 300 }) { edges { node { id name } } } } } }
}`;

/** Every object with its fields, id and name: what the pages are matched by. */
export const loadObjectRows = async (gql: Gql): Promise<ObjectRow[]> => {
  const data = await gql<{ objects: { edges: { node: { id: string; nameSingular: string; fields: { edges: { node: { id: string; name: string } }[] } } }[] } }>(
    OBJECTS,
    {},
    'metadata',
  );

  return data.objects.edges.map((edge) => ({
    id: edge.node.id,
    nameSingular: edge.node.nameSingular,
    fields: edge.node.fields.edges.map((field) => field.node),
  }));
};

export const arrangeLayouts = async (gql: Gql, loaded?: ObjectRow[]): Promise<{ moved: number; hidden: number }> => {
  const [viewsData, objects] = await Promise.all([gql<{ getViews: ViewRow[] }>(VIEWS, {}, 'metadata'), loaded ?? loadObjectRows(gql)]);
  const moves = layoutMoves(viewsData.getViews, objects);
  const hides = hiddenGroups(viewsData.getViews, objects);
  const rows = hiddenFields(viewsData.getViews, objects);

  for (const move of moves) {
    await gql(
      `mutation($input: UpdateViewFieldInput!) { updateViewField(input: $input) { id } }`,
      { input: { id: move.viewFieldId, update: move.update } },
      'metadata',
    );
  }

  for (const id of hides) {
    await gql(
      `mutation($input: UpdateViewFieldGroupInput!) { updateViewFieldGroup(input: $input) { id } }`,
      { input: { id, update: { isVisible: false } } },
      'metadata',
    );
  }

  for (const id of rows) {
    await gql(
      `mutation($input: UpdateViewFieldInput!) { updateViewField(input: $input) { id } }`,
      { input: { id, update: { isVisible: false } } },
      'metadata',
    );
  }

  return { moved: moves.length, hidden: hides.length + rows.length };
};
