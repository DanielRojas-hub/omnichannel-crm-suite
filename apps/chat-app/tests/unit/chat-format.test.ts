import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  assigneeIdOf,
  canQuote,
  channelLabel,
  channelOf,
  contextLabel,
  maxMessageLength,
  isBot,
  previewText,
  quoteAuthor,
  quoteIsInboxOnly,
  quoteOf,
  quoteText,
  slaAtRisk,
  waitingIsNotable,
} from 'src/ui/chat-format';

import { mensaje } from './fixtures.ts';

// Se prueba lo que ya ha fallado alguna vez, no todo lo que hay aquí. Las que
// dan formato a fechas dependen del locale del proceso y probarlas sería probar
// Intl.

describe('channelLabel — el nombre de clase de Ruby traducido', () => {
  test('quita el prefijo y traduce', () => {
    assert.equal(channelLabel('Channel::Whatsapp'), 'WhatsApp');
    assert.equal(channelLabel('Channel::FacebookPage'), 'Facebook');
  });

  test('Twilio se lee SMS, que es el caso mayoritario (ver #31)', () => {
    assert.equal(channelLabel('Channel::TwilioSms'), 'SMS');
  });

  test('un canal desconocido enseña su nombre, no un hueco', () => {
    assert.equal(channelLabel('Channel::LoQueSea'), 'LoQueSea');
  });

  test('sin canal lo dice', () => {
    assert.equal(channelLabel(null), 'No channel');
  });
});

describe('contextLabel — canal y bandeja sin repetirse', () => {
  test('no dice «Telegram · Telegram»', () => {
    assert.equal(contextLabel('Channel::Telegram', 'Telegram', true), 'Telegram');
  });

  test('y compara sin distinguir mayúsculas', () => {
    assert.equal(contextLabel('Channel::Telegram', 'telegram', true), 'Telegram');
  });

  test('cuando la bandeja añade algo, se pone', () => {
    assert.equal(
      contextLabel('Channel::TwilioSms', 'WhatsApp Twilio', true),
      'SMS · WhatsApp Twilio',
    );
  });

  test('con una sola bandeja, su nombre no ayuda a elegir y no sale', () => {
    assert.equal(contextLabel('Channel::TwilioSms', 'WhatsApp Twilio', false), 'SMS');
  });

  test('nunca abre con el separador colgando', () => {
    // El fallo que tuvo la fila en #30: `· SMS · WhatsApp Twilio`.
    for (const salida of [
      contextLabel(null, null, true),
      contextLabel(null, 'Telegram', true),
      contextLabel('Channel::Telegram', null, true),
    ]) {
      assert.ok(!salida.startsWith('·'), `abre con separador: ${salida}`);
      assert.ok(!salida.endsWith('·'), `cierra con separador: ${salida}`);
    }
  });
});

describe('isBot — el tipo viene en minúsculas, no como clase de Ruby', () => {
  test('reconoce los dos que Chatwoot manda', () => {
    assert.equal(isBot(mensaje({ senderType: 'agent_bot' })), true);
    assert.equal(isBot(mensaje({ senderType: 'captain_assistant' })), true);
  });

  test('una persona no es un bot', () => {
    assert.equal(isBot(mensaje({ senderType: 'user' })), false);
    assert.equal(isBot(mensaje({ senderType: 'contact' })), false);
  });

  test('«AgentBot» es el nombre de la COLUMNA de Chatwoot, no lo que manda', () => {
    // Comparar contra esto compila igual de bien y no casa nunca.
    assert.equal(isBot(mensaje({ senderType: 'AgentBot' })), false);
  });

  test('sin tipo no se afirma nada', () => {
    assert.equal(isBot(mensaje({ senderType: null })), false);
  });
});

