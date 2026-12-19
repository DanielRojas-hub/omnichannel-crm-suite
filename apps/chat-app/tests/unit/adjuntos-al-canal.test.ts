import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';

import { kv } from 'twenty-sdk/logic-function';

import { accountIdKey, agentTokenKey, memberTokenKey } from 'src/constants/universal-identifiers';
import {
  type ConversationAttachment,
  MAX_ATTACHMENT_BYTES,
  deliverConversationAttachments,
  planDelivery,
  reasonText,
  statusFor,
} from 'src/logic-functions/handlers/chatwoot/attachments';

import { FakeCoreApiClient } from './fake-core-api-client.ts';
import { oggOpus, readOpusHead, webmOpus } from './opus-fixtures.ts';

// LOS ADJUNTOS DE LA CONVERSACIÓN, AL CANAL (2026-09-26)
//
// Lo que el agente suelta en la pestaña «Adjuntos» es un `attachment` de Twenty,
// y esto lo manda a Chatwoot. Todo con un Twenty y un Chatwoot de mentira: estas
// funciones escriben en Chatwoot, y una prueba no le escribe a nadie.

const NOW = Date.parse('2026-09-26T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

const row = (partial: Partial<ConversationAttachment> = {}): ConversationAttachment => ({
  id: 'att-1',
  name: 'foto.jpg',
  createdAt: ago(10_000),
  updatedAt: ago(10_000),
  chatDeliveryStatus: null,
  uploaderId: 'member-1',
  file: { label: 'foto.jpg', url: 'http://files.test/att-1' },
  ...partial,
});

describe('planDelivery — qué se manda y en qué orden', () => {
  test('lo sin estado, de una persona y reciente, del más viejo al más nuevo', () => {
    const { pending } = planDelivery(
      [row({ id: 'nuevo', createdAt: ago(5_000) }), row({ id: 'viejo', createdAt: ago(60_000) })],
      NOW,
      { fromSweep: false },
    );

    assert.deepEqual(pending.map((entry) => entry.id), ['viejo', 'nuevo']);
  });

  test('nunca lo que ya tiene estado, lo que no soltó una persona ni lo de antes de la media hora', () => {
    const { pending } = planDelivery(
      [
        row({ id: 'enviado', chatDeliveryStatus: 'SENT' }),
        row({ id: 'enviandose', chatDeliveryStatus: 'SENDING' }),
        row({ id: 'fallido', chatDeliveryStatus: 'FAILED' }),
        row({ id: 'de-la-app', uploaderId: null }),
        row({ id: 'de-antes', createdAt: ago(31 * 60_000) }),
      ],
      NOW,
      { fromSweep: false },
    );

    assert.deepEqual(pending, []);
  });

  test('el barrido deja el último minuto al evento', () => {
    const { pending } = planDelivery(
      [row({ id: 'recien', createdAt: ago(30_000) }), row({ id: 'perdido', createdAt: ago(120_000) })],
      NOW,
      { fromSweep: true },
    );

    assert.deepEqual(pending.map((entry) => entry.id), ['perdido']);
  });

  test('un «Enviando» de más de cinco minutos se cortó: pasa a fallido, sin reenviarse', () => {
    const { stale, pending } = planDelivery(
      [row({ id: 'colgado', chatDeliveryStatus: 'SENDING', updatedAt: ago(6 * 60_000) }), row({ id: 'en-curso', chatDeliveryStatus: 'SENDING', updatedAt: ago(60_000) })],
      NOW,
      { fromSweep: false },
    );

    assert.deepEqual(stale.map((entry) => entry.id), ['colgado']);
    assert.deepEqual(pending, []);
  });
});

describe('reasonText y statusFor', () => {
  test('lo que una regla impide queda «No enviado»; lo que falla, «Falló»; la prueba en seco, aparte', () => {
    assert.equal(statusFor({ code: 'WINDOW_CLOSED' }), 'REFUSED');
    assert.equal(statusFor({ code: 'NOT_LIVE' }), 'REFUSED');
    assert.equal(statusFor({ code: 'TOO_BIG', megabytes: '20.0' }), 'REFUSED');
    assert.equal(statusFor({ code: 'CHATWOOT_REJECTED', detail: 'x' }), 'FAILED');
    assert.equal(statusFor({ code: 'DOWNLOAD_FAILED', status: '404' }), 'FAILED');
    assert.equal(statusFor({ code: 'DRY_RUN' }), 'SKIPPED');
  });

  test('en español para el campo, y en la lengua de quien lee para el aviso', () => {
    assert.equal(reasonText({ code: 'TOO_BIG', megabytes: '20.5' }, true), 'Pesa 20.5 MB y el máximo es 16 MB.');
    assert.equal(reasonText({ code: 'WINDOW_CLOSED' }, false), 'The reply window is closed: the customer has to write first.');
  });
});

// ── el envío, de punta a punta ──────────────────────────────────────────────

type Call = { method: string; url: string; body: unknown; headers: Record<string, string> };

type World = {
  attachments: (ConversationAttachment & { id: string })[];
  canReply?: boolean;
  chatwootStatus?: number;
  patchStatus?: number;
  fileBytes?: number;
  /** El contenido del fichero, cuando importa; si no, `fileBytes` ceros. */
  fileContent?: Uint8Array;
  isLive?: boolean;
};

const store = new Map<string, unknown>();

const install = (world: World): Call[] => {
  const calls: Call[] = [];

  mock.method(globalThis, 'fetch', async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const method = init.method ?? 'GET';
    const body = init.body instanceof FormData ? init.body : typeof init.body === 'string' ? JSON.parse(init.body) : undefined;

    calls.push({ method, url, body, headers: (init.headers ?? {}) as Record<string, string> });

    const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

    if (url === 'http://twenty.test/rest/chatConversations/conv-1') {
      return json({ data: { chatConversation: { id: 'conv-1', title: 'Ana', chatwootConversationId: 9, isLive: world.isLive ?? true } } });
    }
    if (url.startsWith('http://twenty.test/rest/attachments?')) {
      return json({
        data: {
          attachments: world.attachments.map((entry) => ({
            id: entry.id,
            name: entry.name,
            createdAt: entry.createdAt,
            updatedAt: entry.updatedAt,
            chatDeliveryStatus: entry.chatDeliveryStatus,
            createdBy: { workspaceMemberId: entry.uploaderId },
            file: entry.file ? [entry.file] : [],
            targetChatConversationId: 'conv-1',
          })),
        },
      });
    }
    if (method === 'PATCH' && url.startsWith('http://twenty.test/rest/attachments/')) {
      return json({ data: {} }, world.patchStatus ?? 200);
    }
    if (url.startsWith('http://files.test/')) {
      return new Response(world.fileContent ?? new Uint8Array(world.fileBytes ?? 10), { status: 200 });
    }
    if (method === 'GET' && url === 'http://chatwoot.test/api/v1/accounts/1/conversations/9') {
      return json({ id: 9, can_reply: world.canReply ?? true });
    }
    if (method === 'POST' && url === 'http://chatwoot.test/api/v1/accounts/1/conversations/9/messages') {
      return world.chatwootStatus && world.chatwootStatus >= 400 ? new Response('no such conversation', { status: world.chatwootStatus }) : json({ id: 77 });
    }

    return new Response('not found', { status: 404 });
  });

  return calls;
};

