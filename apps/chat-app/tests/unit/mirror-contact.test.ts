import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mirrorContact } from 'src/logic-functions/handlers/chatwoot-webhook/mirror-contact';
import type { ChatwootContact } from 'src/logic-functions/handlers/chatwoot-webhook/types';

import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// #111: un barrido sin cambios reescribía todos los contactos del listado,
// porque identificador y atributos entraban en la actualización sin compararse.

/** La fila tal como la devuelve la API de Twenty: los nulos de TEXT ya vienen como ''. */
const fila = (parciales: Record<string, unknown> = {}) => ({
  id: 'contact-1',
  deletedAt: null,
  name: 'Ana',
  email: '',
  phone: '',
  identifier: '@ana',
  customAttributes: { plan: 'premium', canal: 'telegram' },
  additionalAttributes: {},
  isLive: true,
  personId: 'person-1',
  ...parciales,
});

const contacto = (parciales: Partial<ChatwootContact> = {}): ChatwootContact =>
  ({
    id: 9,
    name: 'Ana',
    email: null,
    phone_number: null,
    identifier: '@ana',
    // Las mismas claves, en otro orden: es lo que devuelve `jsonb`.
    custom_attributes: { canal: 'telegram', plan: 'premium' },
    additional_attributes: {},
    ...parciales,
  }) as ChatwootContact;

describe('mirrorContact — escribir solo lo que cambió (#111)', () => {
  test('un contacto que no cambió no se reescribe', async () => {
    const client = new FakeCoreApiClient({ chatContacts: connection([fila()]) });

    const result = await mirrorContact(client.asClient(), contacto());

    assert.deepEqual(result, { chatContactId: 'contact-1', personId: 'person-1' });
    assert.equal(client.mutationsNamed('updateChatContact').length, 0);
  });

  test('un identificador que sí cambió viaja solo', async () => {
    const client = new FakeCoreApiClient({ chatContacts: connection([fila()]) });

    await mirrorContact(client.asClient(), contacto({ identifier: '@ana_nueva' }));

    assert.deepEqual(client.mutationsNamed('updateChatContact')[0]?.args, {
      id: 'contact-1',
      data: { identifier: '@ana_nueva' },
    });
  });

  test('un evento del contacto cura una marca de «ya no está» puesta de más (#63)', async () => {
    const client = new FakeCoreApiClient({ chatContacts: connection([fila({ isLive: false })]) });

    await mirrorContact(client.asClient(), contacto());

    assert.deepEqual(client.mutationsNamed('updateChatContact')[0]?.args, {
      id: 'contact-1',
      data: { isLive: true },
    });
  });

  test('un atributo que cambió de valor sí se escribe', async () => {
    const client = new FakeCoreApiClient({ chatContacts: connection([fila()]) });

    await mirrorContact(client.asClient(), contacto({ custom_attributes: { canal: 'telegram', plan: 'básico' } }));

    const [actualizacion] = client.mutationsNamed('updateChatContact');

    assert.deepEqual(Object.keys((actualizacion?.args.data as object) ?? {}), ['customAttributes']);
  });
});
