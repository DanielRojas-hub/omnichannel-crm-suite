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
type Suelto = Widget & { pageLayoutTabUniversalIdentifier?: string };

const DIR = join(import.meta.dirname, '..', '..', 'src', 'page-layouts');
const files = readdirSync(DIR).filter((name) => name.endsWith('.ts'));

const configOf = async (file: string): Promise<Tab & Suelto & { tabs?: Tab[] }> => {
  const mod = (await import(join(DIR, file))) as { default: { config: Tab & Suelto & { tabs?: Tab[] } } };

  return mod.default.config;
};

const tabsOf = async (file: string): Promise<Tab[]> => {
  const config = await configOf(file);

  return config.tabs ?? [config];
};

/** Un widget suelto (`definePageLayoutWidget`) no es una pestaña: se reconoce por a qué pestaña se engancha. */
const esSuelto = async (file: string): Promise<boolean> =>
  (await configOf(file)).pageLayoutTabUniversalIdentifier !== undefined;

describe('layouts sin formas deprecadas', () => {
  test('hay layouts que comprobar', () => {
    assert.ok(files.length > 0);
  });

  for (const file of files) {
    test(`${file}: ni CANVAS ni position de lista vertical`, async (t) => {
      if (await esSuelto(file)) {
        t.skip('es un widget suelto, no una pestaña');

        return;
      }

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

// WIDGETS SUELTOS: LO QUE SE PIERDE SIN AVISAR (#143)
//
// `definePageLayoutWidget` mete un widget en una pestaña de Twenty. Ahí el
// `position` **es obligatorio** —la pestaña no está en el manifiesto, así que
// el modo de disposición no se puede deducir— y es lo contrario de lo que pide
// un widget declarado dentro de una pestaña nuestra.
//
// Y hay una trampa: un `heightBehavior` a nivel raíz **se pierde en silencio**.
// El converter del servidor
// (`from-page-layout-widget-manifest-to-universal-flat-page-layout-widget.util.ts`)
// arma el widget campo a campo y nunca lee `heightBehavior`; la normalización
// que lo movería dentro de `position` solo corre sobre los widgets declarados
// dentro de una pestaña. Compila, despliega, y el widget sale con la altura de
// siempre sin un solo aviso. Va dentro de `position`.
describe('widgets sueltos en pestañas de Twenty', () => {
  for (const file of files) {
    test(`${file}: position obligatorio y heightBehavior dentro`, async (t) => {
      if (!(await esSuelto(file))) {
        t.skip('no es un widget suelto');

        return;
      }

      const config = await configOf(file);

      assert.ok(config.position?.layoutMode, `«${config.title}» necesita position con layoutMode`);
      assert.equal(
        config.heightBehavior,
        undefined,
        `«${config.title}» pone heightBehavior a nivel raíz: ahí se pierde, va dentro de position`,
      );
    });
  }
});

describe('la bandeja ocupa la pantalla', () => {
  test('su único widget pide TAB_VIEWPORT en una lista vertical', async () => {
    const [tab] = await tabsOf('inbox.page-layout.ts');

    assert.equal(tab.layoutMode, 'VERTICAL_LIST');
    assert.equal(tab.widgets?.length, 1);
    assert.equal(tab.widgets?.[0].heightBehavior, 'TAB_VIEWPORT');
  });
});
