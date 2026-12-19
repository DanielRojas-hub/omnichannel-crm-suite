import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { Conversation } from 'src/ui/chat-types';
import {
  ECHO_GRACE_MS,
  HOLD_MS,
  type Hold,
  PENDING_MAX_AGE_MS,
  type Pending,
  agePending,
  anchorSelected,
  applyHolds,
  confirmPendingIn,
  echoOf,
  failPendingIn,
  ghostOf,
  holdFor,
  mergeMessages,
  prunePendingFor,
  unechoed,
} from 'src/ui/inbox-merge';

import { conversacion, mensaje } from './fixtures.ts';

/** Los mismos campos que toca un hold, tal y como estaban en la fila base. */
const recorte = (valores: Partial<Conversation>): Partial<Conversation> => {
  const base = conversacion();
  const antes: Record<string, unknown> = {};

  for (const clave of Object.keys(valores)) {
    antes[clave] = base[clave as keyof Conversation];
  }

  return antes as Partial<Conversation>;
};

const pendiente = (parciales: Partial<Pending> = {}): Pending => ({
  key: 'p1',
  conversationId: 'c1',
  content: 'hola',
  isPrivate: false,
  createdAt: Date.parse('2026-09-09T10:00:00.000Z'),
  chatwootMessageId: null,
  state: 'sent',
  ...parciales,
});

describe('echoOf — ¿ya volvió del servidor la burbuja optimista?', () => {
  test('el camino bueno es por id de Chatwoot, y no mira nada más', () => {
    const entrada = pendiente({ chatwootMessageId: 42, content: 'lo que sea' });
    const fila = mensaje({ id: 'm9', chatwootMessageId: 42, content: 'otra cosa' });

    // Contenido distinto, hora distinta, da igual: el id es exacto.
    assert.equal(echoOf(entrada, [fila], new Set()), fila);
  });

  test('con id, un contenido idéntico SIN ese id no cuenta como eco', () => {
    const entrada = pendiente({ chatwootMessageId: 42 });
    const fila = mensaje({ id: 'm9', chatwootMessageId: 7, content: 'hola' });

    assert.equal(echoOf(entrada, [fila], new Set()), null);
  });

  test('sin id, coteja por contenido dentro de la ventana', () => {
    const entrada = pendiente({ content: '  hola  ' });
    const fila = mensaje({ id: 'm9', content: 'hola' });

    // El texto se compara recortado a los dos lados.
    assert.equal(echoOf(entrada, [fila], new Set()), fila);
  });

  test('sin id, un mensaje anterior a la ventana no es el eco', () => {
    const entrada = pendiente({ createdAt: Date.parse('2026-09-09T10:00:00.000Z') });
    // El margen es de 5 s hacia atrás; este está seis segundos antes.
    const viejo = mensaje({ id: 'm9', sentAt: '2026-09-09T09:59:54.000Z' });

    assert.equal(echoOf(entrada, [viejo], new Set()), null);
  });

  test('sin id, un entrante con el mismo texto no es el eco de lo que mandé', () => {
    const entrada = pendiente();
    const entrante = mensaje({ id: 'm9', messageType: 'INCOMING', author: 'contact' });

    assert.equal(echoOf(entrada, [entrante], new Set()), null);
  });

  test('sin id, una nota interna no es el eco de un mensaje público', () => {
    const entrada = pendiente({ isPrivate: false });
    const nota = mensaje({ id: 'm9', isPrivate: true });

    assert.equal(echoOf(entrada, [nota], new Set()), null);
  });

  test('sin id, no reclama dos veces la misma fila', () => {
    const entrada = pendiente();
    const fila = mensaje({ id: 'm9' });

    assert.equal(echoOf(entrada, [fila], new Set(['m9'])), null);
  });
});

describe('unechoed — el caso que colapsaría dos burbujas en una', () => {
  test('dos mensajes idénticos seguidos consumen DOS filas, no una', () => {
    const dos = [
      pendiente({ key: 'p1', content: 'ok' }),
      pendiente({ key: 'p2', content: 'ok' }),
    ];
    const filas = [
      mensaje({ id: 'm1', content: 'ok' }),
      mensaje({ id: 'm2', content: 'ok' }),
    ];

    assert.deepEqual(unechoed(dos, filas), []);
  });

  test('y si solo volvió uno, el otro sigue pendiente', () => {
    const dos = [
      pendiente({ key: 'p1', content: 'ok' }),
      pendiente({ key: 'p2', content: 'ok' }),
    ];
    const unaFila = [mensaje({ id: 'm1', content: 'ok' })];

    assert.deepEqual(
      unechoed(dos, unaFila).map((entrada) => entrada.key),
      ['p2'],
    );
  });
});

