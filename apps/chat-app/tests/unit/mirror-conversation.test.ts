import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  CONVERSATION_DELETED,
  mirrorConversation,
} from 'src/logic-functions/handlers/chatwoot-webhook/mirror-conversation';
import { previewOf } from 'src/logic-functions/handlers/chatwoot-webhook/preview';
import type {
  ChatwootConversation,
  ChatwootWebhookEvent,
} from 'src/logic-functions/handlers/chatwoot-webhook/types';

import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// La regla central del espejo es «escribir solo lo presente», y hasta ahora
// solo se comprobaba a mano contra la instancia. Estas pruebas la fijan con un
// cliente falso, empezando por el caso de #43: un evento de conversación no
// puede mover la fecha del último mensaje.

/** Una fila del espejo tal como la devuelve la consulta de `mirrorConversation`. */
const fila = (parciales: Record<string, unknown> = {}) => ({
  id: 'conv-1',
  chatwootConversationId: 4,
  personId: 'person-1',
  companyId: 'company-1',
  title: 'Ana · Telegram',
  channel: 'Channel::Telegram',
  inboxName: 'Telegram',
  status: 'OPEN',
  contactName: 'Ana',
  assigneeName: null,
  assigneeMemberId: null,
  lastMessageAt: '2026-09-08T10:00:00.000Z',
  displayId: 4,
  priority: null,
  labels: [],
  snoozedUntil: null,
  unreadCount: 0,
  firstReplyAt: null,
  waitingSince: null,
  agentLastSeenAt: null,
  slaState: null,
  slaDueAt: null,
  canReply: true,
  isLive: true,
  lastMessagePreview: 'hola',
  lastMessageIsOutgoing: false,
  lastMessageChatwootId: 72,
  customAttributes: null,
  additionalAttributes: null,
  chatInboxId: 'inbox-1',
  chatTeamId: null,
  chatContactId: 'contact-1',
  ...parciales,
});

/** Lo que la conversación ya tiene alrededor: bandeja y contacto espejados. */
const alrededor = (conversacion: Record<string, unknown> | null) => ({
  chatInboxes: connection([{ id: 'inbox-1', name: 'Telegram', channelType: 'TELEGRAM' }]),
  chatContacts: connection([
    { id: 'contact-1', name: 'Ana', email: null, phone: null, isLive: true, personId: 'person-1' },
  ]),
  chatConversations: connection(conversacion ? [conversacion] : []),
  person: { companyId: 'company-1' },
});

const remitente = { id: 9, name: 'Ana' };

/** Un evento de conversación: el payload ES la conversación, y `created_at` es su creación. */
const eventoDeConversacion = (
  parciales: Partial<ChatwootWebhookEvent & ChatwootConversation> = {},
): ChatwootWebhookEvent & ChatwootConversation => ({
  event: 'conversation_updated',
  id: 4,
  inbox_id: 1,
  status: 'open',
  // 2026-09-05T00:00:00Z: tres días antes del último mensaje de la fila.
  created_at: 1788566400,
  last_activity_at: 1788912000,
  meta: { sender: remitente },
  ...parciales,
});

/** Un evento de mensaje: el payload ES el mensaje, con la conversación anidada. */
const eventoDeMensaje = (
  id: number,
  createdAt: string,
  parciales: Partial<ChatwootWebhookEvent> = {},
): ChatwootWebhookEvent => ({
  event: 'message_created',
  id,
  content: `mensaje ${id}`,
  message_type: 'incoming',
  created_at: createdAt,
  conversation: { id: 4, inbox_id: 1, status: 'open', meta: { sender: remitente } },
  inbox: { id: 1, name: 'Telegram' },
  sender: remitente,
  ...parciales,
});

const datosDe = (client: FakeCoreApiClient, nombre: string) => {
  const [mutacion] = client.mutationsNamed(nombre);

  return mutacion ? (mutacion.args.data as Record<string, unknown>) : null;
};

