import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  LOST_WEBHOOKS_MIN_MESSAGES,
  type LostWebhooksState,
  type SilentInboxesState,
  type StateStore,
  alertLostWebhooks,
  alertSilentInboxes,
  decideLostWebhooks,
  findSilentInboxes,
} from 'src/logic-functions/handlers/chatwoot/alerts';

import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// #28: el barrido sabía cuándo se perdía algo y no se lo decía a nadie. Dos avisos
// sin conversación ni destinatario, con los umbrales que eligió el usuario: 5
// mensajes en una pasada o reponer dos pasadas seguidas, y 48 horas de silencio.

const memoria = <T>(inicial: T | null = null) => {
  const escritos: T[] = [];
  let valor = inicial;
  const store: StateStore<T> = {
    read: async () => valor,
    write: async (nuevo) => {
      valor = nuevo;
      escritos.push(nuevo);
    },
  };

  return { store, escritos };
};

const pasada = (messagesBackfilled: number, conversationsCreated = 0, checked = 10) => ({
  checked,
  conversationsCreated,
  messagesBackfilled,
});

const creados = (client: FakeCoreApiClient) =>
  client.mutationsNamed('createChatNotification').map((entry) => entry.args.data as Record<string, unknown>);

describe('decideLostWebhooks', () => {
  test('una pasada limpia no avisa y cierra la avería', () => {
    assert.deepEqual(decideLostWebhooks({ repairedLastSweep: 3, alerted: true }, pasada(0)), {
      outcome: 'sin avería',
      next: { repairedLastSweep: 0, alerted: false },
    });
  });

  test(`${LOST_WEBHOOKS_MIN_MESSAGES} mensajes en una sola pasada avisan; uno menos, no`, () => {
    assert.equal(decideLostWebhooks(null, pasada(LOST_WEBHOOKS_MIN_MESSAGES)).outcome, 'avisado');
    assert.equal(decideLostWebhooks(null, pasada(LOST_WEBHOOKS_MIN_MESSAGES - 1)).outcome, 'vigilando');
  });

  test('un mensaje suelto no avisa, pero reponer dos pasadas seguidas sí', () => {
    const primera = decideLostWebhooks(null, pasada(1));

    assert.equal(primera.outcome, 'vigilando');
    assert.equal(decideLostWebhooks(primera.next, pasada(0, 1)).outcome, 'avisado');
  });

  test('una avería ya avisada no vuelve a avisar mientras siga', () => {
    const avisada = decideLostWebhooks(null, pasada(8));

    assert.equal(decideLostWebhooks(avisada.next, pasada(12)).outcome, 'avería ya avisada');
  });

  test('después de una pasada limpia, la siguiente avería vuelve a avisar', () => {
    const avisada = decideLostWebhooks(null, pasada(8));
    const limpia = decideLostWebhooks(avisada.next, pasada(0));

    assert.equal(decideLostWebhooks(limpia.next, pasada(6)).outcome, 'avisado');
  });
});

describe('alertLostWebhooks', () => {
  test('avisa sin conversación ni destinatario, y guarda el estado', async () => {
    const client = new FakeCoreApiClient();
    const { store, escritos } = memoria<LostWebhooksState>();

    const outcome = await alertLostWebhooks(pasada(6, 1), client.asClient(), store, new Date('2026-09-12T10:00:00.000Z'));

    assert.equal(outcome, 'avisado');

    const [aviso] = creados(client);

    assert.equal(aviso.kind, 'WEBHOOKS_LOST');
    assert.equal(aviso.chatConversationId, undefined);
    assert.equal(aviso.workspaceMemberId, undefined);
    assert.equal(aviso.occurredAt, '2026-09-12T10:00:00.000Z');
    assert.match(String(aviso.body), /6 mensajes y 1 conversación/);
    assert.deepEqual(escritos, [{ repairedLastSweep: 7, alerted: true }]);
  });

  test('una pasada que no listó nada ni abre ni cierra una avería', async () => {
    const client = new FakeCoreApiClient();
    const { store, escritos } = memoria<LostWebhooksState>({ repairedLastSweep: 2, alerted: true });

    assert.equal(await alertLostWebhooks(pasada(0, 0, 0), client.asClient(), store), 'sin datos');
    assert.deepEqual(escritos, []);
    assert.equal(client.mutations.length, 0);
  });

  test('con un aviso igual todavía sin leer, no crea otro', async () => {
    const client = new FakeCoreApiClient({ chatNotifications: connection([{ id: 'n1' }]) });

    await alertLostWebhooks(pasada(9), client.asClient(), memoria<LostWebhooksState>().store);

    assert.deepEqual(creados(client), []);
  });
});

