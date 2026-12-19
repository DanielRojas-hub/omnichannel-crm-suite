import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { toEpochSeconds } from 'src/logic-functions/handlers/chatwoot/operations';
import { type SnoozePreset, snoozeUntil, whenLabel } from 'src/ui/snooze';

// Chatwoot lee `snoozed_until` con `DateTime.strptime(x, '%s')`, o sea siempre
// como segundos Unix. Mandarle un ISO no da error: se queda con los dígitos de
// delante. Medido — `2026-09-10T13:00:00.000Z` se guardó como 1970-01-01
// 00:33:46, que son 2026 segundos, y la conversación se despertó al instante.

describe('toEpochSeconds', () => {
  test('un ISO se convierte a segundos, no a milisegundos', () => {
    // El fallo de un factor 1000 aquí pospone hasta el año 57.000 y tampoco
    // daría error.
    const segundos = toEpochSeconds('2026-09-10T13:00:00.000Z');

    assert.equal(segundos, 1789045200);
    // Y la constante se comprueba a sí misma: escrita a mano me salió un día
    // más, y sin esta vuelta la prueba habría sido roja por mi aritmética en vez
    // de por el código.
    assert.equal(
      new Date((segundos as number) * 1000).toISOString(),
      '2026-09-10T13:00:00.000Z',
    );
  });

  test('acepta segundos ya en número', () => {
    assert.equal(toEpochSeconds(1789045200), 1789045200);
  });

  test('y en texto, sin pasarlos por el parser de fechas', () => {
    // `Date.parse('1789000000')` no es NaN: lo lee como el **año 1789**. Sin la
    // rama de dígitos, unos segundos en texto acabarían en el siglo XVIII.
    assert.equal(toEpochSeconds('1789000000'), 1789000000);
  });

  test('recorta los espacios de los lados', () => {
    assert.equal(toEpochSeconds('  2026-09-10T13:00:00.000Z  '), 1789045200);
  });

  test('lo que no es una fecha devuelve null, para poder rechazarlo', () => {
    assert.equal(toEpochSeconds('mañana por la tarde'), null);
    assert.equal(toEpochSeconds(''), null);
    assert.equal(toEpochSeconds('   '), null);
  });

  test('ni cero ni negativos: son «sin fecha» disfrazados', () => {
    assert.equal(toEpochSeconds(0), null);
    assert.equal(toEpochSeconds(-5), null);
    assert.equal(toEpochSeconds('0'), null);
  });

  test('ni NaN ni infinito', () => {
    assert.equal(toEpochSeconds(Number.NaN), null);
    assert.equal(toEpochSeconds(Number.POSITIVE_INFINITY), null);
  });

  test('los milisegundos se descartan hacia abajo, no se redondean', () => {
    assert.equal(toEpochSeconds('2026-09-10T13:00:00.999Z'), 1789045200);
  });
});

// La fecha la elige la interfaz (#12, #13) con las reglas de Chatwoot
// (`snoozeHelpers.js`), en la hora local de quien pospone. Las fechas se
// construyen con componentes locales para que la prueba no dependa de la zona
// horaria de la máquina.
//
// Los casos de «la semana que viene» y «el mes que viene» salen de ejecutar el
// código de Chatwoot con date-fns el 2026-09-16, y los de 2023, de su propia spec
// (`helper/specs/snoozeHelpers.spec.js`).

const local = (año: number, mes: number, dia: number, hora = 0, minuto = 0) =>
  new Date(año, mes - 1, dia, hora, minuto);

/** [año, mes, día, hora, minuto, día de la semana (0 = domingo)] */
const partes = (fecha: Date) => [
  fecha.getFullYear(),
  fecha.getMonth() + 1,
  fecha.getDate(),
  fecha.getHours(),
  fecha.getMinutes(),
  fecha.getDay(),
];