describe('mirrorConversation — lastMessageAt solo desde el último mensaje (#43)', () => {
  test('un evento de conversación NO retrocede la fecha del último mensaje', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));
    const evento = eventoDeConversacion({ status: 'resolved' });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos, 'el estado cambió, así que tiene que haber una escritura');
    assert.equal(datos.status, 'RESOLVED');
    assert.equal(
      'lastMessageAt' in datos,
      false,
      'escribió lastMessageAt desde la fecha de creación de la conversación',
    );
  });

  test('un evento de conversación que no cambia nada no escribe', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));
    const evento = eventoDeConversacion();

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    assert.equal(client.mutations.length, 0, JSON.stringify(client.mutations));
  });

  test('el mensaje más reciente sí mueve la fecha, junto con la vista previa', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));
    const evento = eventoDeMensaje(73, '2026-09-09T12:00:00.000Z');

    await mirrorConversation(
      client.asClient(),
      null,
      evento,
      evento.conversation as ChatwootConversation,
      evento.inbox,
      previewOf(evento),
    );

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal(datos.lastMessageAt, '2026-09-09T12:00:00.000Z');
    assert.equal(datos.lastMessagePreview, 'mensaje 73');
    assert.equal(datos.lastMessageChatwootId, 73);
  });

  test('un message_updated de un mensaje viejo no retrocede ni la fecha ni la vista previa', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));
    // El 50 es anterior al 72 que la fila ya tiene como último.
    const evento = eventoDeMensaje(50, '2026-09-01T08:00:00.000Z', {
      event: 'message_updated',
    });

    await mirrorConversation(
      client.asClient(),
      null,
      evento,
      evento.conversation as ChatwootConversation,
      evento.inbox,
      previewOf(evento),
    );

    const datos = datosDe(client, 'updateChatConversation');

    if (datos) {
      assert.equal('lastMessageAt' in datos, false, 'retrocedió lastMessageAt');
      assert.equal('lastMessagePreview' in datos, false, 'pisó la vista previa');
    }
  });

  test('un relleno no pisa la vista previa buena del mismo mensaje (#34)', async () => {
    // La fila ya dice «Nota de voz» del 73, y llega un message_updated del 73
    // sin texto y sin `attachments`: el payload no trae el adjunto, el mensaje sí.
    const client = new FakeCoreApiClient(
      alrededor(fila({ lastMessageChatwootId: 73, lastMessagePreview: 'Nota de voz' })),
    );
    const evento = eventoDeMensaje(73, '2026-09-09T12:00:00.000Z', {
      event: 'message_updated',
      content: '',
    });

    await mirrorConversation(
      client.asClient(),
      null,
      evento,
      evento.conversation as ChatwootConversation,
      evento.inbox,
      previewOf(evento),
    );

    const datos = datosDe(client, 'updateChatConversation');

    if (datos) assert.equal('lastMessagePreview' in datos, false, 'la nota de voz pasó a «Sin contenido»');
  });

  test('pero un relleno sí estrena la vista previa de un mensaje más nuevo', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));
    const evento = eventoDeMensaje(80, '2026-09-10T09:00:00.000Z', { content: '' });

    await mirrorConversation(
      client.asClient(),
      null,
      evento,
      evento.conversation as ChatwootConversation,
      evento.inbox,
      previewOf(evento),
    );

    const datos = datosDe(client, 'updateChatConversation');

    assert.equal(datos?.lastMessagePreview, 'No content');
    assert.equal(datos?.lastMessageChatwootId, 80, 'el mensaje nuevo se registra aunque no diga nada');
  });

  test('y el mismo mensaje sí corrige su vista previa con algo que no es relleno', async () => {
    const client = new FakeCoreApiClient(
      alrededor(fila({ lastMessageChatwootId: 73, lastMessagePreview: 'lo que decía' })),
    );
    const evento = eventoDeMensaje(73, '2026-09-09T12:00:00.000Z', {
      event: 'message_updated',
      content_attributes: { deleted: true },
    });

    await mirrorConversation(
      client.asClient(),
      null,
      evento,
      evento.conversation as ChatwootConversation,
      evento.inbox,
      previewOf(evento),
    );

    assert.equal(datosDe(client, 'updateChatConversation')?.lastMessagePreview, 'Deleted message');
  });

  test('una conversación nueva sin mensaje a la vista se ordena por last_activity_at', async () => {
    const client = new FakeCoreApiClient(alrededor(null));
    const evento = eventoDeConversacion({ event: 'conversation_created' });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    const datos = datosDe(client, 'createChatConversation');

    assert.ok(datos, 'no creó la conversación');
    assert.equal(datos.lastMessageAt, new Date(1788912000 * 1000).toISOString());
  });
});

