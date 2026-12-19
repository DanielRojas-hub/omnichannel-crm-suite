import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  RESOLVED_LIT_FILTER,
  WAITING_FILTER,
  sweepSla,
} from 'src/logic-functions/handlers/chatwoot/sla-sweep';

import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// El barrido del semáforo. Hasta #132 solo miraba lo que seguía abierto, y una
// conversación que se resolvía con el plazo vencido se quedaba en rojo para
// siempre: en la tarjeta de la bandeja, en la cabecera del hilo y en la ficha.

const ahora = new Date('2026-09-16T23:00:00.000Z');
const haceHoras = (horas: number) => new Date(ahora.getTime() - horas * 3_600_000).toISOString();

const conversacion = (parciales: Record<string, unknown> = {}) => ({
  id: 'conv-1',
  title: 'Ana · Telegram',
  status: 'OPEN',
  waitingSince: null,
  firstReplyAt: null,
  slaDueAt: null,
  slaState: null,
  assigneeMemberId: null,
  ...parciales,
});

type Filas = { esperando?: unknown[]; resueltasEncendidas?: unknown[]; avisosSinLeer?: unknown[] };

/** Un cliente que contesta cada consulta del barrido con sus filas. */
const clienteCon = ({ esperando = [], resueltasEncendidas = [], avisosSinLeer = [] }: Filas) =>
  new FakeCoreApiClient({
    chatConversations: (selection: Record<string, unknown>) => {
      const filter = (selection.__args as { filter?: unknown } | undefined)?.filter;

      if (filter === WAITING_FILTER) return connection(esperando);
      if (filter === RESOLVED_LIT_FILTER) return connection(resueltasEncendidas);

      throw new Error('el barrido consultó con un filtro que la prueba no conoce');
    },
    chatNotifications: connection(avisosSinLeer),
  });

describe('sweepSla — las dos consultas', () => {
  test('lo que espera respuesta, y aparte las resueltas que llevan semáforo', async () => {
    const client = clienteCon({});

    await sweepSla(client.asClient(), ahora);

    const filtros = client.queries.filter((q) => q.name === 'chatConversations').map((q) => q.args.filter);

    assert.deepEqual(filtros, [WAITING_FILTER, RESOLVED_LIT_FILTER]);
  });

  test('las que esperan incluyen las que aún no tienen estado', () => {
    assert.deepEqual(WAITING_FILTER, {
      or: [{ status: { neq: 'RESOLVED' } }, { status: { is: 'NULL' } }],
    });
  });

  test('las resueltas entran solo si les queda color o plazo', () => {
    assert.deepEqual(RESOLVED_LIT_FILTER, {
      and: [
        { status: { eq: 'RESOLVED' } },
        { or: [{ slaState: { is: 'NOT_NULL' } }, { slaDueAt: { is: 'NOT_NULL' } }] },
      ],
    });
  });
});

describe('sweepSla — resueltas (#132)', () => {
  test('una resuelta en rojo se apaga, y no avisa', async () => {
    const client = clienteCon({
      resueltasEncendidas: [
        conversacion({
          status: 'RESOLVED',
          waitingSince: haceHoras(48),
          slaDueAt: haceHoras(47),
          slaState: 'BREACHED',
        }),
      ],
    });

    const resultado = await sweepSla(client.asClient(), ahora);

    const [escritura] = client.mutationsNamed('updateChatConversation');

    assert.deepEqual(escritura?.args, { id: 'conv-1', data: { slaDueAt: null, slaState: null } });
    assert.equal(client.mutationsNamed('createChatNotification').length, 0);
    assert.deepEqual(resultado, { revisadas: 1, actualizadas: 1, apagadas: 1, avisos: 0, leidos: 0 });
  });

  test('una resuelta que solo conserva el plazo también se limpia', async () => {
    const client = clienteCon({
      resueltasEncendidas: [conversacion({ status: 'RESOLVED', slaDueAt: haceHoras(2) })],
    });

    const resultado = await sweepSla(client.asClient(), ahora);

    assert.deepEqual(client.mutationsNamed('updateChatConversation')[0]?.args.data, { slaDueAt: null });
    assert.equal(resultado.apagadas, 1);
  });
});

