import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import { kv } from 'twenty-sdk/logic-function';
import type { RoutePayload } from 'twenty-sdk/logic-function';

import {
  REGISTER_ACCOUNT_LOGIC_FUNCTION,
  accountIdKey,
  agentTokenKey,
  agentUserIdKey,
} from 'src/constants/universal-identifiers';
import { sharedSecretIsValid } from 'src/logic-functions/handlers/chatwoot-webhook/signature';

// Adopta una cuenta de Chatwoot que ya existe: guarda su id, el token de su
// agente y el secreto con el que firma sus webhooks.
//
// El camino normal es el hook de instalación, que aprovisiona solo. Esto es
// para lo que queda fuera de él: migraciones, o una instalación anterior a que
// el hook existiera.
//
// Hace falta porque **Chatwoot genera el secreto, no lo acepta**: la API de
// creación de webhooks no admite `secret` y lo devuelve ya generado. Y como el
// webhook es por cuenta, cada workspace tiene el suyo. Un único secreto global
// solo funcionaría con un cliente.
//
// La ruta no lleva sesión de usuario, así que se protege con un secreto
// compartido que vive en los ajustes de la app.

export const accountSecretKey = (accountId: number | string) =>
  `chatwoot.account.${accountId}.webhookSecret`;

type RegisterBody = {
  chatwootAccountId?: number;
  webhookSecret?: string;
  agentToken?: string;
  agentUserId?: number;
};

// La verificación de la firma vive en `handlers/chatwoot-webhook/signature.ts`,
// junto a la de Chatwoot, para poder probarla sin red (#52).

const handler = async (event: RoutePayload) => {
  const sharedSecret = process.env.OPS_SHARED_SECRET;

  if (!sharedSecret) {
    return { ok: false, error: 'OPS_SHARED_SECRET is not set' };
  }

  const rawBody = event.rawBody ?? JSON.stringify(event.body ?? {});

  if (
    !sharedSecretIsValid(rawBody, event.headers['x-ops-signature'], sharedSecret)
  ) {
    return { ok: false, error: 'invalid signature' };
  }

  const { chatwootAccountId, webhookSecret, agentToken, agentUserId } =
    (event.body ?? {}) as RegisterBody;

  if (!chatwootAccountId) {
    return { ok: false, error: 'chatwootAccountId is missing' };
  }

  // Adopta una cuenta de Chatwoot que ya existe. Sirve cuando la cuenta se
  // creó fuera del hook de instalación —una migración, o una instalación
  // anterior a que el hook existiera— y hay que ponerla bajo gestión.
  await kv.set(accountIdKey, chatwootAccountId, { scope: 'WORKSPACE' });

  if (agentToken) {
    await kv.set(agentTokenKey, agentToken, { scope: 'WORKSPACE' });
  }

  if (agentUserId) {
    await kv.set(agentUserIdKey, agentUserId, { scope: 'WORKSPACE' });
  }

  if (!webhookSecret) {
    return { ok: true, chatwootAccountId, adopted: true, webhookSecretStored: false };
  }

  // WORKSPACE y no SERVER: en v2.37.0 el scope SERVER devuelve el id del
  // workspace en vez del valor guardado. Y de todos modos la granularidad
  // correcta es el workspace: cada uno tiene su propia cuenta de Chatwoot.
  await kv.set(accountSecretKey(chatwootAccountId), webhookSecret, {
    scope: 'WORKSPACE',
  });

  // Lectura de vuelta: confirma que lo guardado se lee igual que se escribió.
  // Sin esto, un desajuste de formato en el store se manifiesta mucho más tarde
  // como "firma inválida", que apunta al sitio equivocado.
  const readBack = await kv.get(accountSecretKey(chatwootAccountId), {
    scope: 'WORKSPACE',
  });

  return {
    ok: true,
    chatwootAccountId,
    roundTrip: {
      type: typeof readBack,
      matches: readBack === webhookSecret,
      length: typeof readBack === 'string' ? readBack.length : null,
      preview: typeof readBack === 'string' ? readBack.slice(0, 3) : String(readBack).slice(0, 40),
    },
  };
};

export default defineLogicFunction({
  universalIdentifier: REGISTER_ACCOUNT_LOGIC_FUNCTION,
  name: 'chatwoot-register-account',
  description:
    'Registers the webhook secret Chatwoot generated for an account, so its signatures can be verified.',
  handler,
  httpRouteTriggerSettings: {
    path: '/chatwoot/register-account',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: false,
    forwardedRequestHeaders: ['x-ops-signature'],
  },
});
