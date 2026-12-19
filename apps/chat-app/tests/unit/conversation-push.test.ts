import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  agentIdForMember,
  planConversationPush,
  revertDataFor,
} from 'src/logic-functions/handlers/chatwoot/conversation-push';

describe('planConversationPush — qué de la ficha se lleva a Chatwoot', () => {
  test('la prioridad viaja en minúsculas, y quitarla es null', () => {
    assert.deepEqual(planConversationPush(['priority'], { priority: null }, { priority: 'URGENT' }), [
      { kind: 'priority', priority: 'urgent' },
    ]);
    assert.deepEqual(planConversationPush(['priority'], { priority: 'HIGH' }, { priority: null }), [
      { kind: 'priority', priority: null },
    ]);
  });

  test('las etiquetas van enteras, y el mismo conjunto en otro orden no se empuja', () => {
    assert.deepEqual(planConversationPush(['labels'], { labels: ['vip'] }, { labels: ['vip', 'pago'] }), [
      { kind: 'labels', labels: ['vip', 'pago'] },
    ]);
    assert.deepEqual(planConversationPush(['labels'], { labels: ['a', 'b'] }, { labels: ['b', 'a'] }), []);
  });

  test('una relación llega con cualquiera de sus dos nombres, y solo cuenta si cambió', () => {
    assert.deepEqual(
      planConversationPush(['assigneeMember', 'assigneeMemberId'], { assigneeMemberId: null }, { assigneeMemberId: 'm1' }),
      [{ kind: 'assignee', memberId: 'm1' }],
    );
    assert.deepEqual(planConversationPush(['assigneeMemberId'], { assigneeMemberId: 'm1' }, { assigneeMemberId: 'm1' }), []);
  });

  test('lo que no es de atención no se empuja aunque cambie', () => {
    assert.deepEqual(planConversationPush(['lastMessageAt', 'unreadCount'], {}, { priority: 'LOW' }), []);
  });

  test('el equipo ya no se empuja: el dueño quiere fuera la asignación de equipos (2026-09-26)', () => {
    assert.deepEqual(planConversationPush(['chatTeam', 'chatTeamId'], {}, {}), []);
  });

  test('el estado viaja en minúsculas, como lo pide Chatwoot (#72)', () => {
    assert.deepEqual(planConversationPush(['status'], { status: 'OPEN' }, { status: 'RESOLVED' }), [
      { kind: 'status', status: 'resolved' },
    ]);
    assert.deepEqual(planConversationPush(['status'], { status: 'OPEN' }, { status: 'SNOOZED' }), [
      { kind: 'status', status: 'snoozed' },
    ]);
  });

  test('un estado vacío no se empuja: Chatwoot no tiene «sin estado»', () => {
    assert.deepEqual(planConversationPush(['status'], { status: 'OPEN' }, { status: null }), []);
  });

  test('el mismo estado no se empuja, aunque venga escrito de otra forma', () => {
    assert.deepEqual(planConversationPush(['status'], { status: 'open' }, { status: 'OPEN' }), []);
  });

  test('el estado va primero, antes que la prioridad', () => {
    assert.deepEqual(
      planConversationPush(
        ['priority', 'status'],
        { status: 'OPEN', priority: null },
        { status: 'PENDING', priority: 'HIGH' },
      ).map((step) => step.kind),
      ['status', 'priority'],
    );
  });
});

