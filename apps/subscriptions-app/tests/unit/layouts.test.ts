import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { VIEW_PERSON_TOTALS_FIELDS } from 'src/constants/universal-identifiers';
import { type ObjectRow, type ViewRow, hiddenFields, hiddenGroups, layoutMoves, recordPage as pageOf } from 'src/logic-functions/handlers/automations/layouts';

const DEAL_ORDER = ['owner', 'funnelKind', 'funnelStage', 'source', 'pricePackage', 'service', 'platform', 'subscription', 'trialEndsAt', 'lostReason'];

const PERSON_FIRST = ['customerStatus', 'platform', 'stageChangedAt', 'quotedPackage', 'quotedAmount', 'lostReason', 'priceTier', 'customerSince'];

const objects: ObjectRow[] = [
  {
    id: 'obj-opp',
    nameSingular: 'opportunity',
    fields: ['amount', 'closeDate', 'owner', 'funnelKind', 'funnelStage', 'source', 'pricePackage', 'service', 'platform', 'subscription', 'trialEndsAt', 'lostReason', 'createdAt'].map((name) => ({ id: `f-${name}`, name })),
  },
  { id: 'obj-pkg', nameSingular: 'pricePackage', fields: ['name', 'duration', 'durationUnit', 'bonus'].map((name) => ({ id: `p-${name}`, name })) },
  {
    id: 'obj-person',
    nameSingular: 'person',
    fields: ['emails', 'phones', 'avatarUrl', 'jobTitle', 'linkedinLink', 'xLink', 'nickname', 'createdAt', ...PERSON_FIRST, 'chatConversations', 'revenueTotal', 'commissionTotal', 'businessTotal', 'payments'].map((name) => ({ id: `pe-${name}`, name })),
  },
];

const viewField = (name: string, position: number, group: string | null = null, prefix = 'f', isVisible = true) => ({ id: `vf-${name}`, fieldMetadataId: `${prefix}-${name}`, position, viewFieldGroupId: group, isVisible });

const recordPage = (deal: (name: string) => ReturnType<typeof viewField>): ViewRow => ({
  id: 'view-page',
  name: 'Opportunity Record Page Fields',
  type: 'FIELDS_WIDGET',
  universalIdentifier: 'fce925c5-5d4e-51df-a589-69f6bb7ecc90',
  objectMetadataId: 'obj-opp',
  viewFieldGroups: [
    { id: 'g-deal', name: 'Deal', position: 0 },
    { id: 'g-relations', name: 'Relations', position: 1 },
    { id: 'g-system', name: 'System', position: 2 },
  ],
  viewFields: [
    viewField('amount', 0, 'g-deal'),
    viewField('closeDate', 2, 'g-deal'),
    viewField('createdAt', 0, 'g-system'),
    ...DEAL_ORDER.map(deal),
  ],
});

const packageList = (unitPosition: number): ViewRow => ({
  id: 'view-packages',
  name: 'All Packages',
  type: 'TABLE',
  universalIdentifier: 'x',
  objectMetadataId: 'obj-pkg',
  viewFieldGroups: null,
  viewFields: [viewField('name', 0, null, 'p'), viewField('duration', 2, null, 'p'), viewField('bonus', 3, null, 'p'), viewField('durationUnit', unitPosition, null, 'p')],
});

// The person page as Twenty ships it, with the app's fields dropped in "System".
const personPage = (
  customer: (name: string) => ReturnType<typeof viewField>,
  visible: { work: boolean; social: boolean } = { work: true, social: true },
  extra: ReturnType<typeof viewField>[] = [],
): ViewRow => ({
  id: 'view-person',
  name: 'Person Record Page Fields',
  type: 'FIELDS_WIDGET',
  universalIdentifier: '7f34ab76-9b33-595a-bd22-d8d434147c8e',
  objectMetadataId: 'obj-person',
  viewFieldGroups: [
    { id: 'g-general', name: 'General', position: 0, isVisible: true },
    { id: 'g-work', name: 'Work', position: 1, isVisible: visible.work },
    { id: 'g-social', name: 'Social', position: 2, isVisible: visible.social },
    { id: 'g-person-system', name: 'System', position: 3, isVisible: true },
  ],
  viewFields: [
    viewField('emails', 0, 'g-general', 'pe'),
    viewField('phones', 1, 'g-general', 'pe'),
    viewField('avatarUrl', 12, 'g-general', 'pe', false),
    viewField('jobTitle', 1, 'g-work', 'pe'),
    viewField('linkedinLink', 0, 'g-social', 'pe'),
    viewField('xLink', 1, 'g-social', 'pe', false),
    viewField('createdAt', 0, 'g-person-system', 'pe'),
    ...PERSON_FIRST.map(customer),
    ...extra,
  ],
});

