import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  agentsForMenu,
  canChange,
  canSnooze,
  agentLabel,
  duplicatedNames,
  isAssignedAgent,
  labelsForMenu,
  pendingSuggestions,
  menuPlacement,
  mirrorPriority,
  opensUpward,
  priorityActions,
  statusActions,
  toggleLabel,
} from 'src/ui/row-menu';

// #13: el menú de la fila ofrece lo del menú de la tarjeta de Chatwoot
// (`contextMenu/Index.vue`), y lo que ofrece depende de cómo esté la
// conversación.

describe('statusActions — sin la del estado que ya tiene', () => {
  test('abierta: resolver o dejar pendiente', () => {
    assert.deepEqual(statusActions('open').map((a) => a.status), ['resolved', 'pending']);
  });

  test('resuelta: reabrir o dejar pendiente', () => {
    assert.deepEqual(statusActions('resolved').map((a) => a.status), ['open', 'pending']);
  });

  test('pospuesta: las tres, que es lo que hace Chatwoot', () => {
    assert.deepEqual(statusActions('snoozed').map((a) => a.status), ['resolved', 'open', 'pending']);
  });

  test('sin estado cuenta como abierta', () => {
    assert.deepEqual(statusActions(null).map((a) => a.status), ['resolved', 'pending']);
  });
});

describe('statusActions y canSnooze con el valor del espejo (#72)', () => {
  test('el SELECT viene en MAYÚSCULAS y cuenta igual', () => {
    assert.deepEqual(statusActions('RESOLVED').map((a) => a.status), ['open', 'pending']);
    assert.deepEqual(statusActions('SNOOZED').map((a) => a.status), ['resolved', 'open', 'pending']);
    assert.equal(canSnooze('OPEN'), true);
    assert.equal(canSnooze('PENDING'), true);
  });
});

// #238: Chatwoot solo lo ofrece en una abierta (`showSnooze`), pero su API lo
// acepta desde pendiente, y a una pendiente es a la que más le toca esperar.
describe('canSnooze — abierta o pendiente', () => {
  test('abierta y pendiente sí; pospuesta y resuelta no', () => {
    assert.equal(canSnooze('open'), true);
    assert.equal(canSnooze(null), true);
    assert.equal(canSnooze('pending'), true);
    assert.equal(canSnooze('snoozed'), false);
    assert.equal(canSnooze('resolved'), false);
  });
});

describe('priorityActions — sin la que ya tiene', () => {
  test('el espejo la guarda en mayúsculas y Chatwoot en minúsculas', () => {
    assert.deepEqual(priorityActions('URGENT').map((a) => a.priority), [null, 'high', 'medium', 'low']);
  });

  test('sin prioridad, no se ofrece «Ninguna»', () => {
    assert.deepEqual(priorityActions(null).map((a) => a.priority), ['urgent', 'high', 'medium', 'low']);
  });

  test('y vuelve al espejo en mayúsculas', () => {
    assert.equal(mirrorPriority('high'), 'HIGH');
    assert.equal(mirrorPriority(null), null);
  });
});

describe('toggleLabel — la lista entera que debe quedar', () => {
  test('pone la que falta al final y quita la que está', () => {
    assert.deepEqual(toggleLabel(['ventas'], 'soporte'), ['ventas', 'soporte']);
    assert.deepEqual(toggleLabel(['ventas', 'soporte'], 'ventas'), ['soporte']);
    assert.deepEqual(toggleLabel(null, 'ventas'), ['ventas']);
  });
});

describe('labelsForMenu', () => {
  const definiciones = [
    { id: 1, title: 'cotizado' },
    { id: 2, title: 'soporte' },
    { id: 3, title: 'ventas' },
    { id: 4, title: 'campaña' },
  ];

  test('las que ya tiene primero, cada grupo en su orden', () => {
    assert.deepEqual(
      labelsForMenu(definiciones, ['ventas', 'cotizado'], '').map((l) => l.title),
      ['cotizado', 'ventas', 'soporte', 'campaña'],
    );
  });

  test('la búsqueda no mira mayúsculas ni acentos', () => {
    assert.deepEqual(labelsForMenu(definiciones, [], 'CAMPANA').map((l) => l.title), ['campaña']);
    assert.deepEqual(labelsForMenu(definiciones, [], '  so ').map((l) => l.title), ['soporte']);
    assert.deepEqual(labelsForMenu(definiciones, [], 'nada'), []);
  });
});

