import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { wakeSnoozedNotices } from 'src/logic-functions/handlers/chatwoot/notify';

import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// #12: un aviso pospuesto vuelve cuando vence, como en Chatwoot
// (`Notification::ReopenSnoozedNotificationsJob`): sin fecha, sin leer y arriba.

describe('wakeSnoozedNotices', () => {
  test('busca los vencidos y los devuelve sin leer, sin fecha y con la hora de ahora', async () => {
    const ahora = new Date('2026-09-16T12:00:00.000Z');
    const client = new FakeCoreApiClient({ chatNotifications: connection([{ id: 'n1' }, { id: 'n2' }]) });

    assert.equal(await wakeSnoozedNotices(client.asClient(), ahora), 2);

    const [consulta] = client.queries;

    assert.deepEqual(consulta.args.filter, { snoozedUntil: { lte: '2026-09-16T12:00:00.000Z' } });
    assert.deepEqual(
      client.mutationsNamed('updateChatNotification').map((entry) => entry.args),
      ['n1', 'n2'].map((id) => ({
        id,
        data: { snoozedUntil: null, isRead: false, occurredAt: '2026-09-16T12:00:00.000Z' },
      })),
    );
  });

  test('sin vencidos, no escribe nada', async () => {
    const client = new FakeCoreApiClient();

    assert.equal(await wakeSnoozedNotices(client.asClient(), new Date()), 0);
    assert.equal(client.mutations.length, 0);
  });
});
