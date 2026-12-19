import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

// LAYOUTS SIN LO QUE TWENTY 2.41 DEPRECÓ (#141)
//
// Twenty 2.41 marca como obsoletas las pestañas CANVAS y el `position` de los
// widgets en listas verticales: el build avisa en cada `plan` y en cada `apply`.
// En una lista vertical el orden es el del array, y la altura completa se pide
// con `heightBehavior: 'TAB_VIEWPORT'` en el widget, que tiene que ser el único
// y el último de su pestaña. Esta prueba falla si vuelve a aparecer la forma
// vieja, que el build solo avisa y nadie lee.
type Widget = { title?: string; heightBehavior?: string; position?: { layoutMode?: string } };
type Tab = { title?: string; layoutMode?: string; widgets?: Widget[] };

const DIR = join(import.meta.dirname, '..', '..', 'src', 'page-layouts');
const files = readdirSync(DIR).filter((name) => name.endsWith('.ts'));

const tabsOf = async (file: string): Promise<Tab[]> => {
  const mod = (await import(join(DIR, file))) as { default: { config: Tab & { tabs?: Tab[] } } };
  const config = mod.default.config;

  return config.tabs ?? [config];
};

describe('layouts sin formas deprecadas', () => {
  test('hay layouts que comprobar', () => {
    assert.ok(files.length > 0);
  });

  for (const file of files) {
    test(`${file}: ni CANVAS ni position de lista vertical`, async () => {
      for (const tab of await tabsOf(file)) {
        assert.notEqual(tab.layoutMode, 'CANVAS', `la pestaña «${tab.title}» usa CANVAS`);

        const viewport = (tab.widgets ?? []).filter((widget) => widget.heightBehavior === 'TAB_VIEWPORT');

        assert.ok(viewport.length <= 1, `«${tab.title}» tiene más de un widget TAB_VIEWPORT`);
        if (viewport.length === 1) {
          assert.equal(tab.widgets?.at(-1), viewport[0], `el widget TAB_VIEWPORT de «${tab.title}» tiene que ser el último`);
        }

        for (const widget of tab.widgets ?? []) {
          assert.notEqual(
            widget.position?.layoutMode,
            'VERTICAL_LIST',
            `el widget «${widget.title}» de «${tab.title}» usa position de lista vertical: el orden es el del array`,
          );
        }
      }
    });
  }
});