describe('sweepSla — lo que espera sigue igual', () => {
  test('una abierta que vence se pone en rojo y avisa una vez', async () => {
    const client = clienteCon({
      esperando: [conversacion({ waitingSince: haceHoras(3), slaState: 'DUE_SOON', slaDueAt: haceHoras(2) })],
    });

    const resultado = await sweepSla(client.asClient(), ahora);

    assert.equal(client.mutationsNamed('updateChatConversation')[0]?.args.data?.slaState, 'BREACHED');

    const [aviso] = client.mutationsNamed('createChatNotification');

    assert.equal((aviso?.args.data as { kind?: string } | undefined)?.kind, 'SLA_BREACHED');
    // Sin asignado, en español y con la hora del negocio; en pasado, porque venció, y sin la fecha ISO (#236).
    assert.match((aviso?.args.data as { body?: string } | undefined)?.body ?? '', /^El plazo de respuesta venció el \d{1,2} \S+ \d{4}, \d{2}:\d{2}\.$/);
    assert.deepEqual(resultado, { revisadas: 1, actualizadas: 1, apagadas: 0, avisos: 1, leidos: 0 });
  });

  test('si nada cambia de color ni de plazo, no escribe', async () => {
    const espera = haceHoras(0.25);
    const client = clienteCon({
      esperando: [
        conversacion({
          waitingSince: espera,
          slaState: 'ON_TIME',
          slaDueAt: new Date(Date.parse(espera) + 60 * 60_000).toISOString(),
        }),
      ],
    });

    const resultado = await sweepSla(client.asClient(), ahora);

    assert.equal(client.mutations.length, 0);
    assert.deepEqual(resultado, { revisadas: 1, actualizadas: 0, apagadas: 0, avisos: 0, leidos: 0 });
  });
});

// #221: el semáforo seguía corriendo donde ya nadie espera, y sus avisos
// seguían sin leer.
describe('sweepSla — donde ya nadie espera (#221)', () => {
  test('una contestada, con el semáforo en rojo, se apaga y sus avisos de SLA quedan leídos', async () => {
    const client = clienteCon({
      esperando: [conversacion({ waitingSince: null, firstReplyAt: haceHoras(2), slaState: 'BREACHED', slaDueAt: haceHoras(1) })],
      avisosSinLeer: [{ id: 'aviso-1' }, { id: 'aviso-2' }],
    });

    const resultado = await sweepSla(client.asClient(), ahora);

    assert.deepEqual(client.mutationsNamed('updateChatConversation')[0]?.args.data, { slaDueAt: null, slaState: null });
    assert.deepEqual(
      client.mutationsNamed('updateChatNotification').map((entrada) => entrada.args),
      [
        { id: 'aviso-1', data: { isRead: true } },
        { id: 'aviso-2', data: { isRead: true } },
      ],
    );
    assert.equal(resultado.leidos, 2);
    assert.equal(client.mutationsNamed('createChatNotification').length, 0, 'y no avisa de nada');
  });

  test('los avisos que se buscan son solo los de SLA de esa conversación, sin leer', async () => {
    const client = clienteCon({
      esperando: [conversacion({ status: 'PENDING', waitingSince: haceHoras(3), slaState: 'BREACHED', slaDueAt: haceHoras(2) })],
    });

    await sweepSla(client.asClient(), ahora);

    const consulta = client.queries.find((entrada) => entrada.name === 'chatNotifications');

    assert.deepEqual(consulta?.args.filter, {
      and: [
        { chatConversationId: { eq: 'conv-1' } },
        { kind: { in: ['SLA_DUE_SOON', 'SLA_BREACHED'] } },
        { isRead: { eq: false } },
      ],
    });
  });

  test('una pendiente o pospuesta en rojo se apaga: el agente la dejó en espera', async () => {
    const client = clienteCon({
      esperando: [
        conversacion({ id: 'conv-p', status: 'PENDING', waitingSince: haceHoras(3), slaState: 'BREACHED', slaDueAt: haceHoras(2) }),
        conversacion({ id: 'conv-s', status: 'SNOOZED', waitingSince: haceHoras(3), slaState: 'DUE_SOON', slaDueAt: haceHoras(2) }),
      ],
    });

    await sweepSla(client.asClient(), ahora);

    assert.deepEqual(
      client.mutationsNamed('updateChatConversation').map((entrada) => entrada.args),
      [
        { id: 'conv-p', data: { slaDueAt: null, slaState: null } },
        { id: 'conv-s', data: { slaDueAt: null, slaState: null } },
      ],
    );
  });

  test('una que ya no existe en Chatwoot deja de esperar y se apaga', async () => {
    const client = clienteCon({
      esperando: [conversacion({ status: null, isLive: false, waitingSince: haceHoras(300), slaState: 'BREACHED', slaDueAt: haceHoras(299) })],
    });

    await sweepSla(client.asClient(), ahora);

    assert.deepEqual(client.mutationsNamed('updateChatConversation')[0]?.args.data, {
      slaDueAt: null,
      slaState: null,
      waitingSince: null,
    });
  });

  test('una viva que sigue esperando no pierde su «esperando desde»', async () => {
    const client = clienteCon({
      esperando: [conversacion({ waitingSince: haceHoras(3), slaState: 'DUE_SOON', slaDueAt: haceHoras(2) })],
    });

    await sweepSla(client.asClient(), ahora);

    assert.equal('waitingSince' in (client.mutationsNamed('updateChatConversation')[0]?.args.data as object), false);
  });
});