describe('mergeMessages — no perder las páginas ya cargadas', () => {
  test('con ancla, conserva lo viejo de delante y reemplaza desde ahí', () => {
    const previos = [
      mensaje({ id: 'viejo1' }),
      mensaje({ id: 'viejo2' }),
      mensaje({ id: 'ancla' }),
      mensaje({ id: 'desfasado' }),
    ];
    const frescos = [mensaje({ id: 'ancla' }), mensaje({ id: 'nuevo' })];

    const salida = mergeMessages(previos, frescos);

    assert.deepEqual(salida.messages.map((m) => m.id), [
      'viejo1',
      'viejo2',
      'ancla',
      'nuevo',
    ]);
    assert.equal(salida.replaced, false);
  });

  test('sin ancla, la ventana nueva ya no solapa y se reemplaza entera', () => {
    const previos = [mensaje({ id: 'viejo' })];
    const frescos = [mensaje({ id: 'nuevo' })];

    const salida = mergeMessages(previos, frescos);

    assert.deepEqual(salida.messages.map((m) => m.id), ['nuevo']);
    assert.equal(salida.replaced, true);
  });

  test('sin nada previo, la ventana nueva entra tal cual', () => {
    const salida = mergeMessages([], [mensaje({ id: 'nuevo' })]);

    assert.deepEqual(salida.messages.map((m) => m.id), ['nuevo']);
    assert.equal(salida.replaced, true);
  });

  test('una lectura vacía NO borra el hilo que ya se veía', () => {
    const previos = [mensaje({ id: 'viejo' })];

    const salida = mergeMessages(previos, []);

    assert.equal(salida.messages, previos);
    assert.equal(salida.replaced, false);
  });
});

describe('applyHolds — el optimismo con fecha de caducidad', () => {
  const conHold = (valores: Partial<Conversation>, until: number) =>
    new Map<string, Hold>([
      // `before` es lo que `revertPatch` repondría; se compone a partir de la
      // fila base para que no diga una cosa distinta de la que el hold pisa.
      ['c1', { values: valores, before: recorte(valores), until }],
    ]);

  test('mientras el eco no llega, el valor optimista tapa al del servidor', () => {
    const holds = conHold({ status: 'resolved' }, 10_000);
    const filas = [conversacion({ status: 'open' })];

    const salida = applyHolds(filas, holds, 5000);

    assert.equal(salida.rows[0].status, 'resolved');
    assert.deepEqual(salida.expired, []);
    assert.equal(holds.size, 1, 'el hold sigue vivo esperando el eco');
  });

  test('cuando el eco llega, el hold se retira y NO se marca como vencido', () => {
    const holds = conHold({ status: 'resolved' }, 10_000);
    const filas = [conversacion({ status: 'resolved' })];

    const salida = applyHolds(filas, holds, 5000);

    assert.equal(salida.rows[0].status, 'resolved');
    assert.deepEqual(salida.expired, []);
    assert.equal(holds.size, 0, 'confirmado: se suelta');
  });

  test('al vencer gana el servidor, y se dice', () => {
    const holds = conHold({ status: 'resolved' }, 1000);
    const filas = [conversacion({ status: 'open' })];

    const salida = applyHolds(filas, holds, 5000);

    assert.equal(salida.rows[0].status, 'open', 'vuelve el valor del servidor');
    assert.deepEqual(salida.expired, ['c1'], 'y el llamante se entera de cuál');
    assert.equal(holds.size, 0);
  });

  test('un hold sobre una fila que no está en la página no toca nada', () => {
    const holds = conHold({ status: 'resolved' }, 10_000);
    const filas = [conversacion({ id: 'otra' })];

    const salida = applyHolds(filas, holds, 5000);

    assert.deepEqual(salida.rows, filas);
    assert.deepEqual(salida.expired, []);
    assert.equal(holds.size, 1, 'sigue esperando por si la fila vuelve');
  });

  test('sin holds devuelve el mismo array, sin copiarlo', () => {
    const filas = [conversacion()];

    assert.equal(applyHolds(filas, new Map(), 0).rows, filas);
  });

  // #223: se mandó `…:53.437Z` y el espejo guarda segundos, `…:53.000Z`. Como
  // texto no coincidían nunca, y a los diez segundos salía un error falso.
  test('una fecha con milisegundos llega como la misma del espejo, al segundo', () => {
    const holds = conHold({ snoozedUntil: '2026-09-25T16:11:53.437Z' }, 10_000);
    const filas = [conversacion({ snoozedUntil: '2026-09-25T16:11:53.000Z' })];

    const salida = applyHolds(filas, holds, 5000);

    assert.equal(holds.size, 0, 'reconoce el eco');
    assert.deepEqual(salida.expired, []);
  });

  test('pero un segundo de diferencia sigue siendo otra fecha', () => {
    const holds = conHold({ snoozedUntil: '2026-09-25T16:11:53.000Z' }, 10_000);

    applyHolds([conversacion({ snoozedUntil: '2026-09-25T16:11:54.000Z' })], holds, 5000);

    assert.equal(holds.size, 1);
  });

  test('las etiquetas se comparan por valor, no por identidad de array', () => {
    // `labels` es un ARRAY: el servidor devuelve otro objeto con el mismo
    // contenido, y comparar por `===` dejaría el hold colgado hasta vencer.
    const holds = conHold({ labels: ['facturación'] }, 10_000);
    const filas = [conversacion({ labels: ['facturación'] })];

    applyHolds(filas, holds, 5000);

    assert.equal(holds.size, 0, 'reconoce el eco aunque el array sea otro');
  });
});

