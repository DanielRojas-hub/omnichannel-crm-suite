import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { SUBSCRIPTION_ACCESS_OBJECT } from 'src/constants/universal-identifiers';
import { type AccessRow, accessData, moveAccess, planMove, upsertAccess } from 'src/logic-functions/handlers/access';
import { buildCatalog } from 'src/logic-functions/handlers/automations/catalog';
import accessObject from 'src/objects/subscription-access.object';
import subscriptionObject from 'src/objects/subscription.object';

import { FakeCoreApiClient, connection } from './fake-core-api-client';

// #292: the login, password and notes of a subscription live in their own
// record, because Twenty kept a copy of the subscription's fields in every
// workflow run. Values here are made up: no real credentials, no phones.

type Row = AccessRow;

const access = (overrides: Partial<Row> = {}): Row => ({
  id: 'acc-1',
  subscriptionId: 'sub-1',
  login: null,
  password: null,
  notes: null,
  deletedAt: null,
  ...overrides,
});

const old = (id: string, accessUser: string | null, accessPassword: string | null, accessNotes: string | null = null) => ({
  id,
  accessUser,
  accessPassword,
  accessNotes,
});

/**
 * A fake whose accesses follow the mutations recorded so far: what the code
 * reads back after writing is what it wrote, like the real API.
 */
const withAccesses = (initial: Row[], extra: Record<string, unknown> = {}) => {
  // eslint-disable-next-line prefer-const
  let client: FakeCoreApiClient;
  const current = (): Row[] => {
    const rows = initial.map((row) => ({ ...row }));

    for (const mutation of client.mutations) {
      const data = (mutation.args.data ?? {}) as Partial<Row>;

      if (mutation.name === 'createSubscriptionAccess') {
        rows.push(access({ id: `acc-new-${rows.length}`, ...data }));
      }
      if (mutation.name === 'updateSubscriptionAccess') {
        const row = rows.find((candidate) => candidate.id === mutation.args.id);

        if (row) Object.assign(row, data);
      }
      if (mutation.name === 'restoreSubscriptionAccess') {
        const row = rows.find((candidate) => candidate.id === mutation.args.id);

        if (row) row.deletedAt = null;
      }
    }

    return rows;
  };

  client = new FakeCoreApiClient({
    subscriptionAccesses: (selection: Record<string, unknown>) => {
      const filter = ((selection.__args as { filter?: { and?: { subscriptionId?: { eq?: string } }[] } })?.filter ?? {}) as {
        and?: { subscriptionId?: { eq?: string } }[];
      };
      const wanted = filter.and?.find((part) => part.subscriptionId)?.subscriptionId?.eq;

      return connection(current().filter((row) => wanted === undefined || row.subscriptionId === wanted));
    },
    ...extra,
  });

  return { client, current };
};

describe('accessData — blank is nothing', () => {
  test('trims the login and the notes, keeps the password as typed', () => {
    assert.deepEqual(accessData({ login: ' ana ', password: ' clave con espacio ', notes: ' perfil 2 ' }), {
      login: 'ana',
      password: ' clave con espacio ',
      notes: 'perfil 2',
    });
  });

  test('blank or missing values are left out', () => {
    assert.deepEqual(accessData({ login: '  ', password: null, notes: undefined }), {});
  });
});

describe('planMove — what happens to each subscription', () => {
  test('no access yet: created with the old values', () => {
    assert.deepEqual(planMove([old('sub-1', 'ana', 'clave-ficticia')], []), [
      { kind: 'create', subscriptionId: 'sub-1', data: { login: 'ana', password: 'clave-ficticia' } },
    ]);
  });

  test('an access fills only its empty fields; where both have a value the access wins, counted', () => {
    const [step] = planMove([old('sub-1', 'ana', 'vieja', 'perfil 1')], [access({ login: 'ana', password: 'nueva' })]);

    assert.deepEqual(step, { kind: 'fill', subscriptionId: 'sub-1', accessId: 'acc-1', data: { notes: 'perfil 1' }, conflicts: 1 });
  });

  test('an access in the trash is left alone', () => {
    assert.deepEqual(planMove([old('sub-1', 'ana', null)], [access({ deletedAt: '2026-09-26T00:00:00Z' })]), [
      { kind: 'in-trash', subscriptionId: 'sub-1' },
    ]);
  });

  test('a subscription with nothing old is not touched', () => {
    assert.deepEqual(planMove([old('sub-1', '', null, '  ')], []), []);
  });
});

describe('upsertAccess — what the onboarding form typed', () => {
  test('creates the access linked to the subscription', async () => {
    const { client } = withAccesses([]);
    const id = await upsertAccess(client.asClient(), { subscriptionId: 'sub-9', login: 'ana', password: 'clave-ficticia' });

    assert.ok(id);
    assert.deepEqual(client.mutationsNamed('createSubscriptionAccess')[0].args.data, {
      login: 'ana',
      password: 'clave-ficticia',
      subscriptionId: 'sub-9',
    });
  });

  test('a reused subscription updates the access it had', async () => {
    const { client } = withAccesses([access({ subscriptionId: 'sub-9', login: 'vieja' })]);

    await upsertAccess(client.asClient(), { subscriptionId: 'sub-9', login: 'ana' });

    assert.equal(client.mutationsNamed('createSubscriptionAccess').length, 0);
    assert.deepEqual(client.mutationsNamed('updateSubscriptionAccess')[0].args, { id: 'acc-1', data: { login: 'ana' } });
  });

  test('an access in the trash comes back first: the unique index would refuse a second', async () => {
    const { client } = withAccesses([access({ subscriptionId: 'sub-9', deletedAt: '2026-09-26T00:00:00Z' })]);

    await upsertAccess(client.asClient(), { subscriptionId: 'sub-9', password: 'clave-ficticia' });

    assert.deepEqual(client.mutations.map((mutation) => mutation.name), ['restoreSubscriptionAccess', 'updateSubscriptionAccess']);
  });

  test('nothing typed, nothing written', async () => {
    const { client } = withAccesses([]);

    assert.equal(await upsertAccess(client.asClient(), { subscriptionId: 'sub-9', login: ' ', password: null }), null);
    assert.equal(client.queries.length + client.mutations.length, 0);
  });
});

