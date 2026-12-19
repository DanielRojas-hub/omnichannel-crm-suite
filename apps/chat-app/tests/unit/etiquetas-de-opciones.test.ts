import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import conversation from 'src/objects/chat-conversation.object';
import { priorityLabel, slaLabel, statusLabel } from 'src/ui/chat-format';

// LA FICHA Y LA BANDEJA DICEN LO MISMO DE LA MISMA CONVERSACIÓN
//
// El mismo estado se escribe en dos sitios: la opción del SELECT, que pinta la
// ficha, y `statusLabel`/`priorityLabel`, que pintan la bandeja. El SDK **no
// traduce las opciones de un SELECT** —el catálogo no tiene sección para
// ellas—, así que la única forma de que no se contradigan es que la cadena
// fuente sea la misma.
//
// Esto no es teórico: la prioridad MEDIUM se quedó con `label: 'Media'` cuando
// todo lo demás pasó a inglés, porque «Media» también es una palabra inglesa y
// ningún barrido la señaló. La bandeja decía «Medium» y la ficha, al lado,
// «Media».
//
// Desde el 2026-10-22 la opción lleva los dos idiomas, como las etapas de
// Subscriptions: «Abierta · Open». La mitad en español es la traducción del
// catálogo de la misma cadena que pinta la bandeja, así que siguen diciendo lo
// mismo.

const catalogo = JSON.parse(readFileSync(new URL('../../locales/es-ES.json', import.meta.url), 'utf8')) as Record<string, unknown>;

/** «Abierta · Open»: el español del catálogo y la cadena fuente de la bandeja. */
const enLosDos = (ingles: string): string => {
  const espanol = catalogo[ingles];

  assert.equal(typeof espanol, 'string', `«${ingles}» no está en el catálogo en español`);

  return espanol === ingles ? ingles : `${espanol} · ${ingles}`;
};

type Campo = { name?: string; options?: { value: string; label: string }[] };

const opciones = (nombre: string) => {
  const campos =
    (conversation as unknown as { config: { fields?: Campo[] } }).config.fields ?? [];
  const campo = campos.find((f) => f.name === nombre);

  assert.ok(campo, `el campo ${nombre} ya no existe`);
  assert.ok(Array.isArray(campo.options), `${nombre} ya no es un SELECT`);

  return campo.options;
};

describe('las opciones del SELECT y las etiquetas de la interfaz no se contradicen', () => {
  test('el estado', () => {
    for (const { value, label } of opciones('status')) {
      assert.equal(enLosDos(statusLabel(value)), label, `status ${value}`);
    }
  });

  test('la prioridad', () => {
    for (const { value, label } of opciones('priority')) {
      assert.equal(enLosDos(priorityLabel(value)), label, `priority ${value}`);
    }
  });

  // La bandeja pinta el chip con «SLA» delante («SLA vencido»), porque en una
  // fila suelta no se sabe de qué es; en la ficha ya lo dice el campo «Estado
  // del SLA». Fuera ese prefijo, las dos mitades son las mismas palabras.
  test('el estado del SLA', () => {
    for (const { value, label } of opciones('slaState')) {
      const [espanol, ingles] = label.split(' · ');

      assert.ok(espanol && ingles, `slaState ${value} no lleva los dos idiomas: «${label}»`);

      const chip = slaLabel(value);

      // ON_TIME no tiene chip: en una bandeja sana lo llevarían todas las filas.
      if (chip === null) continue;
      assert.equal(chip, `SLA ${ingles.toLowerCase()}`, `slaState ${value}, en inglés`);
      assert.equal(catalogo[chip], `SLA ${espanol.toLowerCase()}`, `slaState ${value}, en español`);
    }
  });
});