describe('snoozeUntil — la misma aritmética que Chatwoot, no una parecida', () => {
  test('una hora: ahora más una hora, al minuto', () => {
    const ahora = local(2026, 9, 16, 14, 37);

    assert.equal(snoozeUntil('hour', ahora).getTime() - ahora.getTime(), 60 * 60 * 1000);
  });

  test('en segundos enteros, como lo guarda Chatwoot: si no, el cambio no se reconoce al llegar (#223)', () => {
    const ahora = new Date(local(2026, 9, 16, 14, 37).getTime() + 53_437);
    const hasta = snoozeUntil('hour', ahora);

    assert.equal(hasta.getMilliseconds(), 0);
    assert.equal(hasta.getTime() - ahora.getTime(), 60 * 60 * 1000 - 437);
  });

  test('mañana es mañana **a las nueve**, no a la hora actual, también a fin de mes', () => {
    assert.deepEqual(partes(snoozeUntil('tomorrow', local(2026, 9, 16, 23, 50))), [2026, 9, 17, 9, 0, 4]);
    assert.deepEqual(partes(snoozeUntil('tomorrow', local(2026, 9, 30, 8, 0))), [2026, 10, 1, 9, 0, 4]);
  });

  test('la semana que viene: el lunes de la semana siguiente a las 9:00', () => {
    // Del miércoles 9, el lunes 14; del lunes 14 y del sábado 19, el lunes 21.
    assert.deepEqual(partes(snoozeUntil('next-week', local(2026, 9, 9, 15, 30))), [2026, 9, 14, 9, 0, 1]);
    assert.deepEqual(partes(snoozeUntil('next-week', local(2026, 9, 14, 15, 30))), [2026, 9, 21, 9, 0, 1]);
    assert.deepEqual(partes(snoozeUntil('next-week', local(2026, 9, 19, 10))), [2026, 9, 21, 9, 0, 1]);
    // La spec de Chatwoot: del viernes 16 y del sábado 3 de junio de 2023.
    assert.deepEqual(partes(snoozeUntil('next-week', local(2023, 6, 16))), [2023, 6, 19, 9, 0, 1]);
    assert.deepEqual(partes(snoozeUntil('next-week', local(2023, 6, 3))), [2023, 6, 5, 9, 0, 1]);
  });

  test('desde un domingo, no el lunes de mañana sino el de ocho días después', () => {
    // Las semanas empiezan en domingo, como `startOfWeek` de date-fns sin
    // opciones. Hubo aquí una copia que daba el lunes de mañana y decía ser la
    // de Chatwoot; ejecutar el upstream dice que no.
    assert.deepEqual(partes(snoozeUntil('next-week', local(2026, 9, 13, 15, 30))), [2026, 9, 21, 9, 0, 1]);
    assert.deepEqual(partes(snoozeUntil('next-week', local(2026, 9, 20, 23, 59))), [2026, 9, 28, 9, 0, 1]);
  });

  test('el mes que viene: el primer lunes del mes siguiente a las 9:00', () => {
    assert.deepEqual(partes(snoozeUntil('next-month', local(2026, 9, 16, 10))), [2026, 10, 5, 9, 0, 1]);
    // El día 1 es domingo: el lunes 2.
    assert.deepEqual(partes(snoozeUntil('next-month', local(2026, 1, 31, 10))), [2026, 2, 2, 9, 0, 1]);
    // Y en diciembre, el año siguiente.
    assert.deepEqual(partes(snoozeUntil('next-month', local(2026, 12, 15, 10))), [2027, 1, 4, 9, 0, 1]);
    // La spec de Chatwoot: del 21 de junio y del 28 de febrero de 2023.
    assert.deepEqual(partes(snoozeUntil('next-month', local(2023, 6, 21))), [2023, 7, 3, 9, 0, 1]);
    assert.deepEqual(partes(snoozeUntil('next-month', local(2023, 2, 28))), [2023, 3, 6, 9, 0, 1]);
  });

  test('si el día 1 ya es lunes, ese mismo lunes', () => {
    assert.deepEqual(partes(snoozeUntil('next-month', local(2027, 1, 20, 10))), [2027, 2, 1, 9, 0, 1]);
  });

  test('siempre devuelve una fecha futura, también un lunes por la noche', () => {
    // Un `(8 - día) % 7` sin cuidado da 0 en lunes: «la semana que viene» sería
    // hoy a las nueve, una fecha ya pasada, o sea no posponer nada.
    const presets: SnoozePreset[] = ['hour', 'tomorrow', 'next-week', 'next-month'];

    for (const preset of presets) {
      for (const dia of [7, 8, 9, 10, 11, 12, 13, 28, 29, 30]) {
        const ahora = local(2026, 9, dia, 23, 45);

        assert.ok(
          snoozeUntil(preset, ahora).getTime() > ahora.getTime(),
          `${preset} el día ${dia} devolvió una fecha pasada`,
        );
      }
    }
  });

  test('no toca la fecha que recibe', () => {
    const ahora = local(2026, 9, 16, 14, 37);
    const antes = ahora.getTime();

    for (const preset of ['hour', 'tomorrow', 'next-week', 'next-month'] as const) snoozeUntil(preset, ahora);

    assert.equal(ahora.getTime(), antes);
  });

  test('lo que manda el comando llega a Chatwoot como segundos enteros', () => {
    // El comando manda `toISOString()` y la operación lo pasa a segundos Unix.
    const hasta = snoozeUntil('next-week', local(2026, 9, 16, 14, 37));

    assert.equal(toEpochSeconds(hasta.toISOString()), hasta.getTime() / 1000);
  });
});

describe('whenLabel — cuándo vuelve, sin que «el lunes» engañe', () => {
  const miercoles = local(2026, 9, 16, 15, 11);
  // El idioma se fija aquí para no depender del ICU de quien corra las pruebas;
  // lo que se prueba es qué caso elige, no cómo se escribe la fecha.
  const cuando = (fecha: Date, ahora: Date) => whenLabel(fecha, ahora, 'en-GB');

  test('hoy y mañana, por su nombre', () => {
    assert.equal(cuando(snoozeUntil('hour', miercoles), miercoles), 'today at 16:11');
    assert.equal(cuando(snoozeUntil('tomorrow', miercoles), miercoles), 'tomorrow at 09:00');
  });

  test('una hora que cruza la medianoche ya es mañana', () => {
    const noche = local(2026, 9, 16, 23, 30);

    assert.equal(cuando(snoozeUntil('hour', noche), noche), 'tomorrow at 00:30');
  });

  test('dentro de la semana, el día basta', () => {
    assert.equal(cuando(snoozeUntil('next-week', miercoles), miercoles), 'on Monday at 09:00');
  });

  test('un domingo, «la semana que viene» lleva la fecha: no es el lunes de mañana', () => {
    const domingo = local(2026, 9, 13, 15, 30);

    assert.equal(
      cuando(snoozeUntil('next-week', domingo), domingo),
      'on Monday 21 September at 09:00',
    );
  });

  test('el mes que viene, con la fecha', () => {
    assert.equal(
      cuando(snoozeUntil('next-month', miercoles), miercoles),
      'on Monday 5 October at 09:00',
    );
  });

  test('a siete días justos, también con la fecha', () => {
    // «El miércoles» dicho un miércoles sería hoy.
    assert.equal(cuando(local(2026, 9, 23, 9), miercoles), 'on Wednesday 23 September at 09:00');
  });
});
