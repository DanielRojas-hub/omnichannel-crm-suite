import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import cannedResponse from 'src/objects/chat-canned-response.object';
import contact from 'src/objects/chat-contact.object';
import conversation from 'src/objects/chat-conversation.object';
import message from 'src/objects/chat-message.object';
import whatsappTemplate from 'src/objects/chat-whatsapp-template.object';

// QUÉ DEJA HUELLA EN EL TIMELINE, Y QUÉ SE ENCUENTRA DESDE ⌘K (#140)
//
// `isAuditLogged: false` saca un campo del timeline del registro. Todo lo que
// escribe el espejo deja entrada, y la sincronización tapaba la historia (353
// entradas medidas en cuatro conversaciones). Esta prueba fija la lista para
// que cambiarla sea una decisión y no un efecto secundario: un campo nuevo de
// sincronización tiene que añadirse aquí, y uno de historia no puede salir sin
// que falle.
//
// `isSearchable: true` añade el campo a la búsqueda de ⌘K; sin él, solo es
// buscable el campo que identifica el registro.

type FieldConfig = {
  name: string;
  type: string;
  isAuditLogged?: boolean;
  isSearchable?: boolean;
};

const fieldsOf = (definition: unknown): FieldConfig[] =>
  ((definition as { config: { fields?: FieldConfig[] } }).config.fields ?? []);

const notAudited = (definition: unknown): string[] =>
  fieldsOf(definition)
    .filter((field) => field.isAuditLogged === false)
    .map((field) => field.name)
    .sort();

const byName = (definition: unknown, name: string): FieldConfig => {
  const field = fieldsOf(definition).find((row) => row.name === name);

  assert.ok(field, `no existe el campo ${name}`);

  return field;
};

describe('campos que no dejan entrada en el timeline', () => {
  test('conversación: la sincronización y lo derivado', () => {
    assert.deepEqual(notAudited(conversation), [
      'additionalAttributes',
      'agentLastSeenAt',
      'assigneeName',
      'canReply',
      'contactName',
      'customAttributes',
      'firstReplyAt',
      'inboxName',
      'isLive',
      'lastMessageAt',
      'lastMessageChatwootId',
      'lastMessageIsOutgoing',
      'lastMessagePreview',
      'slaDueAt',
      'slaState',
      'statusChangedAt',
      'suggestedLabels',
      'unreadCount',
      'waitingSince',
    ]);
  });

  test('conversación: lo que cuenta la historia sigue auditado', () => {
    for (const name of [
      'status',
      'priority',
      'labels',
      'snoozedUntil',
      'title',
      'aiSummary',
      'assigneeMember',
      'chatTeam',
      'chatInbox',
    ]) {
      assert.notEqual(byName(conversation, name).isAuditLogged, false, `${name} tiene que seguir en el timeline`);
    }
  });

  test('mensaje: estado de entrega y datos del proveedor', () => {
    assert.deepEqual(notAudited(message), ['contentAttributes', 'deliveryStatus', 'externalError', 'sourceId']);
  });

  test('contacto: la marca de vida y los atributos de Chatwoot', () => {
    assert.deepEqual(notAudited(contact), ['additionalAttributes', 'customAttributes', 'isLive']);
  });

  test('respuestas rápidas y plantillas: las marcas de sincronización', () => {
    assert.deepEqual(notAudited(cannedResponse), ['chatwootCannedResponseId', 'lastSyncedAt', 'syncError']);
    assert.deepEqual(notAudited(whatsappTemplate), ['lastSyncedAt']);
  });
});

describe('búsqueda de ⌘K', () => {
  test('un contacto de canal se encuentra por email, teléfono e identificador', () => {
    for (const name of ['email', 'phone', 'identifier']) {
      const field = byName(contact, name);

      assert.equal(field.isSearchable, true, `${name} tiene que ser buscable`);
      // Twenty solo admite la búsqueda en ciertos tipos; TEXT es uno.
      assert.equal(field.type, 'TEXT', `${name} tiene que seguir siendo TEXT para ser buscable`);
    }
  });
});