describe('moveAccess — the old values move, then the old fields empty', () => {
  const subscriptions = (rows: ReturnType<typeof old>[]) => ({ subscriptions: connection(rows) });

  test('creates the access, reads it back, then empties the subscription; the report has counts only', async () => {
    const { client, current } = withAccesses([], subscriptions([old('sub-1', 'ana', 'clave-ficticia', 'perfil 1')]));
    const report = await moveAccess(client.asClient());

    assert.deepEqual(report, { ok: true, created: 1, filled: 0, conflicts: 0, inTrash: 0, cleared: 1, failed: 0 });
    assert.deepEqual(current()[0], access({ id: 'acc-new-0', login: 'ana', password: 'clave-ficticia', notes: 'perfil 1' }));
    assert.deepEqual(client.mutationsNamed('updateSubscription')[0].args, {
      id: 'sub-1',
      data: { accessUser: '', accessPassword: '', accessNotes: '' },
    });
    assert.doesNotMatch(JSON.stringify(report), /clave-ficticia|ana/);
  });

  test('where the access already disagrees it is kept, and the old field is emptied anyway', async () => {
    const { client, current } = withAccesses([access({ password: 'nueva' })], subscriptions([old('sub-1', null, 'vieja')]));
    const report = await moveAccess(client.asClient());

    assert.equal(report.conflicts, 1);
    assert.equal(report.cleared, 1);
    assert.equal(current()[0].password, 'nueva');
  });

  test('with its access in the trash, the subscription keeps its old values', async () => {
    const { client } = withAccesses([access({ deletedAt: '2026-09-26T00:00:00Z' })], subscriptions([old('sub-1', 'ana', null)]));
    const report = await moveAccess(client.asClient());

    assert.equal(report.inTrash, 1);
    assert.equal(client.mutationsNamed('updateSubscription').length, 0);
  });

  test('an access that does not read back as written is not emptied: never lose a password between two records', async () => {
    const client = new FakeCoreApiClient({
      subscriptions: connection([old('sub-1', 'ana', 'clave-ficticia')]),
      // The API "accepts" the create but the access never shows up.
      subscriptionAccesses: connection([]),
    });
    const report = await moveAccess(client.asClient());

    assert.equal(report.failed, 1);
    assert.equal(client.mutationsNamed('updateSubscription').length, 0);
  });

  test('pressing it again finds nothing to do', async () => {
    const { client } = withAccesses([access({ login: 'ana' })], subscriptions([old('sub-1', '', '', '')]));

    assert.deepEqual(await moveAccess(client.asClient()), { ok: true, created: 0, filled: 0, conflicts: 0, inTrash: 0, cleared: 0, failed: 0 });
    assert.equal(client.mutations.length, 0);
  });
});

// The whole point: nothing that Twenty stores in a workflow run may carry the
// access. No workflow of the catalog triggers on it or writes it, and no logic
// function listens to its events.
describe('nothing listens to the access', () => {
  test('no catalog workflow names the object', () => {
    const chat = { inboxId: 'inbox-1', paymentTemplate: null, reminderTemplate: null };
    const catalog = JSON.stringify([...buildCatalog({ chat } as never), ...buildCatalog({ chat: null } as never)]);

    assert.doesNotMatch(catalog, /subscriptionAccess/);
    assert.equal(catalog.includes(SUBSCRIPTION_ACCESS_OBJECT), false);
  });

  test('no logic function triggers on its events', () => {
    const dir = new URL('../../src/logic-functions/', import.meta.url);
    const files = readdirSync(dir).filter((name) => name.endsWith('.logic-function.ts'));

    for (const name of files) {
      const source = readFileSync(new URL(name, dir), 'utf8');

      assert.doesNotMatch(source, /eventName:\s*['"`]subscriptionAccess\./, `${name} listens to the access`);
    }
  });
});

describe('what goes to the timeline', () => {
  const fieldsOf = (definition: unknown) =>
    ((definition as { config: { fields: { name: string; isAuditLogged?: boolean; writability?: string; isUIEditable?: boolean }[] } }).config.fields);

  test('none of the access fields', () => {
    for (const field of fieldsOf(accessObject).filter((candidate) => candidate.name !== 'subscription')) {
      assert.equal(field.isAuditLogged, false, `${field.name} would go to the timeline`);
    }
  });

  test('the old fields: out of the timeline, not editable, written only by the app', () => {
    for (const name of ['accessUser', 'accessPassword', 'accessNotes']) {
      const field = fieldsOf(subscriptionObject).find((candidate) => candidate.name === name);

      assert.ok(field, name);
      assert.equal(field.isAuditLogged, false, `${name}: emptying it would write the old value into the timeline`);
      assert.equal(field.isUIEditable, false, name);
      assert.equal(field.writability, 'APPLICATION', name);
    }
  });
});
