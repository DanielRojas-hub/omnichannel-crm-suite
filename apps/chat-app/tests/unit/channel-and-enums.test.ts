import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { normalizeChannelType } from 'src/shared/channel';
import {
  ENUM_VALUES,
  isChannelType,
  toContentType,
  toDeliveryStatus,
  toFileType,
  toMessageType,
  toPriority,
} from 'src/logic-functions/handlers/chatwoot-webhook/enums';

// Lo que Chatwoot manda en minúsculas y Twenty exige en MAYÚSCULAS. Un valor
// que no se reconoce tiene que quedar en null, no reventar el espejo.

describe('normalizeChannelType — el nombre de clase de Ruby, normalizado', () => {
  test('los canales conocidos', () => {
    assert.equal(normalizeChannelType('Channel::Whatsapp'), 'WHATSAPP');
    assert.equal(normalizeChannelType('Channel::FacebookPage'), 'FACEBOOK');
    assert.equal(normalizeChannelType('Channel::WebWidget'), 'WEB_WIDGET');
    assert.equal(normalizeChannelType('Channel::Telegram'), 'TELEGRAM');
  });

  test('Twilio se lee SMS: el medium no viaja en el webhook (#31)', () => {
    assert.equal(normalizeChannelType('Channel::TwilioSms'), 'SMS');
  });

  test('lo desconocido y lo vacío son OTHER, nunca vacío: decide el icono', () => {
    assert.equal(normalizeChannelType('Channel::Holograma'), 'OTHER');
    assert.equal(normalizeChannelType('Channel::Voice'), 'OTHER');
    assert.equal(normalizeChannelType(null), 'OTHER');
    assert.equal(normalizeChannelType(undefined), 'OTHER');
  });
});

describe('los narrow de enums.ts', () => {
  test('normalizan mayúsculas y espacios', () => {
    assert.equal(toFileType('image'), 'IMAGE');
    assert.equal(toFileType(' Image '), 'IMAGE');
    assert.equal(toPriority('urgent'), 'URGENT');
    assert.equal(toMessageType('template'), 'TEMPLATE');
    assert.equal(toContentType('incoming_email'), 'INCOMING_EMAIL');
    assert.equal(toDeliveryStatus('READ'), 'READ');
  });

  test('lo que no está en la lista queda en null, no se cuela hasta el apply', () => {
    assert.equal(toFileType('gif'), null);
    assert.equal(toPriority('critical'), null);
    assert.equal(toMessageType('bot'), null);
    assert.equal(toDeliveryStatus('queued'), null);
  });

  test('vacío y nulo son null', () => {
    assert.equal(toPriority(null), null);
    assert.equal(toPriority(''), null);
    assert.equal(toFileType(undefined), null);
  });

  test('isChannelType es exacto: distingue mayúsculas', () => {
    assert.equal(isChannelType('SMS'), true);
    assert.equal(isChannelType('sms'), false);
  });

  test('cada lista del validador apunta a un objeto.campo', () => {
    for (const clave of Object.keys(ENUM_VALUES)) {
      assert.match(clave, /^chat[A-Z][A-Za-z]+\.[a-z][A-Za-z]+$/, clave);
    }
  });
});
