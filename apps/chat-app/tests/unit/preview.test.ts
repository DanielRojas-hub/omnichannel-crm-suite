import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { previewOf } from 'src/logic-functions/handlers/chatwoot-webhook/preview';
import type { ChatwootWebhookEvent } from 'src/logic-functions/handlers/chatwoot-webhook/types';

// La línea que decide qué conversación abrir. #34 es sobre esta función y no
// tenía ni una prueba.

const mensaje = (parciales: Partial<ChatwootWebhookEvent> = {}): ChatwootWebhookEvent => ({
  event: 'message_created',
  id: 73,
  message_type: 'incoming',
  content: 'hola',
  ...parciales,
});

describe('previewOf', () => {
  test('un mensaje sin id no puede ser la vista previa de nada', () => {
    assert.equal(previewOf(mensaje({ id: undefined })), null);
  });

  test('una actividad del sistema no es algo que nadie haya dicho', () => {
    assert.equal(previewOf(mensaje({ message_type: 'activity', content: 'Ana resolvió' })), null);
  });

  test('el texto, con los espacios aplanados', () => {
    assert.deepEqual(previewOf(mensaje({ content: '  hola\n\n  qué  tal ' })), {
      text: 'hola qué tal',
      isOutgoing: false,
      chatwootMessageId: 73,
    });
  });

  test('recortado a 140 con puntos suspensivos', () => {
    const salida = previewOf(mensaje({ content: 'x'.repeat(200) }));

    assert.equal(salida?.text.length, 140);
    assert.ok(salida?.text.endsWith('…'));
  });

  test('saliente y plantilla llevan el «Tú:»', () => {
    assert.equal(previewOf(mensaje({ message_type: 'outgoing' }))?.isOutgoing, true);
    assert.equal(previewOf(mensaje({ message_type: 'template' }))?.isOutgoing, true);
  });

  test('un borrado lo dice antes que nada, aunque tenga texto', () => {
    assert.equal(
      previewOf(mensaje({ content: 'lo que decía', content_attributes: { deleted: true } }))?.text,
      'Deleted message',
    );
  });

  test('un adjunto sin texto se describe por su tipo', () => {
    assert.equal(
      previewOf(mensaje({ content: '', attachments: [{ id: 1, file_type: 'audio' }] }))?.text,
      'Voice note',
    );
    assert.equal(
      previewOf(mensaje({ content: '', attachments: [{ id: 1, file_type: 'image' }] }))?.text,
      'Image',
    );
  });

  test('un tipo de adjunto desconocido cae al título, y sin título a «Attachment»', () => {
    assert.equal(
      previewOf(
        mensaje({ content: '', attachments: [{ id: 1, file_type: 'holograma', fallback_title: 'el título' }] }),
      )?.text,
      'el título',
    );
    assert.equal(
      previewOf(mensaje({ content: '', attachments: [{ id: 1, file_type: 'holograma' }] }))?.text,
      'Attachment',
    );
  });

  test('un correo entrante sin cuerpo de texto plano no se ve vacío', () => {
    assert.equal(
      previewOf(mensaje({ content: '', content_type: 'incoming_email' }))?.text,
      'Email',
    );
  });

  test('y si no hay nada de nada, lo dice, marcado como relleno', () => {
    const salida = previewOf(mensaje({ content: undefined }));

    assert.equal(salida?.text, 'No content');
    assert.equal(salida?.isPlaceholder, true);
  });

  test('lo que sí describe el mensaje no es relleno: adjunto, correo y borrado', () => {
    assert.equal(
      previewOf(mensaje({ content: '', attachments: [{ id: 1, file_type: 'audio' }] }))?.isPlaceholder,
      undefined,
    );
    assert.equal(previewOf(mensaje({ content: '', content_type: 'incoming_email' }))?.isPlaceholder, undefined);
    assert.equal(previewOf(mensaje({ content_attributes: { deleted: true } }))?.isPlaceholder, undefined);
  });
});