describe('layoutMoves', () => {
  test('puts the unit right after the duration on the package lists', () => {
    const moves = layoutMoves([packageList(13)], objects);

    assert.deepEqual(
      moves.map((move) => [move.viewFieldId, move.update.position, move.update.viewFieldGroupId]),
      [['vf-durationUnit', 2.5, undefined]],
    );
  });

  // The funnel lives on the customer now, and Opportunity is deactivated after
  // the migration: its record page is not arranged any more.
  test('leaves the opportunity record page as it is', () => {
    const page = recordPage((name) => viewField(name, 5, 'g-system'));

    assert.deepEqual(layoutMoves([page, packageList(2.5)], objects), []);
  });

  test('a workspace without the page or the fields is left alone', () => {
    assert.deepEqual(layoutMoves([packageList(13)], [objects[0]]), []);
    assert.deepEqual(layoutMoves([], objects), []);
  });

  test('puts the funnel and the customer fields first in the group of emails and phones, before its first field', () => {
    const moves = layoutMoves([personPage((name) => viewField(name, 6, 'g-person-system', 'pe'))], objects);

    assert.deepEqual(
      moves.map((move) => [move.viewFieldId, move.update.position, move.update.viewFieldGroupId]),
      [
        ['vf-customerStatus', -8, 'g-general'],
        ['vf-platform', -7, 'g-general'],
        ['vf-stageChangedAt', -6, 'g-general'],
        ['vf-quotedPackage', -5, 'g-general'],
        ['vf-quotedAmount', -4, 'g-general'],
        ['vf-lostReason', -3, 'g-general'],
        ['vf-priceTier', -2, 'g-general'],
        ['vf-customerSince', -1, 'g-general'],
      ],
    );
  });

  test('a person page already arranged is left alone', () => {
    const arranged = personPage((name) => viewField(name, -PERSON_FIRST.length + PERSON_FIRST.indexOf(name), 'g-general', 'pe'), { work: false, social: false });

    assert.deepEqual(layoutMoves([arranged], objects), []);
    assert.deepEqual(hiddenGroups([arranged], objects), []);
  });
});

describe('hiddenGroups', () => {
  test('hides the groups that only show company fields, and never the one with the emails', () => {
    const page = personPage((name) => viewField(name, 6, 'g-person-system', 'pe'));

    assert.deepEqual(hiddenGroups([page], objects), ['g-work', 'g-social']);
  });

  test('a group where someone put another field stays', () => {
    const page = personPage((name) => viewField(name, 6, 'g-person-system', 'pe'), { work: true, social: true }, [viewField('nickname', 2, 'g-work', 'pe')]);

    assert.deepEqual(hiddenGroups([page], objects), ['g-social']);
  });

  test('a workspace without the person page is left alone', () => {
    assert.deepEqual(hiddenGroups([packageList(13)], objects), []);
  });
});

// The conversations of a person have their own widget in the Home since #143,
// so the row inside "Fields" was showing the same chip a hand above it.
describe('hiddenFields', () => {
  test('hides the conversations row of a person', () => {
    const page = personPage((name) => viewField(name, 6, 'g-person-system', 'pe'), { work: true, social: true }, [
      viewField('chatConversations', 8, 'g-person-system', 'pe'),
    ]);

    assert.deepEqual(hiddenFields([page], objects), ['vf-chatConversations']);
  });

  test('one already hidden is not hidden again: this runs on every press', () => {
    const page = personPage((name) => viewField(name, 6, 'g-person-system', 'pe'), { work: true, social: true }, [
      viewField('chatConversations', 8, 'g-person-system', 'pe', false),
    ]);

    assert.deepEqual(hiddenFields([page], objects), []);
  });

  test('a workspace without chat-app has nothing to hide', () => {
    const page = personPage((name) => viewField(name, 6, 'g-person-system', 'pe'));

    assert.deepEqual(hiddenFields([page], objects), []);
  });

  // Los pagos del cliente tienen su tabla en la pestaña «Customer» desde el
  // 2026-09-26: como fila eran una lista de chips con todos sus pagos.
  test('hides the payments row of a person: their table is in the Customer tab', () => {
    const page = personPage((name) => viewField(name, 6, 'g-person-system', 'pe'), { work: true, social: true }, [
      viewField('payments', 12, 'g-person-system', 'pe'),
    ]);

    assert.deepEqual(hiddenFields([page], objects), ['vf-payments']);
  });
});

// Los totales del cliente tienen su bloque arriba de la pestaña Subscriptions, que
// solo se pinta para quien puede leerlos: como filas de la ficha serían etiquetas
// vacías para el Agent.
describe('the customer totals', () => {
  const totalsBlock: ViewRow = {
    id: 'view-totals',
    name: 'Customer totals',
    type: 'FIELDS_WIDGET',
    universalIdentifier: VIEW_PERSON_TOTALS_FIELDS,
    objectMetadataId: 'obj-person',
    viewFieldGroups: [{ id: 'g-totals', name: 'Totals', position: 0, isVisible: true }],
    viewFields: [viewField('revenueTotal', 0, 'g-totals', 'pe')],
  };

  test('their block is not taken for the person record page, whatever the order', () => {
    const page = personPage((name) => viewField(name, 6, 'g-person-system', 'pe'));

    assert.equal(pageOf([totalsBlock, page], objects, 'person')?.id, 'view-person');
    assert.equal(pageOf([page, totalsBlock], objects, 'person')?.id, 'view-person');
  });

  test('their rows are hidden on the record page, where Twenty drops them', () => {
    const page = personPage((name) => viewField(name, 6, 'g-person-system', 'pe'), { work: true, social: true }, [
      viewField('revenueTotal', 9, 'g-person-system', 'pe'),
      viewField('commissionTotal', 10, 'g-person-system', 'pe'),
      viewField('businessTotal', 11, 'g-person-system', 'pe'),
    ]);

    assert.deepEqual(hiddenFields([totalsBlock, page], objects), ['vf-revenueTotal', 'vf-commissionTotal', 'vf-businessTotal']);
  });
});