describe('planConversationPush — «Pospuesto hasta» desde la ficha (2026-09-26)', () => {
  // Un instante fijo: las reglas dependen de «ahora».
  const now = new Date('2026-09-26T12:00:00.000Z');
  const manana = '2026-09-27T09:00:00.000Z';
  const ayer = '2026-09-25T09:00:00.000Z';

  test('una fecha futura pospone la conversación hasta entonces, en una sola llamada', () => {
    assert.deepEqual(
      planConversationPush(['snoozedUntil'], { status: 'OPEN', snoozedUntil: null }, { status: 'OPEN', snoozedUntil: manana }, now),
      [{ kind: 'status', status: 'snoozed', snoozedUntil: manana, reverts: ['snoozedUntil'] }],
    );
  });

  test('cambiar la fecha de una que ya está pospuesta la vuelve a posponer con la nueva', () => {
    assert.deepEqual(
      planConversationPush(['snoozedUntil'], { status: 'SNOOZED', snoozedUntil: manana }, { status: 'SNOOZED', snoozedUntil: '2026-10-01T09:00:00.000Z' }, now),
      [{ kind: 'status', status: 'snoozed', snoozedUntil: '2026-10-01T09:00:00.000Z', reverts: ['snoozedUntil'] }],
    );
  });

  test('la fecha viaja como instante ISO, la escriba la ficha como la escriba', () => {
    const [step] = planConversationPush(['snoozedUntil'], { status: 'OPEN' }, { status: 'OPEN', snoozedUntil: '2026-09-27T11:00:00+02:00' }, now);

    assert.equal(step.kind === 'status' ? step.snoozedUntil : undefined, manana);
  });

  test('una fecha pasada, o la de ahora mismo, se rechaza sin llamar a Chatwoot y vuelve atrás', () => {
    for (const fecha of [ayer, now.toISOString()]) {
      assert.deepEqual(
        planConversationPush(['snoozedUntil'], { status: 'OPEN', snoozedUntil: null }, { status: 'OPEN', snoozedUntil: fecha }, now),
        [{ kind: 'refused', reason: 'the snooze date is in the past', reverts: ['snoozedUntil'] }],
      );
    }
  });

  test('una resuelta no se pospone: primero se reabre', () => {
    assert.deepEqual(
      planConversationPush(['snoozedUntil'], { status: 'RESOLVED', snoozedUntil: null }, { status: 'RESOLVED', snoozedUntil: manana }, now),
      [{ kind: 'refused', reason: 'a resolved conversation is not snoozed: reopen it first', reverts: ['snoozedUntil'] }],
    );
  });

  test('borrar la fecha de una pospuesta la reabre, y si falla vuelve la fecha', () => {
    assert.deepEqual(
      planConversationPush(['snoozedUntil'], { status: 'SNOOZED', snoozedUntil: manana }, { status: 'SNOOZED', snoozedUntil: null }, now),
      [{ kind: 'status', status: 'open', reverts: ['snoozedUntil'] }],
    );
  });

  test('borrar una fecha que no posponía nada no se empuja', () => {
    assert.deepEqual(
      planConversationPush(['snoozedUntil'], { status: 'OPEN', snoozedUntil: manana }, { status: 'OPEN', snoozedUntil: null }, now),
      [],
    );
  });

  test('Estado «Pospuesta» con una fecha a la vez es una sola llamada, y si falla vuelven los dos', () => {
    assert.deepEqual(
      planConversationPush(['status', 'snoozedUntil'], { status: 'OPEN', snoozedUntil: null }, { status: 'SNOOZED', snoozedUntil: manana }, now),
      [{ kind: 'status', status: 'snoozed', snoozedUntil: manana, reverts: ['status', 'snoozedUntil'] }],
    );
  });

  test('otro estado con la fecha vaciada a la vez va como estado, y si falla vuelven los dos', () => {
    assert.deepEqual(
      planConversationPush(['status', 'snoozedUntil'], { status: 'SNOOZED', snoozedUntil: manana }, { status: 'RESOLVED', snoozedUntil: null }, now),
      [{ kind: 'status', status: 'resolved', reverts: ['status', 'snoozedUntil'] }],
    );
  });

  test('el mismo instante escrito de otra forma no es un cambio', () => {
    assert.deepEqual(
      planConversationPush(['snoozedUntil'], { status: 'SNOOZED', snoozedUntil: manana }, { status: 'SNOOZED', snoozedUntil: '2026-09-27T09:00:00Z' }, now),
      [],
    );
  });

  test('la fecha solo cuenta si figura en `updatedFields`', () => {
    assert.deepEqual(
      planConversationPush(['priority'], { status: 'OPEN', priority: 'LOW' }, { status: 'OPEN', priority: 'LOW', snoozedUntil: manana }, now),
      [],
    );
  });
});

describe('agentIdForMember — el agente de Chatwoot de un miembro', () => {
  const agents = [
    { id: 1, email: 'ana@streambox.example', custom_attributes: { twenty_member_id: 'm-ana' } },
    { id: 2, email: 'LUIS@streambox.example' },
    { id: 3, email: 'dup@streambox.example' },
    { id: 4, email: 'dup@streambox.example' },
  ];

  test('primero por el id que se escribe al aprovisionar', () => {
    assert.equal(agentIdForMember(agents, 'm-ana', 'otro@x.com'), 1);
  });

  test('después por email, sin distinguir mayúsculas', () => {
    assert.equal(agentIdForMember(agents, 'm-luis', 'luis@streambox.example'), 2);
  });

  test('ambiguo o sin coincidencia es null: nunca se asigna a quien no es', () => {
    assert.equal(agentIdForMember(agents, 'm-x', 'dup@streambox.example'), null);
    assert.equal(agentIdForMember(agents, 'm-x', 'nadie@streambox.example'), null);
    assert.equal(agentIdForMember(agents, 'm-x', null), null);
  });
});

describe('revertDataFor — lo que vuelve a la ficha si Chatwoot dice que no', () => {
  test('el estado vuelve al que tenía, en MAYÚSCULAS', () => {
    assert.deepEqual(revertDataFor([{ kind: 'status', status: 'resolved' }], { status: 'open' }), {
      status: 'OPEN',
    });
  });

  test('solo lo que falló, con su valor anterior', () => {
    const before = { priority: 'HIGH', labels: ['vip'], assigneeMemberId: 'm1' };

    assert.deepEqual(
      revertDataFor([{ kind: 'priority', priority: 'urgent' }, { kind: 'assignee', memberId: 'm2' }], before),
      { priority: 'HIGH', assigneeMemberId: 'm1' },
    );
    assert.deepEqual(revertDataFor([{ kind: 'labels', labels: [] }], {}), { labels: [] });
  });

  test('una fecha rechazada o que Chatwoot no aceptó vuelve a la de antes, sin tocar el estado', () => {
    const before = { status: 'OPEN', snoozedUntil: null };

    assert.deepEqual(
      revertDataFor([{ kind: 'refused', reason: 'the snooze date is in the past', reverts: ['snoozedUntil'] }], before),
      { snoozedUntil: null },
    );
    assert.deepEqual(
      revertDataFor([{ kind: 'status', status: 'open', reverts: ['snoozedUntil'] }], { status: 'SNOOZED', snoozedUntil: '2026-09-27T09:00:00.000Z' }),
      { snoozedUntil: '2026-09-27T09:00:00.000Z' },
    );
  });

  test('si cambiaron juntos, vuelven juntos', () => {
    assert.deepEqual(
      revertDataFor([{ kind: 'status', status: 'snoozed', snoozedUntil: '2026-09-27T09:00:00.000Z', reverts: ['status', 'snoozedUntil'] }], { status: 'OPEN', snoozedUntil: null }),
      { status: 'OPEN', snoozedUntil: null },
    );
  });
});