describe('quoteAuthor — y el caso en que no hay autor', () => {
  test('con nombre, el nombre', () => {
    assert.equal(quoteAuthor(mensaje({ senderName: 'Ana' })), 'Ana');
  });

  test('sin nombre, lo que sí se puede afirmar', () => {
    assert.equal(quoteAuthor(mensaje({ senderName: null })), 'Agent');
    assert.equal(
      quoteAuthor(mensaje({ senderName: null, messageType: 'INCOMING' })),
      'Customer',
    );
  });

  test('una actividad no la escribió nadie, y no se le inventa autor', () => {
    // `isOutgoing` no reconoce ACTIVITY, así que la caída por defecto la
    // firmaba como «Cliente». Se vio citando una de verdad.
    assert.equal(quoteAuthor(mensaje({ messageType: 'ACTIVITY', senderName: null })), '');
  });
});

describe('quoteText — la cita cabe en un vistazo', () => {
  test('aplana los saltos de línea', () => {
    const largo = mensaje({ content: 'una\n\nlínea\ny otra' });

    assert.equal(quoteText(largo), 'una línea y otra');
  });

  test('recorta y lo señala', () => {
    const salida = quoteText(mensaje({ content: 'x'.repeat(200) }));

    assert.ok(salida.length < 200);
    assert.ok(salida.endsWith('…'));
  });

  test('un mensaje sin texto cita lo que sea que lleve', () => {
    assert.equal(quoteText(mensaje({ content: '' })), 'Attachment');
    assert.equal(quoteText(mensaje({ content: '', isDeleted: true })), 'Deleted message');
  });
});

describe('previewText — la línea que decide qué conversación abrir', () => {
  test('un borrado lo dice antes que nada', () => {
    assert.equal(previewText(mensaje({ content: 'algo', isDeleted: true })), 'Deleted message');
  });

  test('un correo sin cuerpo de texto plano no se ve vacío', () => {
    assert.equal(
      previewText(mensaje({ content: '', contentType: 'INCOMING_EMAIL' })),
      'Email',
    );
  });

  test('sin mensaje, lo dice', () => {
    assert.equal(previewText(undefined), 'No messages');
  });
});

describe('slaAtRisk — solo se pinta lo que cambia una decisión', () => {
  test('a tiempo no se pinta: lo llevarían todas las filas', () => {
    assert.equal(slaAtRisk('ON_TIME'), false);
    assert.equal(slaAtRisk(null), false);
  });

  test('en riesgo sí', () => {
    assert.equal(slaAtRisk('DUE_SOON'), true);
    assert.equal(slaAtRisk('BREACHED'), true);
    assert.equal(slaAtRisk('BREACHED', 'OPEN'), true);
    assert.equal(slaAtRisk('DUE_SOON', 'PENDING'), true);
  });

  test('en una resuelta nunca, aunque su semáforo no se haya apagado todavía (#132)', () => {
    assert.equal(slaAtRisk('BREACHED', 'RESOLVED'), false);
    assert.equal(slaAtRisk('DUE_SOON', 'resolved'), false);
  });
});

describe('waitingIsNotable — el umbral de la espera', () => {
  const haceHoras = (horas: number) =>
    new Date(Date.now() - horas * 60 * 60 * 1000).toISOString();

  test('una espera corta no es información, es ruido de fondo', () => {
    assert.equal(waitingIsNotable(haceHoras(0.5)), false);
  });

  test('a partir de una hora sí', () => {
    assert.equal(waitingIsNotable(haceHoras(1.5)), true);
  });

  test('sin espera, nada que decir', () => {
    assert.equal(waitingIsNotable(null), false);
  });
});

