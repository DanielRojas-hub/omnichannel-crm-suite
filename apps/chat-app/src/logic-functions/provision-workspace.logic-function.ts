import { definePostInstallLogicFunction } from 'twenty-sdk/define';
import { kv } from 'twenty-sdk/logic-function';
import type { InstallPayload } from 'twenty-sdk/logic-function';

import {
  PROVISION_LOGIC_FUNCTION,
  accountIdKey,
  agentTokenKey,
  agentUserIdKey,
} from 'src/constants/universal-identifiers';
import { accountSecretKey } from 'src/logic-functions/chatwoot-register-account.logic-function';
import { WEBHOOK_EVENTS } from 'src/constants/webhook-events';

// Aprovisiona la cuenta de Chatwoot del workspace al instalar la app.
//
// Corre dentro de Twenty, así que tiene el token de plataforma en sus variables
// y el key-value store del workspace a mano. No hace falta un servicio externo
// para esto: lo único que un servicio aportaría es otra credencial que custodiar.
//
// Corre también en cada actualización de la app —`shouldRunOnVersionUpgrade`,
// que por defecto es `false` y hay que pedir— para que un aprovisionamiento que
// falló a medias se recupere solo en el siguiente `apply` en vez de quedar a la
// espera de que alguien se acuerde. Por eso es idempotente: si ya hay cuenta,
// no crea otra.
//
// Y corre de forma síncrona: si falla, el `apply` falla con el motivo a la
// vista. Encolado, el error se pierde en la cola y la app queda instalada pero
// sin Chatwoot detrás, que es peor que no instalarla.

type Json = Record<string, any>;

const call = async (
  baseUrl: string,
  token: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<Json> => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'content-type': 'application/json', api_access_token: token },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const text = await response.text();
  let data: Json = {};

  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    throw new Error(
      `Chatwoot ${method} ${path} → ${response.status}: ${text.slice(0, 200)}`,
    );
  }

  return data;
};

/**
 * Chatwoot valida complejidad de contraseña y rechaza un hex plano con un 422
 * que no explica el motivo. El acceso real va siempre por enlace mágico, así
 * que esta contraseña no la usa nadie: solo tiene que pasar el validador.
 */
const throwawayPassword = () =>
  `Aa1!${Math.random().toString(36).slice(2)}${Math.random()
    .toString(36)
    .slice(2)
    .toUpperCase()}#9`;

const handler = async (_payload: InstallPayload) => {
  const baseUrl = process.env.CHATWOOT_BASE_URL?.replace(/\/$/, '');
  const platformToken = process.env.CHATWOOT_PLATFORM_APP_TOKEN;
  const webhookUrl = process.env.CHATWOOT_WEBHOOK_URL;

  if (!baseUrl || !platformToken) {
    return {
      ok: false,
      error:
        'Faltan CHATWOOT_BASE_URL o CHATWOOT_PLATFORM_APP_TOKEN en los ajustes de la app.',
    };
  }

  const existingAccountId = await kv.get<number>(accountIdKey, {
    scope: 'WORKSPACE',
  });

  if (existingAccountId) {
    return { ok: true, alreadyProvisioned: true, chatwootAccountId: existingAccountId };
  }

  // 1 · cuenta del workspace
  const account = await call(baseUrl, platformToken, 'POST', '/platform/api/v1/accounts', {
    name: 'Twenty workspace',
  });

  // 2 · usuario agente con el que la app opera en Chatwoot
  const suffix = Math.random().toString(36).slice(2, 10);
  const user = await call(baseUrl, platformToken, 'POST', '/platform/api/v1/users', {
    name: 'Twenty Chat',
    email: `twenty-chat-${suffix}@chat.local`,
    password: throwawayPassword(),
  });

  await call(
    baseUrl,
    platformToken,
    'POST',
    `/platform/api/v1/accounts/${account.id}/account_users`,
    { user_id: user.id, role: 'administrator' },
  );

  const agentToken: string = user.access_token;

  // 3 · webhook de vuelta hacia esta misma app
  let webhookSecret: string | null = null;

  if (webhookUrl) {
    const created = await call(
      baseUrl,
      agentToken,
      'POST',
      `/api/v1/accounts/${account.id}/webhooks`,
      { webhook: { url: webhookUrl, subscriptions: [...WEBHOOK_EVENTS] } },
    );

    // Chatwoot genera el secreto y lo devuelve; no acepta uno nuestro.
    webhookSecret = created.payload?.webhook?.secret ?? null;

    if (webhookSecret) {
      await kv.set(accountSecretKey(account.id), webhookSecret, {
        scope: 'WORKSPACE',
      });
    }
  }

  await kv.set(accountIdKey, account.id, { scope: 'WORKSPACE' });
  await kv.set(agentTokenKey, agentToken, { scope: 'WORKSPACE' });
  // El id del usuario, no solo su token: hace falta para pedir enlaces SSO al
  // panel de Chatwoot, que van por la Platform API contra /users/{id}/login.
  await kv.set(agentUserIdKey, user.id, { scope: 'WORKSPACE' });

  return {
    ok: true,
    chatwootAccountId: account.id,
    webhookRegistered: webhookSecret !== null,
  };
};

export default definePostInstallLogicFunction({
  universalIdentifier: PROVISION_LOGIC_FUNCTION,
  name: 'provision-workspace',
  description:
    'Crea la cuenta de Chatwoot del workspace, su agente y el webhook de vuelta, al instalar la app.',
  shouldRunOnVersionUpgrade: true,
  shouldRunSynchronously: true,
  handler,
});
