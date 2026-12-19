import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, test } from 'node:test';

// NINGUNA PRUEBA LLEVA UN NÚMERO DE TELÉFONO
//
// Regla del repo (ver CLAUDE.md): no se crean números de teléfono en las pruebas.
// Números inventados «de ficción» para personas de prueba resultaron ser de gente
// real, y los workflows les mandaron avisos por WhatsApp que Twilio marcó como
// entregados y leídos. El único número con el que se puede probar lo da el dueño y
// no está en el repo.
//
// Esta prueba recorre las pruebas, las sondas y los scripts de las dos apps y falla
// si encuentra algo con forma de teléfono: un `+` seguido de 8 a 15 dígitos, un
// `whatsapp:+…`, o una cadena de 8 o más dígitos en un campo de teléfono o pasada a
// `toE164`. Una fecha, un id o un importe no tienen esa forma y no la disparan.

const RAIZ = join(import.meta.dirname, '..', '..', '..', '..');

const CARPETAS = [
  'apps/chat-app/tests',
  'apps/chat-app/scripts',
  'apps/subscriptions-app/tests',
  'apps/subscriptions-app/scripts',
  'tests',
  'scripts',
];

const ESTE_FICHERO = relative(RAIZ, import.meta.filename);

const ficheros = (carpeta: string): string[] => {
  const ruta = join(RAIZ, carpeta);

  try {
    return readdirSync(ruta).flatMap((entrada) => {
      if (entrada === 'node_modules') return [];

      const completa = join(ruta, entrada);

      return statSync(completa).isDirectory()
        ? ficheros(relative(RAIZ, completa))
        : /\.(ts|tsx|mjs|js|json)$/.test(entrada)
          ? [relative(RAIZ, completa)]
          : [];
    });
  } catch {
    return [];
  }
};

const FORMAS: { nombre: string; patron: RegExp }[] = [
  { nombre: 'número internacional', patron: /\+\d(?:[\s-]?\d){7,14}(?!\d)/g },
  { nombre: 'número de WhatsApp', patron: /whatsapp:\+?\d/g },
  {
    nombre: 'dígitos en un campo de teléfono',
    patron: /(?:phone|phone_?number|primaryPhoneNumber|telefono|teléfono)["']?\s*[:=]\s*["'`][^"'`]*\d(?:[\s-]?\d){7,}/gi,
  },
  { nombre: 'dígitos pasados a toE164', patron: /toE164\([^)]*\d(?:[\s-]?\d){6,}/g },
];

describe('sin teléfonos en las pruebas', () => {
  test('ninguna prueba, sonda ni script lleva un número de teléfono', () => {
    const hallazgos: string[] = [];

    for (const fichero of CARPETAS.flatMap(ficheros)) {
      if (fichero === ESTE_FICHERO) continue;

      const lineas = readFileSync(join(RAIZ, fichero), 'utf8').split('\n');

      lineas.forEach((linea, indice) => {
        for (const { nombre, patron } of FORMAS) {
          for (const coincidencia of linea.matchAll(patron)) {
            hallazgos.push(`${fichero}:${indice + 1} — ${nombre}: ${coincidencia[0]}`);
          }
        }
      });
    }

    assert.deepEqual(
      hallazgos,
      [],
      `hay números de teléfono en las pruebas; usá un marcador (+NUMERO) o pocos dígitos, nunca un número (CLAUDE.md):\n${hallazgos.join('\n')}`,
    );
  });

  test('la prueba ve de verdad lo que busca', () => {
    // Si las formas dejaran de reconocer un teléfono, la prueba de arriba pasaría
    // en verde sin mirar nada. Se construyen aquí por partes para que este fichero
    // no lleve ninguno escrito.
    const ejemplos = [
      `+${'1'.repeat(11)}`,
      `whatsapp:+${'2'.repeat(10)}`,
      `phone: '${'3'.repeat(10)}'`,
      `toE164(null, '${'4'.repeat(10)}')`,
    ];

    for (const ejemplo of ejemplos) {
      assert.ok(
        FORMAS.some(({ patron }) => new RegExp(patron.source, patron.flags).test(ejemplo)),
        `no reconoce ${ejemplo.replace(/\d/g, '#')}`,
      );
    }

    for (const noTelefono of ['2026-09-12T10:00:00.000Z', '13000000', '1788566400', '+58', "toE164('+58', '1 2-3')"]) {
      assert.ok(
        !FORMAS.some(({ patron }) => new RegExp(patron.source, patron.flags).test(noTelefono)),
        `confunde ${noTelefono} con un teléfono`,
      );
    }
  });
});
