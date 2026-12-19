import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { publicInboxes } from 'src/shared/public-inboxes';

// #217: `listInboxes` devolvía la respuesta entera de Chatwoot, y a un
// administrador Chatwoot le manda los secretos de cada canal. Lo que sale de la
// ruta se reduce a una lista blanca.

const SECRETO = 'secreto-de-prueba';

// Lo que Chatwoot devuelve a un administrador, con cada secreto relleno.
const twilio = {
  id: 3,
  name: 'WhatsApp Twilio',
  channel_type: 'Channel::TwilioSms',
  medium: 'whatsapp',
  account_sid: SECRETO,
  auth_token: SECRETO,
  api_key_sid: SECRETO,
  messaging_service_sid: SECRETO,
  has_api_key_secret: true,
  callback_webhook_url: 'https://chat.example.com/twilio/callback',
};

const correo = {
  id: 7,
  name: 'Soporte',
  channel_type: 'Channel::Email',
  imap_password: SECRETO,
  smtp_password: SECRETO,
  imap_login: SECRETO,
  smtp_login: SECRETO,
};

const cloud = {
  id: 8,
  name: 'WhatsApp Cloud',
  channel_type: 'Channel::Whatsapp',
  provider_config: { api_key: SECRETO, phone_number_id: SECRETO },
};

const api = { id: 5, name: 'API', channel_type: 'Channel::Api', secret: SECRETO, hmac_token: SECRETO, webhook_url: 'https://x.example.com' };

describe('publicInboxes — lo que sale de listInboxes', () => {
  test('deja solo id, nombre, tipo y medio', () => {
    const { payload } = publicInboxes({ payload: [twilio, correo, cloud, api] });

    assert.deepEqual(payload, [
      { id: 3, name: 'WhatsApp Twilio', channel_type: 'Channel::TwilioSms', medium: 'whatsapp' },
      { id: 7, name: 'Soporte', channel_type: 'Channel::Email' },
      { id: 8, name: 'WhatsApp Cloud', channel_type: 'Channel::Whatsapp' },
      { id: 5, name: 'API', channel_type: 'Channel::Api' },
    ]);
  });

  test('ningún secreto sobrevive, esté donde esté', () => {
    const texto = JSON.stringify(publicInboxes({ payload: [twilio, correo, cloud, api] }));

    assert.equal(texto.includes(SECRETO), false);
    assert.equal(/token|password|secret|sid|provider_config|callback/i.test(texto), false);
  });

  test('acepta la lista suelta y siempre responde con payload', () => {
    assert.deepEqual(publicInboxes([api]), { payload: [{ id: 5, name: 'API', channel_type: 'Channel::Api' }] });
  });

  test('lo que no es una lista de bandejas da una lista vacía, no un error', () => {
    assert.deepEqual(publicInboxes(undefined), { payload: [] });
    assert.deepEqual(publicInboxes('Unauthorized'), { payload: [] });
    assert.deepEqual(publicInboxes({ payload: [null, 'x', { id: '3', name: 'x' }] }), { payload: [] });
  });
});
