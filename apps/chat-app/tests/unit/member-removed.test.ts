import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import type { CoreApiClient } from 'twenty-client-sdk/core';

import { type MemberRemovalDeps, removeMemberFromChatwoot } from 'src/logic-functions/handlers/chatwoot/member-removed';

import { type ChatwootCall, type ChatwootReply, contexto, fakeChatwoot } from './fake-chatwoot.ts';
import { FakeCoreApiClient } from './fake-core-api-client.ts';

// #228: al quitar a un miembro, su usuario de Chatwoot seguía en la cuenta, en
// todas las bandejas y con sus conversaciones, y en el espejo esas
// conversaciones llevaban su nombre. Lo que se prueba: a quién se saca de la
// cuenta, por qué camino, y qué se limpia en el espejo, también cuando la
// función se reintenta.

const MEMBER = { id: 'member-ana', userEmail: 'ana@example.com' };
const ANA = { id: 7, name: 'Ana', email: 'ana@example.com', role: 'agent' };
const APP = { id: 1, name: 'Twenty Chat', email: 'app@example.com', role: 'administrator' };
const ACCOUNT_USERS = '/platform/api/v1/accounts/1/account_users';

/** El espejo: la primera página trae sus conversaciones y la siguiente ya no, porque se limpiaron. */
const espejo = (pages: string[][] = [['conv-1', 'conv-2']]) => {
  let page = 0;

  return new FakeCoreApiClient({
    chatConversations: () => ({ edges: (pages[page++] ?? []).map((id) => ({ node: { id } })) }),
  });
};

const deps = (client: FakeCoreApiClient, overrides: Partial<MemberRemovalDeps> = {}): MemberRemovalDeps => ({
  session: contexto().session,
  platformToken: 'token-plataforma',
  memberToken: 'token-de-ana',
  client: client as unknown as CoreApiClient,
  ...overrides,
});

/** Chatwoot con Ana dentro: su perfil, la lista de agentes y la puerta de la Platform API. */
const chatwoot = (agents: unknown[] = [APP, ANA], extra: (call: ChatwootCall) => ChatwootReply | undefined = () => undefined) =>
  fakeChatwoot((call) => {
    if (call.path === '/api/v1/profile') return call.token === 'token-de-ana' ? { body: { id: 7, name: 'Ana' } } : { status: 401 };
    if (call.path === '/agents') return { body: agents };
    if (call.path === ACCOUNT_USERS && call.method === 'DELETE') return { body: {} };

    return extra(call);
  });

afterEach(() => mock.restoreAll());

describe('quien se va sale de la cuenta de Chatwoot', () => {
  test('por la Platform API, con su id; sus conversaciones pierden el nombre en el espejo', async () => {
    const calls = chatwoot();
    const client = espejo();

    const result = await removeMemberFromChatwoot(MEMBER, deps(client));

    assert.deepEqual(result, { agentId: 7, removedFromAccount: true, conversationsCleared: 2 });

    const out = calls.find((call) => call.method === 'DELETE');

    assert.equal(out?.path, ACCOUNT_USERS);
    assert.deepEqual(out?.body, { user_id: 7 });
    assert.equal(out?.token, 'token-plataforma');
    assert.equal(calls.find((call) => call.path === '/api/v1/profile')?.token, 'token-de-ana', 'quién es lo dice su token');

    assert.deepEqual(client.queries[0].args, {
      filter: {
        or: [
          { assigneeMemberId: { eq: 'member-ana' } },
          { and: [{ assigneeMemberId: { is: 'NULL' } }, { assigneeName: { eq: 'Ana' } }] },
        ],
      },
      first: 200,
    });
    assert.deepEqual(client.mutations, [
      {
        name: 'updateChatConversations',
        args: { filter: { id: { in: ['conv-1', 'conv-2'] } }, data: { assigneeMemberId: null, assigneeName: null } },
      },
    ]);
  });

  test('nunca por la API de la cuenta, que borraría su usuario y dejaría sus mensajes sin firma', async () => {
    const calls = chatwoot();

    await removeMemberFromChatwoot(MEMBER, deps(espejo()));

    assert.equal(calls.filter((call) => call.method === 'DELETE' && call.path.startsWith('/agents')).length, 0);
  });

  test('sin token, se le reconoce por su email si solo hay un agente con él', async () => {
    const calls = chatwoot();

    const result = await removeMemberFromChatwoot(MEMBER, deps(espejo(), { memberToken: null }));

    assert.equal(result.removedFromAccount, true);
    assert.equal(calls.filter((call) => call.path === '/api/v1/profile').length, 0);
    assert.deepEqual(calls.find((call) => call.method === 'DELETE')?.body, { user_id: 7 });
  });

  test('las conversaciones se limpian de 200 en 200, que es lo que Twenty deja cambiar de una vez', async () => {
    chatwoot();

    const primera = Array.from({ length: 200 }, (_, index) => `conv-${index}`);
    const client = espejo([primera, ['conv-200']]);

    const result = await removeMemberFromChatwoot(MEMBER, deps(client));

    assert.equal(result.conversationsCleared, 201);
    assert.equal(client.mutations.length, 2);
  });
});

