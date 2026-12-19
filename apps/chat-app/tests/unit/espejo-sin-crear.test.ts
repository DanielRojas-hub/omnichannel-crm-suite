import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import attachment from 'src/objects/chat-attachment.object';
import cannedResponse from 'src/objects/chat-canned-response.object';
import contact from 'src/objects/chat-contact.object';
import conversation from 'src/objects/chat-conversation.object';
import inbox from 'src/objects/chat-inbox.object';
import knowledgeArticle from 'src/objects/chat-knowledge-article.object';
import label from 'src/objects/chat-label.object';
import message from 'src/objects/chat-message.object';
import notification from 'src/objects/chat-notification.object';
import team from 'src/objects/chat-team.object';
import whatsappTemplate from 'src/objects/chat-whatsapp-template.object';

// QUÉ SE PUEDE CREAR A MANO DESDE TWENTY (#234)
//
// Los espejos los llena solo la sincronización con Chatwoot: una bandeja o una
// etiqueta creada con «+ Nuevo» en Twenty no existe en Chatwoot, y el agente la
// tomaba por buena. `isUICreatable: false` quita el botón, la fila de añadir y
// el «Crear» de ⌘K para todos, admin incluido. Es la interfaz, no un cerrojo
// del servidor: por la API se sigue pudiendo, y los campos editables (la marca
// de una bandeja) siguen editables.
//
// Lo que sí nace en Twenty sigue creable: las respuestas rápidas y los
// artículos de ayuda. Esta prueba fija la lista para que cambiarla sea una
// decisión.

const creatable = (definition: unknown): boolean =>
  (definition as { config: { isUICreatable?: boolean } }).config.isUICreatable !== false;

describe('objetos de Chat que no se crean desde la interfaz', () => {
  test('los espejos de Chatwoot, sin «+ Nuevo»', () => {
    const mirrors = { attachment, contact, conversation, inbox, label, message, notification, team, whatsappTemplate };

    for (const [name, definition] of Object.entries(mirrors)) {
      assert.equal(creatable(definition), false, `${name} se podría crear a mano`);
    }
  });

  test('lo que nace en Twenty sigue siendo creable', () => {
    assert.equal(creatable(cannedResponse), true, 'las respuestas rápidas se crean desde Twenty');
    assert.equal(creatable(knowledgeArticle), true, 'los artículos de ayuda se escriben en Twenty');
  });
});
