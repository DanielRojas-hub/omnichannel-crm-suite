import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { NO_READER, assignedNotice, readerOf, slaNotice, when } from 'src/logic-functions/handlers/chatwoot/notice-texts';

// #236: el aviso decía «El plazo de respuesta vencía el 2026-09-24T18:15:19.000Z»:
// siempre en español, en UTC y en pasado, también antes de vencer.

const DUE = '2026-09-24T18:15:19.000Z';

describe('quien lee el aviso', () => {
  test('su idioma y su zona; «system» es la del navegador, que el servidor no conoce', () => {
    assert.deepEqual(readerOf({ locale: 'en', timeZone: 'Europe/Madrid' }), { spanish: false, timeZone: 'Europe/Madrid' });
    assert.deepEqual(readerOf({ locale: 'es-ES', timeZone: 'system' }), { spanish: true, timeZone: 'America/Caracas' });
    assert.deepEqual(readerOf({ locale: null, timeZone: 'No/Existe' }), { spanish: true, timeZone: 'America/Caracas' });
    assert.deepEqual(readerOf(null), NO_READER);
  });

  test('la hora, en su zona y a su manera', () => {
    assert.match(when(DUE, NO_READER), /24 sept 2026.*14:15/);
    assert.match(when(DUE, { spanish: false, timeZone: 'Europe/Madrid' }), /Sep 24, 2026.*8:15/);
  });
});

describe('los avisos', () => {
  test('SLA: vencido en pasado, a punto en presente, y en inglés para quien lee inglés', () => {
    const vencido = slaNotice(NO_READER, { breached: true, title: 'Ana Pérez', conversationId: 'conv-12345678', dueAt: DUE });
    const aPunto = slaNotice(NO_READER, { breached: false, title: 'Ana Pérez', conversationId: 'conv-12345678', dueAt: DUE });
    const english = slaNotice({ spanish: false, timeZone: 'UTC' }, { breached: false, title: null, conversationId: 'conv-12345678', dueAt: DUE });

    assert.equal(vencido.title, 'SLA vencido: Ana Pérez');
    assert.match(vencido.body, /^El plazo de respuesta venció el 24 sept 2026/);
    assert.equal(aPunto.title, 'SLA a punto de vencer: Ana Pérez');
    assert.match(aPunto.body, /^El plazo de respuesta vence el /);
    assert.equal(english.title, 'SLA due soon: conversation conv-123');
    assert.match(english.body, /^The reply is due Sep 24, 2026, 6:15/);
    assert.doesNotMatch(vencido.body + aPunto.body + english.body, /T\d\d:\d\d:\d\d/, 'no ISO timestamp');
    assert.equal(slaNotice(NO_READER, { breached: true, title: 'x', conversationId: 'c', dueAt: null }).body, '');
  });

  test('asignada, en el idioma de quien la recibe', () => {
    assert.deepEqual(assignedNotice(NO_READER, { assigneeName: 'Luis', title: 'Ana Pérez' }), { title: 'Asignada a Luis: Ana Pérez', body: '' });
    assert.deepEqual(assignedNotice({ spanish: false, timeZone: 'UTC' }, { assigneeName: 'Luis', title: null }), {
      title: 'Assigned to Luis: conversation',
      body: '',
    });
  });
});