const posts = (calls: Call[]) => calls.filter((call) => call.method === 'POST' && call.url.endsWith('/messages'));
const marks = (calls: Call[]) =>
  calls
    .filter((call) => call.method === 'PATCH')
    .map((call) => `${call.url.split('/').pop()}:${(call.body as { chatDeliveryStatus: string }).chatDeliveryStatus}`);

beforeEach(() => {
  store.clear();
  store.set(accountIdKey, 1);
  store.set(agentTokenKey, 'token-compartido');
  store.set(memberTokenKey('member-1'), 'token-del-agente');
  mock.method(kv, 'get', async (key: string) => store.get(key) ?? null);
  mock.method(kv, 'set', async (key: string, value: unknown) => {
    store.set(key, value);
  });
  mock.method(kv, 'delete', async (key: string) => {
    store.delete(key);
  });
  process.env.TWENTY_API_URL = 'http://twenty.test';
  process.env.TWENTY_APP_ACCESS_TOKEN = 'app-token';
  process.env.CHATWOOT_BASE_URL = 'http://chatwoot.test';
});

afterEach(() => mock.restoreAll());

const deliver = (options: { dryRun?: boolean; fromSweep?: boolean } = {}) => {
  const client = new FakeCoreApiClient();

  return { client, result: deliverConversationAttachments('conv-1', { now: NOW, dryRun: false, client: client.asClient(), ...options }) };
};