describe('mirrorConversation — escribir solo lo presente', () => {
  test('un evento de conversación sin bandeja no borra canal ni nombre de bandeja', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));
    const evento = eventoDeConversacion({ status: 'pending' });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal('inboxName' in datos, false);
    assert.equal('title' in datos, false, 'el título se reescribe solo con bandeja a la vista');
  });

  test('el asignado sí vuelve a vacío cuando el evento lo trae nulo', async () => {
    const client = new FakeCoreApiClient(
      alrededor(fila({ assigneeName: 'Agente Demo', assigneeMemberId: 'member-1' })),
    );
    const evento = eventoDeConversacion({ meta: { sender: remitente, assignee: null } });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal(datos.assigneeName, null);
    assert.equal(datos.assigneeMemberId, null);
  });

  test('y no se toca cuando el evento no dice nada de él', async () => {
    const client = new FakeCoreApiClient(
      alrededor(fila({ assigneeName: 'Agente Demo', assigneeMemberId: 'member-1' })),
    );
    const evento = eventoDeConversacion({ status: 'pending' });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal('assigneeName' in datos, false);
    assert.equal('assigneeMemberId' in datos, false);
  });

  test('reasignar a la misma persona no crea un aviso', async () => {
    const client = new FakeCoreApiClient(
      alrededor(fila({ assigneeName: 'Agente Demo', assigneeMemberId: 'member-1' })),
    );
    const evento = eventoDeConversacion({
      meta: { sender: remitente, assignee: { id: 3, name: 'Agente Demo' } },
    });

    // Sin contexto de Chatwoot no se resuelve el miembro, y el nombre no cambia.
    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    assert.equal(client.mutationsNamed('createChatNotification').length, 0);
  });
});

