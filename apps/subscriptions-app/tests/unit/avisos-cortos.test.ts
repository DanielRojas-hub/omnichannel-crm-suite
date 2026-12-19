import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, test } from 'node:test';

// #262: Twenty pinta el título de un Callout en una sola línea y lo corta con
// puntos suspensivos; en el panel lateral caben unos cuarenta caracteres. Los
// avisos de los formularios llevan un título corto y el mensaje debajo (`detail`,
// que sí salta de línea). Los tipos ya obligan a llevar los dos; esto vigila que
// el título siga siendo corto, en inglés y en español.

const LIMIT = 30;
const FORMS = new URL('../../src/front-components/forms/', import.meta.url);
const es = JSON.parse(readFileSync(new URL('../../locales/es-ES.json', import.meta.url), 'utf8')) as Record<string, unknown>;

// Lo que va en la línea del título: el de cada `setNotice`, el de cada `<Callout>`
// y cada `<Refused>` (#224), y el que `useFormRun` pone cuando algo lanza.
const TITLE_PATTERNS = [
  /setNotice\(\{[^}]*?title:\s*t\('([^']+)'/g,
  /<Callout[^>]*?title=\{t\('([^']+)'/g,
  /<Refused[^>]*?title=\{t\('([^']+)'/g,
  /useFormRun\(t\('([^']+)'/g,
];

const titles = readdirSync(FORMS)
  .filter((file) => file.endsWith('.front-component.tsx'))
  .flatMap((file) => {
    const source = readFileSync(new URL(file, FORMS), 'utf8');

    return TITLE_PATTERNS.flatMap((pattern) => [...source.matchAll(pattern)].map((match) => ({ file, key: match[1] })));
  });

describe('los títulos de los avisos de los formularios', () => {
  test('se encuentran: si esto falla, cambió la forma de escribirlos y la prueba no vigila nada', () => {
    assert.ok(titles.length >= 8, `solo ${titles.length} títulos encontrados`);
  });

  for (const { file, key } of titles) {
    test(`«${key}» (${file}) cabe en una línea`, () => {
      const spanish = es[key];

      assert.ok(key.length <= LIMIT, `en inglés tiene ${key.length} caracteres`);
      assert.equal(typeof spanish, 'string', 'sin traducción al español');
      assert.ok((spanish as string).length <= LIMIT, `en español («${spanish}») tiene ${(spanish as string).length} caracteres`);
    });
  }
});
