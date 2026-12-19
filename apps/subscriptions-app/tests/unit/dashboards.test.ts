import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { type Gql, dashboardStatus, installDashboards } from 'src/logic-functions/handlers/automations/dashboards';

// A server in four lines: two DASHBOARD layouts, a table of dashboard records.
const fakeServer = (layouts: Record<string, string>, existing: { id: string; title: string; pageLayoutId: string }[] = []) => {
  const records: { id: string; title: string; pageLayoutId: string }[] = [...existing];
  const trashed: string[] = [];
  const calls: string[] = [];
  const gql: Gql = async (query, variables = {}) => {
    calls.push(query.split('(')[0].trim());
    if (query.includes('getPageLayouts')) {
      return { getPageLayouts: Object.entries(layouts).map(([universalIdentifier, id]) => ({ id, universalIdentifier })) };
    }
    if (query.includes('deleteDashboard')) {
      const index = records.findIndex((row) => row.id === variables.id);

      trashed.push(...records.splice(index, 1).map((row) => row.id));

      return { deleteDashboard: { id: variables.id } };
    }
    if (query.includes('dashboards(')) {
      const titles = variables.titles as string[] | undefined;
      const found = titles
        ? records.filter((row) => titles.includes(row.title))
        : records.filter((row) => row.pageLayoutId === variables.id);

      return { dashboards: { edges: found.map((node) => ({ node })) } };
    }
    if (query.includes('createDashboard')) {
      const data = variables.data as { title: string; pageLayoutId: string };
      const row = { id: `dash-${records.length + 1}`, ...data };

      records.push(row);

      return { createDashboard: { id: row.id } };
    }
    throw new Error(`unexpected query: ${query}`);
  };

  return { gql, records, trashed, calls };
};

const specs = [
  { key: 'a', title: 'A', purpose: 'first', pageLayoutUniversalIdentifier: 'layout-a' },
  { key: 'b', title: 'B', purpose: 'second', pageLayoutUniversalIdentifier: 'layout-b' },
];

// The one another app ships ("Atención", from Chat).
const optional = { key: 'c', title: 'C', purpose: 'third', pageLayoutUniversalIdentifier: 'layout-c', optional: true };

describe('dashboards', () => {
  test('status reports missing records, and a layout the workspace does not have yet', async () => {
    const { gql } = fakeServer({ 'layout-a': 'pl-a' });
    const status = await dashboardStatus(gql, specs);

    assert.deepEqual(
      status.map((row) => [row.key, row.status, row.dashboardId]),
      [
        ['a', 'missing', null],
        ['b', 'missing', null],
      ],
    );
    assert.match(status[1].error ?? '', /apply the app/);
  });

  test('install creates one record per layout, and a second install creates nothing', async () => {
    const { gql, records } = fakeServer({ 'layout-a': 'pl-a', 'layout-b': 'pl-b' });

    const first = await installDashboards(gql, specs);

    assert.deepEqual(first.map((row) => row.status), ['created', 'created']);
    assert.deepEqual(records.map((row) => [row.title, row.pageLayoutId]), [['A', 'pl-a'], ['B', 'pl-b']]);

    const second = await installDashboards(gql, specs);

    assert.deepEqual(second.map((row) => [row.status, row.dashboardId]), [['present', 'dash-1'], ['present', 'dash-2']]);
    assert.equal(records.length, 2, 'idempotent by page layout');

    const status = await dashboardStatus(gql, specs);

    assert.deepEqual(status.map((row) => row.status), ['present', 'present']);
  });

  test('a layout that is not synced fails that dashboard only', async () => {
    const { gql, records } = fakeServer({ 'layout-a': 'pl-a' });
    const result = await installDashboards(gql, specs);

    assert.deepEqual(result.map((row) => row.status), ['created', 'failed']);
    assert.equal(records.length, 1);
  });

  test('an optional dashboard whose app is not installed is skipped, not missing nor failed', async () => {
    const { gql, records } = fakeServer({ 'layout-a': 'pl-a', 'layout-b': 'pl-b' });

    const status = await dashboardStatus(gql, [...specs, optional]);

    assert.deepEqual(status.map((row) => row.status), ['missing', 'missing', 'skipped']);
    assert.match(status[2].error ?? '', /Chat app/);

    const result = await installDashboards(gql, [...specs, optional]);

    assert.deepEqual(result.map((row) => row.status), ['created', 'created', 'skipped']);
    assert.equal(records.length, 2);
  });

  test('after an uninstall, the records left pointing at a destroyed layout go to the trash and are not duplicated (#67)', async () => {
    // Uninstall destroyed the layouts pl-a and pl-b; the records stayed. The
    // reinstall brings new layouts with new ids.
    const { gql, records, trashed } = fakeServer({ 'layout-a': 'pl-a2', 'layout-b': 'pl-b2' }, [
      { id: 'old-a', title: 'A', pageLayoutId: 'pl-a' },
      { id: 'old-b', title: 'B', pageLayoutId: 'pl-b' },
    ]);

    const result = await installDashboards(gql, specs);

    assert.deepEqual(trashed, ['old-a', 'old-b']);
    assert.deepEqual(result.map((row) => [row.status, row.orphansRemoved]), [['created', 1], ['created', 1]]);
    assert.deepEqual(records.map((row) => [row.title, row.pageLayoutId]), [['A', 'pl-a2'], ['B', 'pl-b2']], 'one per title');
  });

  test('only broken records go: our title on a layout that exists stays, and so does a broken record of someone else', async () => {
    const { gql, trashed } = fakeServer({ 'layout-a': 'pl-a', 'layout-b': 'pl-b', 'owners-layout': 'pl-owner' }, [
      // The owner pointed a copy with our title at their own layout: not broken.
      { id: 'copy', title: 'A', pageLayoutId: 'pl-owner' },
      // Broken, but not ours: the owner's dashboard, their business.
      { id: 'theirs', title: 'Owner board', pageLayoutId: 'pl-gone' },
    ]);

    await installDashboards(gql, specs);

    assert.deepEqual(trashed, []);
  });

  test('a clean install removes nothing and says nothing about orphans', async () => {
    const { gql, trashed } = fakeServer({ 'layout-a': 'pl-a', 'layout-b': 'pl-b' });

    const result = await installDashboards(gql, specs);

    assert.deepEqual(trashed, []);
    assert.deepEqual(result.map((row) => 'orphansRemoved' in row), [false, false]);
  });

  test('an optional dashboard whose app is installed is created like the others', async () => {
    const { gql, records } = fakeServer({ 'layout-a': 'pl-a', 'layout-b': 'pl-b', 'layout-c': 'pl-c' });

    const result = await installDashboards(gql, [...specs, optional]);

    assert.deepEqual(result.map((row) => row.status), ['created', 'created', 'created']);
    assert.deepEqual(records.map((row) => row.pageLayoutId), ['pl-a', 'pl-b', 'pl-c']);
  });
});