describe('mirrorConversation — ni resucitar ni duplicar (#29, #44)', () => {
  test('una fila borrada en el CRM se respeta: no se toca y se dice', async () => {
    const client = new FakeCoreApiClient(
      alrededor(fila({ deletedAt: '2026-09-08T00:00:00.000Z' })),
    );
    const evento = eventoDeConversacion({ status: 'resolved' });

    const salida = await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    assert.equal(salida, CONVERSATION_DELETED);
    assert.equal(client.mutationsNamed('updateChatConversation').length, 0);
    assert.equal(client.mutationsNamed('createChatConversation').length, 0);
  });

  test('la búsqueda incluye las borradas: sin eso el borrado se vería como «no existe»', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));
    const evento = eventoDeConversacion();

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    const consulta = client.queries.find((q) => q.name === 'chatConversations');
    const filtro = JSON.stringify(consulta?.args.filter ?? {});

    assert.ok(filtro.includes('deletedAt'), `el filtro no menciona deletedAt: ${filtro}`);
    assert.ok(filtro.includes('NOT_NULL'), 'y tiene que pedir también las borradas');
  });

  test('si otra ejecución creó la fila entre la consulta y la inserción, se relee y se actualiza', async () => {
    // Primera consulta: no está. Segunda —tras chocar con el índice—: ya está,
    // con la vista previa que puso la otra ejecución.
    let consultas = 0;
    const client = new FakeCoreApiClient({
      ...alrededor(null),
      chatConversations: () => {
        consultas += 1;

        return connection(consultas === 1 ? [] : [fila({ status: 'OPEN', lastMessageChatwootId: 80 })]);
      },
      createChatConversation: () => {
        throw new Error('duplicate key value violates unique constraint "IDX_chatConversation_chatwootConversationId"');
      },
    });
    const evento = eventoDeMensaje(73, '2026-09-09T12:00:00.000Z', {
      conversation: { id: 4, inbox_id: 1, status: 'resolved', meta: { sender: remitente } },
    });

    const salida = await mirrorConversation(
      client.asClient(),
      null,
      evento,
      evento.conversation as ChatwootConversation,
      evento.inbox,
      previewOf(evento),
    );

    assert.equal(salida, 'conv-1', 'devuelve el id de la fila que creó la otra ejecución');
    assert.equal(client.mutationsNamed('createChatConversation').length, 1, 'un solo intento de crear');

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos, 'la segunda vuelta toma el camino de «ya existía»');
    assert.equal(datos.status, 'RESOLVED');
    // El 73 es más viejo que el 80 que ya tenía la fila: la guarda de la vista
    // previa se aplica igual que en un update normal.
    assert.equal('lastMessagePreview' in datos, false, 'retrocedió la vista previa de la otra ejecución');
  });

  test('un error que no es de unicidad se propaga tal cual', async () => {
    const client = new FakeCoreApiClient({
      ...alrededor(null),
      createChatConversation: () => {
        throw new Error('Entity performing the request does not have permission');
      },
    });
    const evento = eventoDeConversacion();

    await assert.rejects(
      mirrorConversation(client.asClient(), null, evento, evento, undefined),
      /permission/,
    );
  });
});

describe('mirrorConversation — statusChangedAt (#50)', () => {
  test('el mismo estado en minúsculas no es un cambio (#72)', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));

    await mirrorConversation(
      client.asClient(),
      null,
      eventoDeConversacion({ status: 'open', priority: 'high' }),
      eventoDeConversacion({ status: 'open', priority: 'high' }),
      undefined,
    );

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal('status' in datos, false, 'reescribió el estado que ya tenía');
    assert.equal('statusChangedAt' in datos, false);
  });

  test('un estado que Chatwoot no tiene no se escribe', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));

    await mirrorConversation(
      client.asClient(),
      null,
      eventoDeConversacion({ status: 'archivada', priority: 'high' }),
      eventoDeConversacion({ status: 'archivada', priority: 'high' }),
      undefined,
    );

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal('status' in datos, false);
  });

  test('un cambio de estado deja escrito cuándo', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));
    const antes = Date.now();

    await mirrorConversation(
      client.asClient(),
      null,
      eventoDeConversacion({ status: 'resolved' }),
      eventoDeConversacion({ status: 'resolved' }),
      undefined,
    );

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal(typeof datos.statusChangedAt, 'string');
    assert.ok(Date.parse(datos.statusChangedAt as string) >= antes - 1000);
  });

  test('un cambio que no es de estado no lo toca', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));

    await mirrorConversation(
      client.asClient(),
      null,
      eventoDeConversacion({ priority: 'high' }),
      eventoDeConversacion({ priority: 'high' }),
      undefined,
    );

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal(datos.priority, 'HIGH');
    assert.equal('statusChangedAt' in datos, false);
  });
});

