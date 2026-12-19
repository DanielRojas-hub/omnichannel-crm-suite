import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  toIsoDate,
  toIsoDateOrNull,
  toIsoSecondsOrNull,
} from 'src/logic-functions/handlers/chatwoot-webhook/dates';

// Chatwoot mezcla epoch en segundos e ISO en el mismo payload, y `nil.to_i` en
// Ruby es 0: un `waiting_since` vacío llega como `0`, que es una fecha válida y
// falsa. Sin esto, el CRM se llena de conversaciones esperando desde 1970.

describe('toIsoDateOrNull', () => {
  test('epoch en segundos', () => {
    assert.equal(toIsoDateOrNull(1788912000), '2026-09-09T00:00:00.000Z');
  });

  test('el 0 de nil.to_i es «no hay fecha», no 1970', () => {
    assert.equal(toIsoDateOrNull(0), null);
  });

  test('negativos tampoco significan nada', () => {
    assert.equal(toIsoDateOrNull(-5), null);
  });

  test('ISO se normaliza a ISO con milisegundos', () => {
    assert.equal(toIsoDateOrNull('2026-09-09T10:00:00Z'), '2026-09-09T10:00:00.000Z');
    assert.equal(toIsoDateOrNull('2026-09-09T10:00:00.000+02:00'), '2026-09-09T08:00:00.000Z');
  });

  test('vacío, espacios, basura, nulo: null', () => {
    assert.equal(toIsoDateOrNull(''), null);
    assert.equal(toIsoDateOrNull('   '), null);
    assert.equal(toIsoDateOrNull('ayer'), null);
    assert.equal(toIsoDateOrNull(null), null);
    assert.equal(toIsoDateOrNull(undefined), null);
  });
});

describe('toIsoDate — para lo que siempre tiene que valer algo', () => {
  test('con dato, el dato', () => {
    assert.equal(toIsoDate(1788912000), '2026-09-09T00:00:00.000Z');
  });

  test('sin dato, el ahora, que es mejor que dejar la conversación sin ordenar', () => {
    const antes = Date.now();
    const salida = Date.parse(toIsoDate(undefined));

    assert.ok(salida >= antes - 1000 && salida <= Date.now() + 1000);
  });
});

// LAS DOS PRECISIONES DE LA MISMA FECHA (#149)
//
// `first_reply_created_at` es el único campo que Chatwoot serializa distinto
// según la puerta: el webhook manda el datetime entero (ISO con milisegundos) y
// la API REST lo pasa por `.to_i` (segundos). Comparados como instantes son dos
// fechas distintas, así que el espejo reescribía el campo cada vez que llegaba
// por la otra puerta: 77 entradas en una sola conversación, medidas en tcs.
describe('toIsoSecondsOrNull — la fecha de primera respuesta, al segundo', () => {
  const MISMO_INSTANTE = '2026-09-06T12:19:46.000Z';

  test('el webhook, con milisegundos, y la REST, en segundos, dan lo mismo', () => {
    assert.equal(toIsoSecondsOrNull('2026-09-06T12:19:46.229Z'), MISMO_INSTANTE);
    assert.equal(toIsoSecondsOrNull(1788697186), MISMO_INSTANTE);
    assert.equal(
      toIsoSecondsOrNull('2026-09-06T12:19:46.229Z'),
      toIsoSecondsOrNull(1788697186),
    );
  });

  test('trunca hacia abajo, no redondea: 46,9 s sigue siendo el segundo 46', () => {
    assert.equal(toIsoSecondsOrNull('2026-09-06T12:19:46.999Z'), MISMO_INSTANTE);
  });

  test('lo que no es fecha sigue siendo null, como en toIsoDateOrNull', () => {
    // El 0 de `nil.to_i` en Ruby, que es una fecha válida y falsa.
    assert.equal(toIsoSecondsOrNull(0), null);
    assert.equal(toIsoSecondsOrNull(''), null);
    assert.equal(toIsoSecondsOrNull(null), null);
    assert.equal(toIsoSecondsOrNull(undefined), null);
  });
});
