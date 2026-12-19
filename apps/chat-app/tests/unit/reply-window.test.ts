import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { type ReplyWindow, replyWindowOf, windowNotice } from 'src/ui/reply-window';

import { conversacion, mensaje } from './fixtures.ts';

// El espejo no se entera de cuándo caduca la ventana; el hilo cargado sí sabe
// cuándo escribió el cliente. La regla es la de Chatwoot: última entrante + 24 h.

const HORA = 60 * 60 * 1000;
const AHORA = Date.parse('2026-09-11T12:00:00.000Z');
const hace = (horas: number) => new Date(AHORA - horas * HORA).toISOString();

const whatsapp = conversacion({ channel: 'Channel::TwilioSms', chatInbox: { channelType: 'WHATSAPP' } });
const entrante = (horas: number) => mensaje({ id: `in-${horas}`, messageType: 'INCOMING', sentAt: hace(horas) });
const saliente = (horas: number) => mensaje({ id: `out-${horas}`, messageType: 'OUTGOING', sentAt: hace(horas) });

describe('replyWindowOf', () => {
  test('una conversación que ya no está en Chatwoot se cierra antes que nada, y sin plantillas (#33)', () => {
    const ventana = replyWindowOf(
      { ...whatsapp, isLive: false, canReply: true },
      [entrante(1)],
      false,
      AHORA,
    );

    assert.equal(ventana.closed, true);
    assert.equal(ventana.reason, 'gone');
    assert.equal(ventana.templatesAvailable, false, 'una plantilla también daría 404');
    assert.match(windowNotice(ventana, 3, AHORA), /no longer in Chatwoot/);
  });

  test('Chatwoot dijo que no: cerrada, sea el canal que sea', () => {
    const telegram = replyWindowOf(conversacion({ canReply: false }), [], false, AHORA);

    assert.equal(telegram.closed, true);
    assert.equal(telegram.reason, 'flag');
    assert.equal(telegram.templatesAvailable, false);
  });

  test('WhatsApp: una entrante de hace 25 h la cierra aunque el espejo diga que sí', () => {
    const ventana = replyWindowOf(whatsapp, [entrante(25), saliente(2)], false, AHORA);

    assert.equal(ventana.closed, true);
    assert.equal(ventana.reason, 'expired');
    assert.equal(ventana.closesAt, AHORA - HORA);
    assert.equal(ventana.templatesAvailable, true);
  });

  test('WhatsApp: una de hace 23 h la deja abierta, y dice cuándo cierra', () => {
    const ventana = replyWindowOf(whatsapp, [saliente(30), entrante(23)], false, AHORA);

    assert.equal(ventana.closed, false);
    assert.equal(ventana.reason, null);
    assert.equal(ventana.closesAt, AHORA + HORA);
  });

  test('cuenta la entrante más reciente, no la última del array', () => {
    assert.equal(replyWindowOf(whatsapp, [entrante(1), entrante(30)], false, AHORA).closed, false);
  });

  test('WhatsApp sin ninguna entrante y con el hilo entero: el cliente no escribió nunca', () => {
    const ventana = replyWindowOf(whatsapp, [saliente(3)], false, AHORA);

    assert.equal(ventana.closed, true);
    assert.equal(ventana.reason, 'never');
  });

  test('sin entrantes pero con páginas por cargar: no se sabe, y manda el espejo', () => {
    assert.equal(replyWindowOf(whatsapp, [saliente(3)], true, AHORA).closed, false);
  });

  test('con el hilo sin cargar, solo el espejo', () => {
    assert.equal(replyWindowOf(whatsapp, null, false, AHORA).closed, false);
    assert.equal(replyWindowOf({ ...whatsapp, canReply: false }, null, false, AHORA).closed, true);
  });

  test('solo cierra: una entrante reciente no reabre lo que Chatwoot cerró', () => {
    const ventana = replyWindowOf({ ...whatsapp, canReply: false }, [entrante(1)], false, AHORA);

    assert.equal(ventana.closed, true);
    assert.equal(ventana.reason, 'flag');
  });

  test('en otros canales el hilo no cuenta: su ventana no es de 24 h, o no tienen', () => {
    const facebook = conversacion({ channel: 'Channel::FacebookPage' });
    const sms = conversacion({ channel: 'Channel::TwilioSms', chatInbox: { channelType: 'SMS' } });

    assert.equal(replyWindowOf(facebook, [entrante(30)], false, AHORA).closed, false);
    assert.equal(replyWindowOf(sms, [], false, AHORA).closed, false);
  });

  test('las salientes, las notas y la actividad no abren nada', () => {
    const ventana = replyWindowOf(
      whatsapp,
      [
        saliente(1),
        mensaje({ id: 'nota', messageType: 'OUTGOING', isPrivate: true, sentAt: hace(1) }),
        mensaje({ id: 'actividad', messageType: 'ACTIVITY', sentAt: hace(1) }),
      ],
      false,
      AHORA,
    );

    assert.equal(ventana.closed, true);
    assert.equal(ventana.reason, 'never');
  });
});

describe('windowNotice', () => {
  const cerrada = (parciales: Partial<ReplyWindow> = {}): ReplyWindow => ({
    closed: true,
    reason: 'flag',
    closesAt: null,
    templatesAvailable: true,
    ...parciales,
  });

  test('en WhatsApp dice qué hacer: `/` para las plantillas', () => {
    assert.equal(
      windowNotice(cerrada(), 6, AHORA),
      'The 24 h window is closed: you can only write with an approved template. Pick one with the button next to Send; when the customer replies, it opens again.',
    );
  });

  test('dice desde cuándo, si el hilo lo sabe', () => {
    const ahora = Date.now();

    assert.match(windowNotice(cerrada({ reason: 'expired', closesAt: ahora - 3 * HORA }), 6, ahora), /^The 24 h window closed 3 h ago:/);
  });

  test('y si el cliente no escribió nunca', () => {
    assert.match(windowNotice(cerrada({ reason: 'never' }), 6, AHORA), /^The customer has not written/);
  });

  test('sin plantillas en la bandeja, quién puede traerlas', () => {
    assert.match(windowNotice(cerrada(), 0, AHORA), /has no approved templates.*«Sync templates»/);
  });

  test('fuera de WhatsApp, esperar', () => {
    assert.match(windowNotice(cerrada({ templatesAvailable: false }), 0, AHORA), /wait for the customer to write/);
  });
});