describe('mirrorConversation — el semáforo de SLA al resolver (#132)', () => {
  const enRojo = { slaState: 'BREACHED', slaDueAt: '2026-09-16T21:00:00.000Z' };

  test('resolver apaga el semáforo en el mismo evento', async () => {
    const client = new FakeCoreApiClient(alrededor(fila(enRojo)));

    await mirrorConversation(
      client.asClient(),
      null,
      eventoDeConversacion({ status: 'resolved' }),
      eventoDeConversacion({ status: 'resolved' }),
      undefined,
    );

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal(datos.status, 'RESOLVED');
    assert.equal(datos.slaState, null);
    assert.equal(datos.slaDueAt, null);
  });

  test('para eso la consulta lee el semáforo: sin él, el nulo nunca se escribiría', async () => {
    let seleccion: Record<string, unknown> | null = null;
    const respuestas = alrededor(fila(enRojo));
    const client = new FakeCoreApiClient({
      ...respuestas,
      chatConversations: (sel: Record<string, unknown>) => {
        seleccion = sel;

        return respuestas.chatConversations;
      },
    });

    await mirrorConversation(
      client.asClient(),
      null,
      eventoDeConversacion({ status: 'resolved' }),
      eventoDeConversacion({ status: 'resolved' }),
      undefined,
    );

    const nodo = ((seleccion as { edges?: { node?: Record<string, unknown> } } | null)?.edges?.node ?? {});

    assert.equal(nodo.slaState, true);
    assert.equal(nodo.slaDueAt, true);
  });

  test('una resuelta ya apagada no lo reescribe', async () => {
    const client = new FakeCoreApiClient(alrededor(fila({ status: 'RESOLVED' })));

    await mirrorConversation(
      client.asClient(),
      null,
      eventoDeConversacion({ status: 'resolved', priority: 'high' }),
      eventoDeConversacion({ status: 'resolved', priority: 'high' }),
      undefined,
    );

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal('slaState' in datos, false);
    assert.equal('slaDueAt' in datos, false);
  });

  test('en una abierta el semáforo es cosa del barrido: el espejo no lo toca', async () => {
    const client = new FakeCoreApiClient(alrededor(fila(enRojo)));

    await mirrorConversation(
      client.asClient(),
      null,
      eventoDeConversacion({ status: 'open', priority: 'high' }),
      eventoDeConversacion({ status: 'open', priority: 'high' }),
      undefined,
    );

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal('slaState' in datos, false);
    assert.equal('slaDueAt' in datos, false);
  });

  test('una conversación que nace resuelta nace sin semáforo', async () => {
    const client = new FakeCoreApiClient(alrededor(null));

    await mirrorConversation(
      client.asClient(),
      null,
      eventoDeConversacion({ status: 'resolved' }),
      eventoDeConversacion({ status: 'resolved' }),
      undefined,
    );

    const datos = datosDe(client, 'createChatConversation');

    assert.ok(datos);
    assert.equal(datos.slaState, null);
    assert.equal(datos.slaDueAt, null);
  });
});

describe('mirrorConversation — la ventana de respuesta', () => {
  // Es la única vía por la que la ventana vuelve a abrirse en el espejo: el
  // mensaje del cliente trae su conversación con `can_reply`. En local no se
  // puede ver de punta a punta —la entrada de Twilio va por un túnel caído—, así
  // que queda fijada aquí.
  test('el mensaje del cliente que la reabre la deja otra vez en true', async () => {
    const client = new FakeCoreApiClient(alrededor(fila({ canReply: false })));
    const evento = eventoDeMensaje(80, '2026-09-10T10:00:00.000Z', {
      conversation: { id: 4, inbox_id: 1, status: 'open', can_reply: true, meta: { sender: remitente } },
    });

    await mirrorConversation(
      client.asClient(),
      null,
      evento,
      evento.conversation as ChatwootConversation,
      evento.inbox,
      previewOf(evento),
    );

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal(datos.canReply, true);
  });

  test('y un evento que no la trae no la toca', async () => {
    const client = new FakeCoreApiClient(alrededor(fila({ canReply: false })));
    const evento = eventoDeConversacion({ status: 'pending' });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos);
    assert.equal('canReply' in datos, false);
  });
});