describe('channelOf — el canal efectivo sale de la bandeja, y si no hay, del crudo normalizado (#31)', () => {
  test('una conversación Twilio con bandeja de WhatsApp se lee como WhatsApp', () => {
    const canal = channelOf({ channel: 'Channel::TwilioSms', chatInbox: { channelType: 'WHATSAPP' } });

    assert.equal(canal, 'WHATSAPP');
    assert.equal(channelLabel(canal), 'WhatsApp');
    assert.equal(maxMessageLength(canal), 4096);
  });

  test('sin bandeja enlazada, el crudo pasa por el mismo normalizador que el espejo', () => {
    assert.equal(channelOf({ channel: 'Channel::TwilioSms', chatInbox: null }), 'SMS');
    assert.equal(channelOf({ channel: 'Channel::Whatsapp' }), 'WHATSAPP');
    assert.equal(maxMessageLength(channelOf({ channel: 'Channel::TwilioSms' })), 320);
  });

  test('sin canal por ningún lado, sigue siendo «No channel» y el tope por defecto', () => {
    const canal = channelOf({ channel: null, chatInbox: null });

    assert.equal(canal, null);
    assert.equal(channelLabel(canal), 'No channel');
    assert.equal(maxMessageLength(canal), 10000);
  });

  test('la bandeja manda aunque contradiga al crudo, y los valores normalizados tienen etiqueta', () => {
    assert.equal(channelOf({ channel: 'Channel::Whatsapp', chatInbox: { channelType: 'SMS' } }), 'SMS');
    assert.equal(channelLabel('WEB_WIDGET'), 'Web');
    assert.equal(channelLabel('OTHER'), 'Other');
    assert.equal(contextLabel('WHATSAPP', 'WhatsApp Twilio', true), 'WhatsApp · WhatsApp Twilio');
  });
});

describe('assigneeIdOf — el selector de asignación resuelve el nombre del espejo contra el catálogo (#16)', () => {
  const agentes = [
    { id: 7, name: 'Ana Pérez' },
    { id: 9, name: 'Luis Gómez' },
  ];

  test('encuentra al agente por nombre, tolerando espacios alrededor', () => {
    assert.equal(assigneeIdOf({ assigneeName: 'Luis Gómez' }, agentes), 9);
    assert.equal(assigneeIdOf({ assigneeName: '  Ana Pérez ' }, agentes), 7);
  });

  test('sin asignado, o con un nombre que ya no está en la cuenta, devuelve null', () => {
    assert.equal(assigneeIdOf({ assigneeName: null }, agentes), null);
    assert.equal(assigneeIdOf({ assigneeName: '' }, agentes), null);
    assert.equal(assigneeIdOf({ assigneeName: 'Alguien Que Se Fue' }, agentes), null);
  });
});

// #293: qué se puede citar al responder, y dónde se queda la cita.
describe('canQuote', () => {
  test('un mensaje de verdad, ya en Chatwoot', () => {
    assert.equal(canQuote(mensaje({ chatwootMessageId: 41 })), true);
  });

  test('ni sin id, ni una actividad, ni uno borrado, ni uno que aún se está enviando', () => {
    assert.equal(canQuote(mensaje({ chatwootMessageId: null })), false);
    assert.equal(canQuote(mensaje({ chatwootMessageId: 41, messageType: 'ACTIVITY' })), false);
    assert.equal(canQuote(mensaje({ chatwootMessageId: 41, isDeleted: true })), false);
    assert.equal(canQuote(mensaje({ chatwootMessageId: 41, localState: 'sending' })), false);
  });
});

describe('quoteOf', () => {
  test('lo que el composer guarda: el id, quién, qué y si era una nota', () => {
    const cita = quoteOf(mensaje({ chatwootMessageId: 41, content: 'Hola,\n¿cuánto cuesta?', isPrivate: true }));

    assert.equal(cita.chatwootMessageId, 41);
    assert.equal(cita.text, 'Hola, ¿cuánto cuesta?');
    assert.equal(cita.isPrivate, true);
  });
});

describe('quoteIsInboxOnly', () => {
  test('Twilio no la entrega; Telegram y WhatsApp Cloud sí', () => {
    assert.equal(quoteIsInboxOnly({ channel: 'Channel::TwilioSms' }), true);
    assert.equal(quoteIsInboxOnly({ channel: 'Channel::Telegram' }), false);
    assert.equal(quoteIsInboxOnly({ channel: 'Channel::Whatsapp' }), false);
    assert.equal(quoteIsInboxOnly({ channel: null }), false);
  });
});
