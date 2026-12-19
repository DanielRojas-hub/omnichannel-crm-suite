import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, test } from 'node:test';

// LO QUE EL AGENTE NO LEE NO SE PIDE DESDE LA INTERFAZ
//
// Los componentes y los formularios consultan con el token de quien los usa, y
// Twenty rechaza la consulta entera si pide un campo que ese rol no puede leer:
// un solo `commissionAmount` en una consulta del formulario de pago dejaría sin
// formulario a todos los agentes. Esto lo vigila leyendo el código: ninguna
// consulta de `src/ui` ni de un componente nombra un campo oculto al Agent.
//
// Los ajustes son de administrador, pero tampoco los nombran: todo el dinero
// se calcula en el servidor, como la app.
const HIDDEN = ['commissionRate', 'commissionMethods', 'commissionAmount', 'businessAmount', 'revenueTotal', 'commissionTotal', 'businessTotal'];

const SRC = join(import.meta.dirname, '..', '..', 'src');

/** El código sin comentarios: los que avisan de no pedir un campo lo nombran, y no son consultas. */
const code = (path: string): string =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);

    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

describe('campos ocultos al Agent fuera de la interfaz', () => {
  const surfaces = [...files(join(SRC, 'ui')), ...files(join(SRC, 'front-components'))];

  test('hay interfaz que revisar', () => {
    assert.ok(surfaces.length > 5);
  });

  for (const field of HIDDEN) {
    test(`nadie pide «${field}» desde un formulario o un componente`, () => {
      const offenders = surfaces.filter((path) => new RegExp(`\\b${field}\\b`).test(code(path)));

      assert.deepEqual(offenders.map((path) => relative(SRC, path)), []);
    });
  }
});