describe('anchorSelected — no desmontar el hilo que el agente está leyendo', () => {
  test('si la abierta se sale del filtro, se queda y se avisa', () => {
    const previas = [conversacion({ id: 'abierta' })];

    const salida = anchorSelected([], 'abierta', previas);

    assert.deepEqual(salida.rows.map((c) => c.id), ['abierta']);
    assert.equal(salida.outOfFilterId, 'abierta');
  });

  test('si sigue cumpliendo el filtro, no se toca nada', () => {
    const filas = [conversacion({ id: 'abierta' })];

    const salida = anchorSelected(filas, 'abierta', []);

    assert.equal(salida.rows, filas);
    assert.equal(salida.outOfFilterId, null);
  });

  test('sin nada abierto, tampoco', () => {
    const filas = [conversacion()];

    assert.equal(anchorSelected(filas, null, []).outOfFilterId, null);
  });

  test('si no está ni en la página nueva ni en la vieja, no se inventa', () => {
    const salida = anchorSelected([], 'fantasma', []);

    assert.deepEqual(salida.rows, []);
    assert.equal(salida.outOfFilterId, null);
  });
});

describe('ghostOf — la burbuja que ocupa el sitio mientras el eco llega', () => {
  test('sale saliente, con fecha real y respetando lo de nota interna', () => {
    const fantasma = ghostOf(pendiente({ isPrivate: true, state: 'sending' }));

    assert.equal(fantasma.messageType, 'OUTGOING');
    assert.equal(fantasma.isPrivate, true, 'una nota no puede pintarse como mensaje');
    assert.equal(fantasma.localState, 'sending');
    // Con `sentAt` nulo el hilo pintaría un separador de día en blanco.
    assert.ok(!Number.isNaN(Date.parse(fantasma.sentAt as string)));
  });

  test('su id no puede chocar con uno del espejo', () => {
    assert.ok(ghostOf(pendiente()).id.startsWith('pending:'));
  });

  test('a los diez minutos sin eco pasa a «sin confirmar», no a «enviando»', () => {
    assert.equal(ghostOf(pendiente({ state: 'unconfirmed' })).localState, 'unconfirmed');
  });

  test('si respondió citando, la cita se ve desde el primer momento (#293)', () => {
    assert.equal(ghostOf(pendiente({ inReplyToId: 41 })).inReplyToId, 41);
    assert.equal(ghostOf(pendiente()).inReplyToId, null);
  });
});