const notices = (client: FakeCoreApiClient) =>
  client.mutations.filter((entry) => entry.name === 'createChatNotification').map((entry) => (entry.args.data as { kind: string; workspaceMemberId: string }));

describe('deliverConversationAttachments — el envío', () => {
  test('manda lo pendiente con el token de quien lo soltó, marcando «Enviando» antes y «Enviado» después', async () => {
    const calls = install({ attachments: [row()] });
    const { client, result } = deliver();

    assert.deepEqual(await result, { sent: 1, refused: 0, failed: 0, dryRun: 0 });
    assert.deepEqual(marks(calls), ['att-1:SENDING', 'att-1:SENT']);

    const [post] = posts(calls);

    assert.equal(post.headers.api_access_token, 'token-del-agente');
    assert.equal((post.body as FormData).get('message_type'), 'outgoing');
    assert.equal(((post.body as FormData).get('attachments[]') as File).name, 'foto.jpg');
    assert.equal((post.body as FormData).get('is_voice_message'), null);
    assert.deepEqual(notices(client), []);
  });

  test('pide solo lo que puede estar pendiente: una conversación con muchos adjuntos viejos no tapa el nuevo', async () => {
    const calls = install({ attachments: [row()] });

    await deliver().result;

    const list = decodeURIComponent(calls.find((call) => call.url.startsWith('http://twenty.test/rest/attachments?'))?.url ?? '');

    assert.match(list, /targetChatConversationId\[eq\]:conv-1/);
    assert.match(list, /chatDeliveryStatus\[is\]:NULL,createdAt\[gte\]:"2026-09-26T11:30:00\.000Z"/);
    assert.match(list, /chatDeliveryStatus\[eq\]:SENDING/);
  });

  test('en orden, del más viejo al más nuevo', async () => {
    const calls = install({
      attachments: [
        row({ id: 'segundo', createdAt: ago(5_000), file: { label: 'b.pdf', url: 'http://files.test/b' } }),
        row({ id: 'primero', createdAt: ago(50_000), file: { label: 'a.pdf', url: 'http://files.test/a' } }),
      ],
    });

    await deliver().result;

    assert.deepEqual(
      posts(calls).map((call) => ((call.body as FormData).get('attachments[]') as File).name),
      ['a.pdf', 'b.pdf'],
    );
  });

  test('una nota de voz va marcada como voz', async () => {
    const calls = install({ attachments: [row({ file: { label: 'nota-de-voz-1.ogg', url: 'http://files.test/voz' } })] });

    await deliver().result;

    assert.equal((posts(calls)[0].body as FormData).get('is_voice_message'), 'true');
  });

  // WhatsApp no reproduce un Ogg/Opus estéreo (opus-mono.ts).
  const sentFile = async (calls: Call[]) => {
    const file = (posts(calls)[0].body as FormData).get('attachments[]') as File;

    return { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) };
  };

  test('una nota de voz estéreo de Chrome (WebM) sale en Ogg y mono', async () => {
    const calls = install({ attachments: [row({ file: { label: 'nota-de-voz-1.webm', url: 'http://files.test/voz' } })], fileContent: webmOpus({ channels: 2 }) });

    await deliver().result;

    const sent = await sentFile(calls);

    assert.equal(sent.name, 'nota-de-voz-1.ogg');
    assert.equal(sent.type, 'audio/ogg');
    assert.deepEqual(readOpusHead(sent.bytes), { channels: 1, family: 0, crcOk: true });
  });

  test('una nota de voz estéreo de Firefox (Ogg) sale mono', async () => {
    const calls = install({ attachments: [row({ file: { label: 'nota-de-voz-1.ogg', url: 'http://files.test/voz' } })], fileContent: oggOpus({ channels: 2 }) });

    await deliver().result;

    const sent = await sentFile(calls);

    assert.equal(sent.type, 'audio/ogg');
    assert.deepEqual(sent.bytes, oggOpus({ channels: 1 }));
  });

  test('un audio que no es nota de voz va tal cual, aunque sea estéreo', async () => {
    const calls = install({ attachments: [row({ file: { label: 'musica.ogg', url: 'http://files.test/musica' } })], fileContent: oggOpus({ channels: 2 }) });

    await deliver().result;

    assert.deepEqual((await sentFile(calls)).bytes, oggOpus({ channels: 2 }));
  });

  test('nunca dos veces: lo enviado o enviándose no se vuelve a mandar', async () => {
    const calls = install({ attachments: [row({ chatDeliveryStatus: 'SENT' }), row({ id: 'att-2', chatDeliveryStatus: 'SENDING' })] });

    assert.deepEqual(await deliver().result, { sent: 0, refused: 0, failed: 0, dryRun: 0 });
    assert.deepEqual(posts(calls), []);
    assert.deepEqual(marks(calls), []);
  });

  test('lo que se cortó mientras se mandaba pasa a fallido y se avisa, sin reenviarse', async () => {
    const calls = install({ attachments: [row({ chatDeliveryStatus: 'SENDING', updatedAt: ago(10 * 60_000) })] });
    const { client, result } = deliver();

    assert.equal((await result).failed, 1);
    assert.deepEqual(posts(calls), []);
    assert.deepEqual(marks(calls), ['att-1:FAILED']);
    assert.deepEqual(notices(client).map((notice) => [notice.kind, notice.workspaceMemberId]), [['ATTACHMENT_NOT_SENT', 'member-1']]);
  });

  test('lo de antes de la media hora, o que no soltó una persona, no se toca', async () => {
    const calls = install({ attachments: [row({ createdAt: ago(2 * 60 * 60_000) }), row({ id: 'att-2', uploaderId: null })] });

    await deliver().result;

    assert.deepEqual(posts(calls), []);
    assert.deepEqual(marks(calls), []);
  });

  test('con la ventana cerrada no se manda: «No enviado» y aviso', async () => {
    const calls = install({ attachments: [row()], canReply: false });
    const { client, result } = deliver();

    assert.equal((await result).refused, 1);
    assert.deepEqual(posts(calls), []);
    assert.deepEqual(marks(calls), ['att-1:SENDING', 'att-1:REFUSED']);
    assert.equal(notices(client).length, 1);
  });

  test('una conversación que ya no está en Chatwoot tampoco', async () => {
    const calls = install({ attachments: [row()], isLive: false });

    assert.equal((await deliver().result).refused, 1);
    assert.deepEqual(posts(calls), []);
  });

  test('un fichero de más de 16 MB no se manda', async () => {
    const calls = install({ attachments: [row()], fileBytes: MAX_ATTACHMENT_BYTES + 1 });

    assert.equal((await deliver().result).refused, 1);
    assert.deepEqual(posts(calls), []);
  });

  test('si Chatwoot no lo acepta: «Falló», con lo que dijo, y aviso', async () => {
    const calls = install({ attachments: [row()], chatwootStatus: 404 });
    const { client, result } = deliver();

    assert.equal((await result).failed, 1);

    const last = calls.filter((call) => call.method === 'PATCH').pop()?.body as { chatDeliveryStatus: string; chatDeliveryError: string };

    assert.equal(last.chatDeliveryStatus, 'FAILED');
    assert.match(last.chatDeliveryError, /no such conversation/);
    assert.equal(notices(client).length, 1);
  });

  test('en seco se comprueba y se descarga todo, pero no se manda ni se avisa', async () => {
    const calls = install({ attachments: [row()] });
    const { client, result } = deliver({ dryRun: true });

    assert.deepEqual(await result, { sent: 0, refused: 0, failed: 0, dryRun: 1 });
    assert.deepEqual(posts(calls), []);
    assert.ok(calls.some((call) => call.url === 'http://files.test/att-1'), 'se descargó');
    assert.deepEqual(marks(calls), ['att-1:SENDING', 'att-1:SKIPPED']);
    assert.deepEqual(notices(client), []);
  });

  test('si no se puede apuntar «Enviando», no se manda', async () => {
    const calls = install({ attachments: [row()], patchStatus: 500 });

    await deliver().result;

    assert.deepEqual(posts(calls), []);
  });

  test('con la conversación reclamada por otra ejecución, no se lee ni se manda nada', async () => {
    store.set('chat.attachments.claim.conv-1', { at: Date.now(), by: 'otra' });

    const calls = install({ attachments: [row()] });

    assert.equal((await deliver().result).skipped, 'another run is sending this conversation');
    assert.deepEqual(calls, []);
  });
});
