import { kv } from 'twenty-sdk/logic-function';

import { accountIdKey, agentTokenKey } from 'src/constants/universal-identifiers';
import { type OperationErrorCode, failure } from 'src/shared/operation-errors';

// Cliente compartido de la Application API de Chatwoot.
//
// Antes esto vivía dentro de `chatwoot-request`, la única logic function que
// hablaba con Chatwoot. Sale de ahí porque F7 parte esa función en operaciones
// sueltas —una por acción— y las nueve necesitan lo mismo: resolver la URL, la
// cuenta y el token, y traducir la respuesta a una forma que el llamante pueda
// leer sin volver a parsear.

export type ChatwootResult<T = unknown> = {
  ok: boolean;
  status: number;
  data: T;
};

export type ChatwootFailure = { ok: false; error: string; code?: OperationErrorCode; params?: Record<string, string> };

export type ChatwootSession = {
  baseUrl: string;
  accountId: number;
  token: string;
  /** Ruta absoluta a un recurso de la cuenta: `/conversations/4/messages`. */
  account: (path: string) => string;
};

/**
 * Resuelve credenciales. Devuelve un fallo legible en vez de lanzar, porque el
 * llamante es casi siempre el navegador y un stack trace no le sirve de nada.
 */
export const openSession = async (): Promise<ChatwootSession | ChatwootFailure> => {
  const baseUrl = process.env.CHATWOOT_BASE_URL?.replace(/\/$/, '');

  if (!baseUrl) return failure('CHAT_NOT_SET_UP', 'CHATWOOT_BASE_URL is not set');

  const [accountId, agentToken] = await Promise.all([
    kv.get<number>(accountIdKey, { scope: 'WORKSPACE' }),
    kv.get<string>(agentTokenKey, { scope: 'WORKSPACE' }),
  ]);

  if (!accountId || !agentToken) {
    return failure('CHAT_NOT_SET_UP', 'This workspace has no Chatwoot account provisioned yet: reinstall the app or run the provisioning.');
  }

  return {
    baseUrl,
    accountId,
    token: agentToken,
    account: (path: string) => `/api/v1/accounts/${accountId}${path}`,
  };
};

/**
 * Distingue el fallo del resultado bueno. Genérico porque lo usan tanto quien
 * abre la sesión como quien prepara el contexto de una operación, y las dos
 * cosas fallan igual.
 */
export const isFailure = <T extends object>(
  value: T | ChatwootFailure,
): value is ChatwootFailure => 'ok' in value && value.ok === false;

export const callChatwoot = async <T = unknown>(
  baseUrl: string,
  token: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<ChatwootResult<T>> => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'content-type': 'application/json', api_access_token: token },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const text = await response.text();

  try {
    return { ok: response.ok, status: response.status, data: JSON.parse(text) };
  } catch {
    return { ok: response.ok, status: response.status, data: text as T };
  }
};

/**
 * El motivo con el que Chatwoot rechazó una petición, o su estado HTTP si no
 * dijo nada. Casi todo lo contesta como `{ error }`
 * (`request_exception_handler.rb`); algún controlador, como `{ message }`.
 */
export const chatwootReason = (result: ChatwootResult<unknown>): string => {
  const data = result.data as { error?: unknown; message?: unknown } | string | null | undefined;

  if (typeof data === 'string' && data.trim() !== '') return data.slice(0, 200);

  if (data && typeof data === 'object') {
    if (typeof data.error === 'string') return data.error;
    if (typeof data.message === 'string') return data.message;
  }

  return `HTTP ${result.status}`;
};
