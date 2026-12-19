import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mirrorContact } from 'src/logic-functions/handlers/chatwoot-webhook/mirror-contact';
import { mirrorInbox } from 'src/logic-functions/handlers/chatwoot-webhook/mirror-inbox';
import { createUnlessRaced } from 'src/logic-functions/handlers/chatwoot-webhook/mirror-shared';
import { mirrorTeam } from 'src/logic-functions/handlers/chatwoot-webhook/mirror-team';

import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// Los catálogos —bandeja, contacto, equipo— tienen el mismo índice único que la
// conversación y el mensaje, así que tienen que hacer los mismos dos
// movimientos: buscar **incluyendo** las borradas, y releer si el `create`
// choca porque otro evento se adelantó. La revisión de la PR #54 encontró que
// se les había pasado, y con el índice puesto eso tumbaba el webhook entero.

const unicidad = () => {
  throw new Error('duplicate key value violates unique constraint');
};

/** El filtro de la primera consulta menciona `deletedAt` en las dos direcciones. */
const pideBorradas = (client: FakeCoreApiClient) => {
  const filtro = JSON.stringify(client.queries[0]?.args.filter ?? {});

  return filtro.includes('"NULL"') && filtro.includes('"NOT_NULL"');
};

describe('mirrorInbox — con índice único y borrado en suave', () => {
  test('busca incluyendo las borradas, y una borrada se respeta: ni se toca ni se recrea', async () => {
    const client = new FakeCoreApiClient({
      chatInboxes: connection([{ id: 'inbox-1', deletedAt: '2026-09-09T00:00:00.000Z', name: 'Vieja', channelType: null }]),
    });

    const id = await mirrorInbox(client.asClient(), { id: 7, name: 'Vieja' }, 'Channel::Telegram');

    assert.equal(id, null);
    assert.ok(pideBorradas(client), 'la consulta pide también las borradas');
    assert.equal(client.mutations.length, 0);
  });

  test('si otro evento la creó entre la consulta y la inserción, se relee y se usa esa', async () => {
    let consultas = 0;
    const client = new FakeCoreApiClient({
      chatInboxes: () => {
        consultas += 1;

        return connection(consultas === 1 ? [] : [{ id: 'inbox-de-la-otra', deletedAt: null, name: 'Nueva', channelType: null }]);
      },
      createChatInbox: unicidad,
    });

    const id = await mirrorInbox(client.asClient(), { id: 7, name: 'Nueva' }, undefined);

    assert.equal(id, 'inbox-de-la-otra');
    assert.equal(client.mutationsNamed('createChatInbox').length, 1);
    assert.equal(client.mutationsNamed('updateChatInbox').length, 0);
  });

  test('una que existe y no cambió no escribe', async () => {
    const client = new FakeCoreApiClient({
      chatInboxes: connection([{ id: 'inbox-1', deletedAt: null, name: 'Igual', channelType: 'TELEGRAM' }]),
    });

    assert.equal(await mirrorInbox(client.asClient(), { id: 7, name: 'Igual' }, 'Channel::Telegram'), 'inbox-1');
    assert.equal(client.mutations.length, 0);
  });
});

describe('mirrorTeam — lo mismo', () => {
  test('un equipo borrado en el CRM devuelve null sin escribir', async () => {
    const client = new FakeCoreApiClient({
      chatTeams: connection([{ id: 'team-1', deletedAt: '2026-09-09T00:00:00.000Z', name: 'Soporte' }]),
    });

    assert.equal(await mirrorTeam(client.asClient(), { id: 3, name: 'Soporte' }), null);
    assert.ok(pideBorradas(client));
    assert.equal(client.mutations.length, 0);
  });

  test('la carrera al crear se relee', async () => {
    let consultas = 0;
    const client = new FakeCoreApiClient({
      chatTeams: () => {
        consultas += 1;

        return connection(consultas === 1 ? [] : [{ id: 'team-de-la-otra', deletedAt: null, name: 'Soporte' }]);
      },
      createChatTeam: unicidad,
    });

    assert.equal(await mirrorTeam(client.asClient(), { id: 3, name: 'Soporte' }), 'team-de-la-otra');
  });

  test('y si lo que hay tras la carrera está borrado, null', async () => {
    let consultas = 0;
    const client = new FakeCoreApiClient({
      chatTeams: () => {
        consultas += 1;

        return connection(consultas === 1 ? [] : [{ id: 'team-1', deletedAt: '2026-09-09T00:00:00.000Z', name: 'Soporte' }]);
      },
      createChatTeam: unicidad,
    });

    assert.equal(await mirrorTeam(client.asClient(), { id: 3, name: 'Soporte' }), null);
  });
});

describe('mirrorContact — lo mismo, y conserva el enlace a persona de la fila que ganó', () => {
  test('un contacto borrado en el CRM devuelve null sin escribir', async () => {
    const client = new FakeCoreApiClient({
      chatContacts: connection([{ id: 'contact-1', deletedAt: '2026-09-09T00:00:00.000Z', name: 'Ana', email: null, phone: null, personId: null }]),
    });

    assert.equal(await mirrorContact(client.asClient(), { id: 11, name: 'Ana' }), null);
    assert.ok(pideBorradas(client));
    assert.equal(client.mutations.length, 0);
  });

  test('la carrera al crear se relee, con el personId que ya tenga esa fila', async () => {
    let consultas = 0;
    const client = new FakeCoreApiClient({
      chatContacts: () => {
        consultas += 1;

        return connection(
          consultas === 1
            ? []
            : [{ id: 'contact-de-la-otra', deletedAt: null, name: 'Ana', email: null, phone: null, personId: 'person-9' }],
        );
      },
      createChatContact: unicidad,
    });

    const salida = await mirrorContact(client.asClient(), { id: 11, name: 'Ana' });

    assert.deepEqual(salida, { chatContactId: 'contact-de-la-otra', personId: 'person-9' });
    assert.equal(client.mutationsNamed('updateChatContact').length, 0);
  });
});

describe('createUnlessRaced', () => {
  test('un error que no es de unicidad se propaga tal cual', async () => {
    await assert.rejects(
      createUnlessRaced(
        async () => {
          throw new Error('network down');
        },
        async () => 'no debería llegar',
      ),
      /network down/,
    );
  });

  test('sin error, devuelve lo creado y no relee', async () => {
    let releido = false;

    const salida = await createUnlessRaced(
      async () => 'creado',
      async () => {
        releido = true;

        return 'releído';
      },
    );

    assert.equal(salida, 'creado');
    assert.equal(releido, false);
  });
});