const AHORA = new Date('2026-09-12T12:00:00.000Z');
const haceHoras = (horas: number) => new Date(AHORA.getTime() - horas * 60 * 60 * 1000).toISOString();

describe('findSilentInboxes', () => {
  test('avisa de la bandeja que lleva 48 horas o más sin recibir, no de la que lleva menos', () => {
    const { toNotify } = findSilentInboxes(
      [
        { id: 'i1', name: 'WhatsApp', lastIncomingAt: haceHoras(49) },
        { id: 'i2', name: 'Telegram', lastIncomingAt: haceHoras(47) },
      ],
      null,
      AHORA,
    );

    assert.deepEqual(
      toNotify.map((inbox) => inbox.id),
      ['i1'],
    );
  });

  test('una bandeja que nunca recibió no avisa', () => {
    assert.deepEqual(findSilentInboxes([{ id: 'i1', name: 'SMS', lastIncomingAt: null }], null, AHORA).toNotify, []);
  });

  test('un silencio ya avisado no vuelve a avisar', () => {
    const bandeja = { id: 'i1', name: 'WhatsApp', lastIncomingAt: haceHoras(60) };
    const { next } = findSilentInboxes([bandeja], null, AHORA);

    assert.deepEqual(findSilentInboxes([bandeja], next, AHORA).toNotify, []);
  });

  test('si la bandeja vuelve a recibir y después se calla otra vez, avisa de nuevo', () => {
    const avisada = findSilentInboxes([{ id: 'i1', name: 'WhatsApp', lastIncomingAt: haceHoras(100) }], null, AHORA);
    const recibe = findSilentInboxes([{ id: 'i1', name: 'WhatsApp', lastIncomingAt: haceHoras(1) }], avisada.next, AHORA);

    assert.deepEqual(recibe.next, {});

    const otraVez = findSilentInboxes([{ id: 'i1', name: 'WhatsApp', lastIncomingAt: haceHoras(50) }], recibe.next, AHORA);

    assert.equal(otraVez.toNotify.length, 1);
  });
});

describe('alertSilentInboxes', () => {
  test('busca el último entrante por las conversaciones de cada bandeja activa, y avisa una vez', async () => {
    const client = new FakeCoreApiClient({
      chatInboxes: connection([
        { id: 'i1', name: 'WhatsApp Twilio' },
        { id: 'i2', name: 'Telegram' },
      ]),
      chatConversations: (selection: Record<string, unknown>) => {
        const { filter } = selection.__args as { filter: { chatInboxId: { eq: string } } };

        return connection(filter.chatInboxId.eq === 'i1' ? [{ id: 'c1' }, { id: 'c2' }] : [{ id: 'c3' }]);
      },
      chatMessages: (selection: Record<string, unknown>) => {
        const { filter } = selection.__args as { filter: { and: [{ chatConversationId: { in: string[] } }] } };
        const deWhatsApp = filter.and[0].chatConversationId.in.includes('c1');

        return connection([{ sentAt: deWhatsApp ? haceHoras(72) : haceHoras(2) }]);
      },
    });
    const { store, escritos } = memoria<SilentInboxesState>();

    assert.equal(await alertSilentInboxes(client.asClient(), store, AHORA), 1);

    const [aviso] = creados(client);

    assert.equal(aviso.kind, 'INBOX_SILENT');
    assert.equal(aviso.title, 'La bandeja «WhatsApp Twilio» no recibe mensajes');
    assert.deepEqual(escritos, [{ i1: haceHoras(72) }]);

    const filtroDe = (name: string) => client.queries.find((query) => query.name === name)?.args.filter;

    assert.deepEqual(filtroDe('chatInboxes'), { isActive: { eq: true } });
    assert.deepEqual((filtroDe('chatMessages') as { and: unknown[] }).and[1], { messageType: { eq: 'INCOMING' } });
  });
});
