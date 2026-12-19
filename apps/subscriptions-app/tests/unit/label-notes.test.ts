import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import customerStatus from 'src/fields/person-customer-status.field';
import { LABEL_STAGE_TEXT, labelNote, labelNoteChanges, noteLabels } from 'src/logic-functions/handlers/automations/label-notes';

// Lo que cada etiqueta del chat hace aquí, escrito en la etiqueta para quien
// etiqueta: «Arrange pages» lo escribe, lo corrige y borra lo suyo que ya no
// vale, sin tocar lo que no es suyo.

const platforms = [
  { id: 'plat-enlinea', code: 'ENLINEA', name: 'ENLINEA' },
  { id: 'plat-mv', code: 'STREAMBOX', name: 'MV PLAY' },
];

describe('labelNote', () => {
  test('a funnel label says the stage, as the stage field shows it', () => {
    const options = (customerStatus.config as unknown as { options: { value: string; label: string }[] }).options;
    const label = (value: string) => options.find((option) => option.value === value)?.label;

    assert.deepEqual(LABEL_STAGE_TEXT, { quote: label('QUOTED'), trial: label('TRIAL'), lost: label('LOST') });
    assert.equal(labelNote('Cotizado', platforms), 'Etapa · Stage → Cotizado · Quoted (leads)');
    assert.equal(labelNote('trial', platforms), 'Etapa · Stage → En prueba · On trial (leads)');
  });

  test('a label naming a platform says the platform; any other says nothing', () => {
    assert.equal(labelNote('mv-play', platforms), 'Plataforma · Platform → STREAMBOX');
    assert.equal(labelNote('vip', platforms), null);
    assert.equal(labelNote(null, platforms), null);
  });
});

describe('labelNoteChanges', () => {
  test('writes what is new or different, clears its own stale notes, leaves the rest alone', () => {
    const changes = labelNoteChanges(
      [
        { id: 'l-1', title: 'cotizado', automation: null },
        { id: 'l-2', title: 'enlinea', automation: 'Plataforma · Platform → ENLINEA' },
        { id: 'l-3', title: 'streambox', automation: 'Plataforma · Platform → OLD' },
        { id: 'l-4', title: 'antigua', automation: 'Plataforma · Platform → ANTIGUA' },
        { id: 'l-5', title: 'vip', automation: 'Written by another app' },
      ],
      platforms,
    );

    assert.deepEqual(changes, [
      { id: 'l-1', automation: 'Etapa · Stage → Cotizado · Quoted (leads)' },
      { id: 'l-3', automation: 'Plataforma · Platform → STREAMBOX' },
      { id: 'l-4', automation: null },
    ]);
  });
});

describe('noteLabels', () => {
  test('writes each change on the Chat label', async () => {
    const writes: unknown[] = [];
    const gql = async <T,>(query: string, variables?: Record<string, unknown>): Promise<T> => {
      if (query.includes('chatLabels')) return { chatLabels: { edges: [{ node: { id: 'l-1', title: 'prueba', automation: null } }] } } as T;

      writes.push(variables);

      return {} as T;
    };

    assert.equal(await noteLabels(gql, platforms), 1);
    assert.deepEqual(writes, [{ id: 'l-1', data: { automation: 'Etapa · Stage → En prueba · On trial (leads)' } }]);
  });

  test('without the Chat app, or with one older than the field, notes nothing and does not fail', async () => {
    const gql = async <T,>(): Promise<T> => {
      throw new Error('Cannot query field "automation" on type "ChatLabel"');
    };

    assert.equal(await noteLabels(gql, platforms), 0);
  });
});
