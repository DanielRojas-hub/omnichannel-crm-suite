import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';

import { evaluateSla } from 'src/logic-functions/handlers/chatwoot/sla';

// El semáforo de SLA. Es de lo poco en que este producto le gana a Chatwoot CE
// —allí es de pago— y hasta ahora no tenía una prueba: los umbrales del 75 % y
// los dos plazos distintos solo se habían mirado a mano.

const ahora = new Date('2026-09-09T12:00:00.000Z');
const hace = (minutos: number) => new Date(ahora.getTime() - minutos * 60_000).toISOString();

describe('evaluateSla', () => {
  afterEach(() => {
    delete process.env.CHAT_SLA_FIRST_RESPONSE_MINUTES;
    delete process.env.CHAT_SLA_NEXT_RESPONSE_MINUTES;
  });

  test('una conversación resuelta no espera a nadie', () => {
    assert.deepEqual(evaluateSla({ status: 'resolved', waitingSince: hace(500) }, ahora), {
      slaDueAt: null,
      slaState: null,
    });
  });

  test('sin waitingSince tampoco: nadie está esperando', () => {
    assert.deepEqual(evaluateSla({ status: 'open', waitingSince: null }, ahora), {
      slaDueAt: null,
      slaState: null,
    });
    assert.deepEqual(evaluateSla({ status: 'open', waitingSince: 'no es una fecha' }, ahora), {
      slaDueAt: null,
      slaState: null,
    });
  });

  test('primera respuesta: 60 minutos por defecto, y el semáforo en tres tramos', () => {
    const conEspera = (minutos: number) =>
      evaluateSla({ status: 'open', waitingSince: hace(minutos), firstReplyAt: null }, ahora);

    assert.equal(conEspera(10).slaState, 'ON_TIME');
    assert.equal(conEspera(44).slaState, 'ON_TIME');
    // A partir del 75 % del plazo está por vencer.
    assert.equal(conEspera(45).slaState, 'DUE_SOON');
    assert.equal(conEspera(59).slaState, 'DUE_SOON');
    assert.equal(conEspera(60).slaState, 'BREACHED');
    assert.equal(conEspera(600).slaState, 'BREACHED');
  });

  test('el plazo vence exactamente a los minutos del presupuesto', () => {
    const salida = evaluateSla(
      { status: 'open', waitingSince: hace(10), firstReplyAt: null },
      ahora,
    );

    assert.equal(salida.slaDueAt, new Date(ahora.getTime() + 50 * 60_000).toISOString());
  });

  test('con primera respuesta ya dada, el plazo es el de las siguientes: 120 por defecto', () => {
    const conEspera = (minutos: number) =>
      evaluateSla({ status: 'open', waitingSince: hace(minutos), firstReplyAt: hace(1000) }, ahora);

    assert.equal(conEspera(89).slaState, 'ON_TIME');
    assert.equal(conEspera(90).slaState, 'DUE_SOON');
    assert.equal(conEspera(120).slaState, 'BREACHED');
  });

  test('los plazos se leen de las variables de la app', () => {
    process.env.CHAT_SLA_FIRST_RESPONSE_MINUTES = '10';
    process.env.CHAT_SLA_NEXT_RESPONSE_MINUTES = '20';

    assert.equal(
      evaluateSla({ status: 'open', waitingSince: hace(10), firstReplyAt: null }, ahora).slaState,
      'BREACHED',
    );
    assert.equal(
      evaluateSla({ status: 'open', waitingSince: hace(10), firstReplyAt: hace(100) }, ahora)
        .slaState,
      'ON_TIME',
    );
  });

  test('una variable que no es un número positivo cae al valor por defecto', () => {
    process.env.CHAT_SLA_FIRST_RESPONSE_MINUTES = 'una hora';

    assert.equal(
      evaluateSla({ status: 'open', waitingSince: hace(59), firstReplyAt: null }, ahora).slaState,
      'DUE_SOON',
    );

    process.env.CHAT_SLA_FIRST_RESPONSE_MINUTES = '0';

    assert.equal(
      evaluateSla({ status: 'open', waitingSince: hace(59), firstReplyAt: null }, ahora).slaState,
      'DUE_SOON',
    );
  });

  // Cambió en #221. Antes contaban igual que abierta, pero las vistas de SLA y
  // el tablero «Atención» solo miran lo abierto: el barrido avisaba de algo que
  // ninguna vista enseñaba. En espera, el reloj se para, como en cualquier mesa
  // de soporte.
  test('pendiente y pospuesta paran el reloj: el agente la dejó en espera', () => {
    assert.deepEqual(evaluateSla({ status: 'pending', waitingSince: hace(61) }, ahora), { slaDueAt: null, slaState: null });
    assert.deepEqual(evaluateSla({ status: 'SNOOZED', waitingSince: hace(61) }, ahora), { slaDueAt: null, slaState: null });
  });

  test('al volver a abrirse, cuenta otra vez desde que el cliente espera', () => {
    assert.equal(evaluateSla({ status: 'open', waitingSince: hace(61) }, ahora).slaState, 'BREACHED');
  });

  test('una conversación que ya no existe en Chatwoot no espera a nadie (#221)', () => {
    assert.deepEqual(evaluateSla({ status: 'OPEN', waitingSince: hace(61), isLive: false }, ahora), { slaDueAt: null, slaState: null });
  });
});

describe('evaluateSla con el estado del espejo (#72)', () => {
  test('RESOLVED, en MAYÚSCULAS, tampoco espera a nadie', () => {
    const ahora = new Date('2026-09-16T12:00:00.000Z');

    assert.deepEqual(
      evaluateSla({ status: 'RESOLVED', waitingSince: '2026-09-16T10:00:00.000Z' }, ahora),
      { slaDueAt: null, slaState: null },
    );
  });
});
