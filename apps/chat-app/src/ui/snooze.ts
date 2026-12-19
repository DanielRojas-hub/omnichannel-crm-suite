import { t } from 'twenty-sdk/front-component';

// Posponer con fecha, con la aritmética de Chatwoot
// (`app/javascript/dashboard/helper/snoozeHelpers.js`), en la hora local de quien
// pospone. Lo usan los comandos de conversaciones (#13) y de avisos (#12).
//
// Los valores salen del upstream, no de lo que parecería razonable: mañana y las
// demás fechas son a las 9:00, no a la hora actual. Un agente que use las dos
// interfaces vería fechas distintas para el mismo botón si esto se inventara.

/** Las salidas con fecha de Chatwoot que se pueden pedir sin una fecha libre: el sandbox no pinta un selector. */
export type SnoozePreset = 'hour' | 'tomorrow' | 'next-week' | 'next-month';

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

const aLasNueve = (fecha: Date): Date => {
  fecha.setHours(9, 0, 0, 0);

  return fecha;
};

/**
 * Cuándo vuelve lo pospuesto.
 *
 *   · una hora: ahora más una hora;
 *   · mañana: el día siguiente a las 9;
 *   · la semana que viene: el lunes de la semana siguiente a las 9. Las semanas
 *     empiezan en domingo, como `startOfWeek` de date-fns por defecto, así que
 *     desde un domingo no es el lunes de mañana sino el de ocho días después;
 *   · el mes que viene: el primer lunes del mes siguiente a las 9 (el día 1 si
 *     cae en lunes).
 */
export const snoozeUntil = (preset: SnoozePreset, now: Date = new Date()): Date => {
  // En segundos enteros: Chatwoot guarda el pospuesto en segundos, y con los
  // milisegundos el valor optimista nunca coincidía con el del espejo. El
  // cambio caducaba a los diez segundos con un error falso (#223).
  if (preset === 'hour') return new Date(Math.floor((now.getTime() + HORA) / 1000) * 1000);

  if (preset === 'next-month') {
    const primero = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    primero.setDate(primero.getDate() + ((8 - primero.getDay()) % 7));

    return aLasNueve(primero);
  }

  const dia = new Date(now);

  if (preset === 'tomorrow') {
    dia.setDate(dia.getDate() + 1);

    return aLasNueve(dia);
  }

  // El domingo de la semana que viene (`+ 7 - getDay()`), y un día más.
  dia.setDate(dia.getDate() + 8 - dia.getDay());

  return aLasNueve(dia);
};

const diasEntre = (desde: Date, hasta: Date): number => {
  const a = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  const b = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate());

  // Redondeado: un día con cambio de hora dura 23 o 25 horas.
  return Math.round((b.getTime() - a.getTime()) / DIA);
};

/**
 * Cuándo vuelve, dicho para el aviso en pantalla, no para guardar: «hoy a las
 * 16:11», «mañana a las 09:00», «el lunes a las 09:00» dentro de la semana y,
 * más lejos, con la fecha: «el lunes 5 de octubre a las 09:00».
 *
 * La fecha no es adorno. «El mes que viene» cae a varias semanas, y «la semana
 * que viene» pedida un domingo es el lunes de dentro de ocho días: en los dos
 * casos, «el lunes» a secas se lee como el más cercano, que no es.
 *
 * `locale` sin valor deja que lo ponga el entorno, que es lo que quiere un
 * agente; las pruebas lo fijan para no depender del ICU de quien las corra.
 */
export const whenLabel = (fecha: Date, now: Date = new Date(), locale?: string): string => {
  try {
    const hora = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(fecha);
    const dias = diasEntre(now, fecha);

    if (dias === 0) return t('today at {time}', { time: hora });
    if (dias === 1) return t('tomorrow at {time}', { time: hora });

    const dia = new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(fecha);

    if (dias > 1 && dias < 7) return t('on {day} at {time}', { day: dia, time: hora });

    const fechaCorta = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(fecha);

    return t('on {day} {date} at {time}', { day: dia, date: fechaCorta, time: hora });
  } catch {
    return fecha.toISOString();
  }
};