// LAS DOS PUERTAS DE CHATWOOT, LA MISMA FECHA (#149)
//
// El webhook manda `first_reply_created_at` con milisegundos y la API REST —la
// que lee el barrido `chat-reconcile` cada quince minutos— lo pasa por `.to_i`.
// Con el campo guardado tal cual, cada vuelta lo reescribía: 77 entradas en una
// sola conversación de tcs, alternando `…46.229Z` y `…46.000Z`.
describe('mirrorConversation — firstReplyAt no se mueve entre las dos precisiones (#149)', () => {
  const SEGUNDOS = 1788697186; // 2026-09-06T12:19:46Z, como lo manda la API REST
  const CON_MILISEGUNDOS = '2026-09-06T12:19:46.229Z'; // el mismo instante, como lo manda el webhook

  test('lo que llega del webhook se guarda al segundo', async () => {
    const client = new FakeCoreApiClient(alrededor(fila({ firstReplyAt: null })));
    const evento = eventoDeConversacion({ first_reply_created_at: CON_MILISEGUNDOS });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    assert.equal(datosDe(client, 'updateChatConversation')?.firstReplyAt, '2026-09-06T12:19:46.000Z');
  });

  test('con el valor ya guardado, el barrido por REST no escribe nada', async () => {
    const client = new FakeCoreApiClient(alrededor(fila({ firstReplyAt: '2026-09-06T12:19:46.000Z' })));
    const evento = eventoDeConversacion({ first_reply_created_at: SEGUNDOS });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    assert.equal(client.mutations.length, 0, JSON.stringify(client.mutations));
  });

  test('y al revés: guardado por el barrido, el webhook tampoco lo toca', async () => {
    const client = new FakeCoreApiClient(alrededor(fila({ firstReplyAt: '2026-09-06T12:19:46.000Z' })));
    const evento = eventoDeConversacion({ first_reply_created_at: CON_MILISEGUNDOS });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    assert.equal(client.mutations.length, 0, JSON.stringify(client.mutations));
  });
});

// #221: una vez puesto, «esperando desde» no se vaciaba nunca. Chatwoot lo manda
// como `0` al contestar el agente, y el espejo descartaba ese vacío.
describe('mirrorConversation — waitingSince vuelve a vacío (#221)', () => {
  test('contestada: waiting_since 0 deja waitingSince en null', async () => {
    const client = new FakeCoreApiClient(alrededor(fila({ waitingSince: '2026-09-24T17:15:18.000Z' })));
    const evento = eventoDeConversacion({ waiting_since: 0 });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos, 'tiene que escribir el vacío');
    assert.equal(datos.waitingSince, null);
  });

  test('y un null explícito, lo mismo', async () => {
    const client = new FakeCoreApiClient(alrededor(fila({ waitingSince: '2026-09-24T17:15:18.000Z' })));
    const evento = eventoDeConversacion({ waiting_since: null });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    assert.equal(datosDe(client, 'updateChatConversation')?.waitingSince, null);
  });

  test('un evento que no trae la clave no la toca', async () => {
    const client = new FakeCoreApiClient(alrededor(fila({ waitingSince: '2026-09-24T17:15:18.000Z' })));
    const evento = eventoDeConversacion({ status: 'pending' });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    const datos = datosDe(client, 'updateChatConversation');

    assert.ok(datos, 'el estado cambió');
    assert.equal('waitingSince' in datos, false);
  });

  test('el cliente que vuelve a escribir la pone otra vez', async () => {
    const client = new FakeCoreApiClient(alrededor(fila()));
    // 2026-09-24T18:00:00Z
    const evento = eventoDeConversacion({ waiting_since: 1790272800 });

    await mirrorConversation(client.asClient(), null, evento, evento, undefined);

    assert.equal(datosDe(client, 'updateChatConversation')?.waitingSince, '2026-09-24T18:00:00.000Z');
  });
});