// #8: las transiciones de los pendientes y de los holds, que vivían dentro de la
// bandeja como `setState` en línea y ahora son funciones puras.

describe('agePending — los pendientes envejecen en cada latido', () => {
  const creado = Date.parse('2026-09-09T10:00:00.000Z');

  test('sin cambios, el mismo array: con la bandeja quieta no hay repintado', () => {
    const lista = [pendiente({ state: 'sending' }), pendiente({ key: 'p2', state: 'sent' })];

    assert.equal(agePending(lista, creado + 1000), lista);

    const vacio: Pending[] = [];

    assert.equal(agePending(vacio, creado), vacio);
  });

  test('un enviado sin eco pasa a «sin confirmar» tras el margen', () => {
    const lista = [pendiente({ state: 'sent' })];
    const [despues] = agePending(lista, creado + ECHO_GRACE_MS + 1);

    assert.equal(despues.state, 'unconfirmed');
    // Los que siguen enviándose no: todavía no se sabe si salieron.
    assert.equal(agePending([pendiente({ state: 'sending' })], creado + ECHO_GRACE_MS + 1)[0].state, 'sending');
  });

  test('a los diez minutos se retira, esté como esté', () => {
    const lista = [pendiente({ state: 'unconfirmed' }), pendiente({ key: 'p2', createdAt: creado + 60_000 })];

    assert.deepEqual(
      agePending(lista, creado + PENDING_MAX_AGE_MS).map((entry) => entry.key),
      ['p2'],
    );
  });
});

describe('prunePendingFor — el eco retira su burbuja, solo en su conversación', () => {
  test('retira el que ya volvió y deja el resto', () => {
    const lista = [
      pendiente({ key: 'p1', chatwootMessageId: 101 }),
      pendiente({ key: 'p2', chatwootMessageId: 102 }),
      pendiente({ key: 'p3', conversationId: 'otra', chatwootMessageId: 101 }),
    ];
    const hilo = [mensaje({ id: 'm101', chatwootMessageId: 101 })];

    assert.deepEqual(
      prunePendingFor(lista, 'c1', hilo).map((entry) => entry.key),
      ['p2', 'p3'],
    );
  });

  test('sin nada que retirar, el mismo array', () => {
    const lista = [pendiente({ chatwootMessageId: 101 })];

    assert.equal(prunePendingFor(lista, 'c1', []), lista);
    assert.equal(prunePendingFor(lista, 'otra', [mensaje({ chatwootMessageId: 101 })]), lista);
  });
});

describe('failPendingIn y confirmPendingIn — cómo acaba un envío', () => {
  const lista = [pendiente({ key: 'p1', state: 'sending' }), pendiente({ key: 'p2', state: 'sending' })];

  test('al fallar se quita, que el agente sepa que no salió', () => {
    assert.deepEqual(failPendingIn(lista, 'p1', false).map((entry) => entry.key), ['p2']);
  });

  test('si ni contestó y se pidió conservarla, queda «sin confirmar»: repetirla podría duplicarla', () => {
    const despues = failPendingIn(lista, 'p1', true);

    assert.deepEqual(despues.map((entry) => [entry.key, entry.state]), [
      ['p1', 'unconfirmed'],
      ['p2', 'sending'],
    ]);
  });

  test('al aceptarlo Chatwoot, «enviado» y con su id para cotejar el eco', () => {
    const [primero, segundo] = confirmPendingIn(lista, 'p1', 555);

    assert.equal(primero.state, 'sent');
    assert.equal(primero.chatwootMessageId, 555);
    assert.equal(segundo, lista[1]);
  });
});

describe('holdFor — el cambio optimista y lo que había debajo', () => {
  test('guarda solo los campos que toca, con su valor de antes', () => {
    const fila = conversacion({ status: 'open', priority: 'HIGH' });

    assert.deepEqual(holdFor(fila, { status: 'resolved' }, 1000), {
      values: { status: 'resolved' },
      before: { status: 'open' },
      until: 1000 + HOLD_MS,
    });
  });

  test('sin fila, lo de antes es vacío', () => {
    assert.deepEqual(holdFor(undefined, { priority: 'LOW' }, 0).before, { priority: null });
  });
});