describe('agentsForMenu — como getSortedAgentsByAvailability', () => {
  test('conectados, ocupados y desconectados, y cada grupo en su orden', () => {
    const agentes = [
      { id: 1, name: 'Ana', availability_status: 'offline' },
      { id: 2, name: 'Beto', availability_status: 'online' },
      { id: 3, name: 'Caro', availability_status: 'busy' },
      { id: 4, name: 'Dani', availability_status: 'online' },
    ];

    assert.deepEqual(agentsForMenu(agentes).map((a) => a.name), ['Beto', 'Dani', 'Caro', 'Ana']);
  });

  test('los que no dicen nada van al final en vez de desaparecer', () => {
    const agentes = [{ id: 1, name: 'Sin estado' }, { id: 2, name: 'Ana', availability_status: 'offline' }];

    assert.deepEqual(agentsForMenu(agentes).map((a) => a.name), ['Ana', 'Sin estado']);
  });
});

describe('duplicatedNames', () => {
  test('solo los nombres que se repiten', () => {
    const agentes = [
      { id: 1, name: 'Agente Demo' },
      { id: 2, name: 'Daniel Rojas' },
      { id: 3, name: 'Daniel Rojas' },
    ];

    assert.deepEqual([...duplicatedNames(agentes)], ['Daniel Rojas']);
    assert.equal(duplicatedNames([]).size, 0);
  });

  test('con los nombres de Twenty y el «(tú)», dos homónimos de Chatwoot dejan de serlo (#276)', () => {
    const agentes = [
      { id: 2, name: 'Daniel Rojas', memberId: 'm-yo', memberName: 'Daniel S. Rojas' },
      { id: 3, name: 'Daniel Rojas', memberId: 'm-otro', memberName: 'Daniel Rojas' },
    ];

    assert.equal(duplicatedNames(agentes, 'm-yo').size, 0);
  });
});

describe('agentLabel — cómo sale cada agente en «Asignar agente» (#276)', () => {
  test('con el nombre de su miembro de Twenty', () => {
    assert.equal(agentLabel({ id: 1, name: 'dani.chatwoot', memberId: 'm1', memberName: 'Daniel Rojas' }, null), 'Daniel Rojas');
  });

  test('quien mira, marcado', () => {
    assert.equal(agentLabel({ id: 1, name: 'dani', memberId: 'm1', memberName: 'Daniel Rojas' }, 'm1'), 'Daniel Rojas (you)');
  });

  test('sin miembro, el nombre de Chatwoot, como antes', () => {
    assert.equal(agentLabel({ id: 1, name: 'Agente Demo' }, 'm1'), 'Agente Demo');
    assert.equal(agentLabel({ id: 1, name: 'Agente Demo', memberName: '  ' }, null), 'Agente Demo');
  });
});

describe('isAssignedAgent — la marca del asignado', () => {
  const agentes = [
    { id: 2, name: 'Daniel Rojas', memberId: 'm-yo' },
    { id: 3, name: 'Daniel Rojas', memberId: 'm-otro' },
    { id: 4, name: 'Ana' },
  ];

  test('por miembro, exacta aunque se llamen igual en Chatwoot', () => {
    const conversacion = { assigneeName: 'Daniel Rojas', assigneeMemberId: 'm-otro' };

    assert.equal(isAssignedAgent(agentes[0], conversacion, agentes), false);
    assert.equal(isAssignedAgent(agentes[1], conversacion, agentes), true);
  });

  test('sin miembro en la conversación, por nombre, pero nunca a dos homónimos', () => {
    const conversacion = { assigneeName: 'Daniel Rojas', assigneeMemberId: null };

    assert.equal(isAssignedAgent(agentes[0], conversacion, agentes), false);
    assert.equal(isAssignedAgent(agentes[1], conversacion, agentes), false);
  });

  test('un nombre único sin miembro sigue marcándose', () => {
    assert.equal(isAssignedAgent(agentes[2], { assigneeName: 'Ana', assigneeMemberId: null }, agentes), true);
    assert.equal(isAssignedAgent(agentes[2], { assigneeName: 'Otro', assigneeMemberId: null }, agentes), false);
  });
});

describe('canChange — la que ya no está en Chatwoot solo se mira (#33)', () => {
  test('viva y con número, sí', () => {
    assert.equal(canChange({ isLive: true, chatwootConversationId: 4 }), true);
    assert.equal(canChange({ isLive: null, chatwootConversationId: 4 }), true);
  });

  test('fantasma o sin número, no', () => {
    assert.equal(canChange({ isLive: false, chatwootConversationId: 4 }), false);
    assert.equal(canChange({ isLive: true, chatwootConversationId: null }), false);
  });
});

