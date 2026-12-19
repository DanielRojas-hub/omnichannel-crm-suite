import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, test } from 'node:test';

// NADIE ES RESPONSABLE DE UN CLIENTE (#312)
//
// El equipo trabaja por turnos: el cliente es del equipo de su plataforma, y el
// campo `customerOwner` de la persona (con su inverso en el miembro) se borró.
// Una consulta cruda que pida un campo que ya no existe no falla: vuelve null
// sin error (visto en 2.41), así que un resto olvidado haría como si nadie
// tuviera nada, en silencio. Esto lo vigila leyendo el código: ni las funciones,
// ni la interfaz, ni las vistas nombran ya al responsable.
const GONE = ['customerOwner', 'ownedCustomers'];

const SRC = join(import.meta.dirname, '..', '..', 'src');

/** El código sin comentarios: los que cuentan por qué ya no está lo nombran, y no son código. */
const code = (path: string): string =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);

    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

describe('sin responsable del cliente', () => {
  const sources = files(SRC);

  test('hay código que revisar', () => {
    assert.ok(sources.length > 50);
  });

  test('nada en src nombra el campo borrado ni su inverso', () => {
    const found = sources.flatMap((path) => GONE.filter((name) => code(path).includes(name)).map((name) => `${relative(SRC, path)}: ${name}`));

    assert.deepEqual(found, []);
  });
});