describe('a quién no se toca', () => {
  test('a un administrador de Chatwoot: ni se le saca ni se limpian sus conversaciones, que siguen suyas', async () => {
    const calls = chatwoot([APP, { ...ANA, role: 'administrator' }]);
    const client = espejo();

    const result = await removeMemberFromChatwoot(MEMBER, deps(client));

    assert.equal(result.removedFromAccount, false);
    assert.match(result.note ?? '', /administrador/);
    assert.equal(calls.filter((call) => call.method === 'DELETE').length, 0);
    assert.equal(client.mutations.length, 0);
  });

  test('si no se sabe quién es —sin token y dos agentes con su email—, a nadie en Chatwoot', async () => {
    const calls = chatwoot([APP, ANA, { ...ANA, id: 9, name: 'Ana B.' }]);
    const client = espejo();

    const result = await removeMemberFromChatwoot(MEMBER, deps(client, { memberToken: null }));

    assert.equal(result.agentId, null);
    assert.equal(calls.filter((call) => call.method === 'DELETE').length, 0);
    // Sin nombre seguro, solo las filas que aún le apuntan.
    assert.deepEqual(client.queries[0].args.filter, { assigneeMemberId: { eq: 'member-ana' } });
  });
});

describe('si algo falla o se reintenta', () => {
  test('sin la lista de agentes no se decide nada: se lanza, para el reintento y el registro', async () => {
    fakeChatwoot((call) => (call.path === '/agents' ? { status: 500 } : { body: { id: 7, name: 'Ana' } }));

    await assert.rejects(removeMemberFromChatwoot(MEMBER, deps(espejo())), /lista de agentes/);
  });

  test('si Chatwoot no lo saca, se lanza y el espejo no se toca: sus conversaciones siguen suyas', async () => {
    fakeChatwoot((call) => {
      if (call.path === '/api/v1/profile') return { body: { id: 7, name: 'Ana' } };
      if (call.path === '/agents') return { body: [APP, ANA] };

      return { status: 401 };
    });
    const client = espejo();

    await assert.rejects(removeMemberFromChatwoot(MEMBER, deps(client)), /no lo sacó/);
    assert.equal(client.mutations.length, 0);
  });

  test('sin el token de plataforma no se puede sacar a nadie, y se dice', async () => {
    const calls = chatwoot();

    await assert.rejects(
      removeMemberFromChatwoot(MEMBER, deps(espejo(), { platformToken: undefined })),
      /CHATWOOT_PLATFORM_APP_TOKEN/,
    );
    assert.equal(calls.filter((call) => call.method === 'DELETE').length, 0);
  });

  test('en el reintento ya no está en la cuenta: no se le vuelve a sacar, pero el espejo se limpia con el nombre de su perfil', async () => {
    const calls = chatwoot([APP]);
    const client = espejo();

    const result = await removeMemberFromChatwoot(MEMBER, deps(client));

    assert.deepEqual(result, { agentId: 7, removedFromAccount: false, conversationsCleared: 2 });
    assert.equal(calls.filter((call) => call.method === 'DELETE').length, 0);
    assert.deepEqual(client.queries[0].args.filter, {
      or: [
        { assigneeMemberId: { eq: 'member-ana' } },
        { and: [{ assigneeMemberId: { is: 'NULL' } }, { assigneeName: { eq: 'Ana' } }] },
      ],
    });
  });
});
