import { mock } from 'node:test';

import type { OperationContext } from 'src/logic-functions/handlers/chatwoot/operations';

// Un Chatwoot de mentira, para probar sin red lo que habla con él.
//
// `callChatwoot` usa el `fetch` global, así que se sustituye ese: cada llamada se
// apunta —método, ruta dentro de la cuenta, cuerpo y token— y se contesta con lo
// que la prueba decida. Lo que la prueba no prepara contesta 404, que es lo que
// haría Chatwoot con una ruta que no conoce. Se restaura con `mock.restoreAll()`.
//
// Las rutas de la cuenta llegan sin su prefijo (`/agents`); las demás, enteras
// (`/api/v1/profile`, `/platform/api/v1/…`).

export type ChatwootCall = { method: string; path: string; body: unknown; token: string | undefined };

export type ChatwootReply = { status?: number; body?: unknown };

/** Una sesión literal: `openSession` y el `kv` del SDK no llegan a correr. */
export const contexto = (): OperationContext => ({
  session: {
    baseUrl: 'http://chatwoot.test',
    accountId: 1,
    token: 'token-compartido',
    account: (path: string) => `/api/v1/accounts/1${path}`,
  },
  token: 'token-del-agente',
  perMember: true,
  workspaceMemberId: 'member-1',
});

const ACCOUNT = '/api/v1/accounts/1';

/** Sustituye `fetch`. Devuelve las llamadas, que se van llenando según ocurren. */
export const fakeChatwoot = (
  reply: (call: ChatwootCall) => ChatwootReply | undefined,
): ChatwootCall[] => {
  const calls: ChatwootCall[] = [];

  mock.method(globalThis, 'fetch', async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const call: ChatwootCall = {
      method: init.method ?? 'GET',
      path: url.pathname.startsWith(ACCOUNT) ? url.pathname.slice(ACCOUNT.length) : url.pathname,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      token: (init.headers as Record<string, string> | undefined)?.api_access_token,
    };

    calls.push(call);

    const answer = reply(call);

    return new Response(JSON.stringify(answer ? (answer.body ?? {}) : { error: 'Resource could not be found' }), {
      status: answer ? (answer.status ?? 200) : 404,
    });
  });

  return calls;
};
