import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { identifierFor, providerFor } from 'src/shared/channel';

// Filas con la forma de `GET /inboxes` (`api/v1/models/_inbox.json.jbuilder`),
// que es de donde la reconciliación saca proveedor e identificador para la
// tabla «Canales».

describe('providerFor — quién entrega los mensajes', () => {
  test('Twilio se reconoce por su clase, sea SMS o WhatsApp', () => {
    assert.equal(providerFor({ channel_type: 'Channel::TwilioSms', medium: 'whatsapp' }), 'TWILIO');
    assert.equal(providerFor({ channel_type: 'Channel::TwilioSms', medium: 'sms' }), 'TWILIO');
  });

  test('en Channel::Whatsapp, `whatsapp_cloud` es Meta y `default` es 360dialog', () => {
    assert.equal(providerFor({ channel_type: 'Channel::Whatsapp', provider: 'whatsapp_cloud' }), 'WHATSAPP_CLOUD');
    assert.equal(providerFor({ channel_type: 'Channel::Whatsapp', provider: 'default' }), 'DIALOG_360');
  });

  test('sin intermediario, el proveedor es el propio canal', () => {
    assert.equal(providerFor({ channel_type: 'Channel::Telegram' }), 'TELEGRAM');
    assert.equal(providerFor({ channel_type: 'Channel::FacebookPage' }), 'FACEBOOK');
    assert.equal(providerFor({ channel_type: 'Channel::WebWidget' }), 'WEB_WIDGET');
    assert.equal(providerFor({ channel_type: 'Channel::Email' }), 'EMAIL');
    assert.equal(providerFor({ channel_type: 'Channel::Api' }), 'API');
  });

  test('un Channel::Sms es Bandwidth, no Twilio; lo desconocido es OTHER', () => {
    assert.equal(providerFor({ channel_type: 'Channel::Sms' }), 'OTHER');
    assert.equal(providerFor({ channel_type: 'Channel::Holograma' }), 'OTHER');
    assert.equal(providerFor({}), 'OTHER');
  });
});

describe('identifierFor — cómo encuentra un cliente el canal', () => {
  test('el número, sin el prefijo `whatsapp:` de Twilio', () => {
    assert.equal(identifierFor({ phone_number: 'whatsapp:+NUMERO' }), '+NUMERO');
    assert.equal(identifierFor({ phone_number: '+NUMERO' }), '+NUMERO');
  });

  test('el bot de Telegram con su @, sin duplicarlo', () => {
    assert.equal(identifierFor({ bot_name: 'streambox_bot' }), '@streambox_bot');
    assert.equal(identifierFor({ bot_name: '@streambox_bot' }), '@streambox_bot');
  });

  test('el correo, y del widget solo el dominio', () => {
    assert.equal(identifierFor({ email: 'soporte@streambox.example' }), 'soporte@streambox.example');
    assert.equal(identifierFor({ website_url: 'https://streambox.example/ayuda' }), 'streambox.example');
    assert.equal(identifierFor({ website_url: 'streambox.example' }), 'streambox.example');
  });

  test('el número manda sobre lo demás, y sin nada es null', () => {
    assert.equal(identifierFor({ phone_number: '+1555', email: 'x@y.z' }), '+1555');
    assert.equal(identifierFor({ phone_number: '  ', bot_name: '' }), null);
    assert.equal(identifierFor({}), null);
  });
});