describe('menuPlacement', () => {
  // Coordenadas relativas al contenedor del componente, que es el marco de lo
  // `fixed`. Los números salen de la bandeja en tcs a 1440×900: el contenedor
  // mide 860 de alto y cada fila, 244×93.
  const fila = (top: number) => ({ top, left: 0, width: 244, height: 93 });

  test('con sitio debajo, fijo y hacia abajo, bajo el «⋯»', () => {
    assert.deepEqual(menuPlacement(fila(199), 860, 0, 12), {
      kind: 'fixed',
      left: 4,
      width: 236,
      top: 233,
      bottom: null,
      maxHeight: 420,
    });
  });

  // #238: hacia arriba tapaba las filas de encima. Ahora baja mientras quepa lo
  // mínimo, recortado al sitio que queda y con su propio scroll.
  test('con poco sitio debajo pero el mínimo, sigue hacia abajo, recortado', () => {
    // La fila de la #2: 251 px debajo. Antes abría hacia arriba.
    assert.deepEqual(menuPlacement(fila(571), 860, 4, 12), {
      kind: 'fixed',
      left: 4,
      width: 236,
      top: 605,
      bottom: null,
      maxHeight: 251,
    });
  });

  test('sin el mínimo debajo y con más arriba, hacia arriba', () => {
    const arriba = menuPlacement(fila(600), 700, 11, 12);

    assert.equal(arriba.kind === 'fixed' && arriba.top, null);
    assert.equal(arriba.kind === 'fixed' && arriba.bottom, 104);
    assert.equal(arriba.kind === 'fixed' && arriba.maxHeight, 420);

    // 112 px debajo y 92 encima: hacia abajo, con el mínimo de 160.
    const apretado = menuPlacement(fila(100), 250, 0, 12);

    assert.equal(apretado.kind === 'fixed' && apretado.top, 134);
    assert.equal(apretado.kind === 'fixed' && apretado.maxHeight, 160);
  });

  test('sin medida todavía —ceros—, anclado a la fila como antes', () => {
    const ceros = { top: 0, left: 0, width: 0, height: 0 };

    assert.deepEqual(menuPlacement(ceros, 860, 11, 12), { kind: 'inline', up: true });
    assert.deepEqual(menuPlacement(undefined, 860, 0, 12), { kind: 'inline', up: false });
    assert.deepEqual(menuPlacement(fila(199), 0, 0, 12), { kind: 'inline', up: false });
  });
});

describe('opensUpward', () => {
  test('en las tres últimas filas de una lista larga', () => {
    assert.equal(opensUpward(9, 12), true);
    assert.equal(opensUpward(8, 12), false);
    assert.equal(opensUpward(11, 12), true);
  });

  test('con pocas filas, hacia abajo, que hay sitio', () => {
    assert.equal(opensUpward(3, 4), false);
  });
});

describe('labelsForMenu — con sugerencias y descripción', () => {
  const catalog = [
    { id: 1, title: 'cotizado', description: 'Le mandaste el precio' },
    { id: 2, title: 'enlinea', description: 'Cliente de la plataforma' },
    { id: 3, title: 'vip', description: null },
  ];

  test('primero las que tiene, luego las sugeridas, luego el resto', () => {
    assert.deepEqual(
      labelsForMenu(catalog, ['vip'], '', ['enlinea']).map((label) => label.title),
      ['vip', 'enlinea', 'cotizado'],
    );
  });

  test('la búsqueda mira también la descripción', () => {
    assert.deepEqual(labelsForMenu(catalog, [], 'precio').map((label) => label.title), ['cotizado']);
  });
});

describe('pendingSuggestions — lo que «Aplicar sugerencias» añadiría', () => {
  const catalog = [
    { id: 1, title: 'cotizado' },
    { id: 2, title: 'enlinea' },
  ];

  test('las sugeridas del catálogo que aún no tiene, sin repetir', () => {
    assert.deepEqual(pendingSuggestions(catalog, ['cotizado'], ['cotizado', 'enlinea', 'enlinea']), ['enlinea']);
  });

  test('una sugerencia que no está en el catálogo no se aplica: crearía una etiqueta en Chatwoot', () => {
    assert.deepEqual(pendingSuggestions(catalog, [], ['inventada']), []);
    assert.deepEqual(pendingSuggestions(catalog, [], null), []);
  });
});
