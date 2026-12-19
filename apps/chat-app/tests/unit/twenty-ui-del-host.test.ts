import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';

// LOS ESTILOS DE twenty-ui VIENEN DEL HOST
//
// Los componentes de la app se pintan en el documento de Twenty, así que las
// reglas que los visten son las que Twenty ya trae en su propio bundle: la app
// no publica ninguna hoja.
//
// Lo que ata las dos mitades son los nombres de clase. `twenty-ui` usa módulos
// CSS con hash de ruta y contenido —`_button_w7pwa_1`—, de forma que dos
// versiones distintas del paquete generan nombres distintos. Si la app se
// construye con una versión y el host trae otra, los componentes pintan clases
// que no existen en la hoja del host y medio catálogo vuelve a salir como
// marcado sin una sola regla, **sin un error en ningún lado**. Es justo lo que
// pasaba antes, y es un fallo que solo se ve mirando la pantalla.
//
// Esta prueba lo vuelve ruidoso: la versión de `twenty-ui` tiene que ir a la
// par de la de Twenty contra la que corre la app (`engines.twenty`). Al subir
// Twenty hay que subir `twenty-ui` en el mismo commit, y si no, esto falla.
//
// Medido en tcs el 2026-09-17, con las dos versiones en 2.41.0: las 449 clases
// con hash de `twenty-ui/dist/style.css` son **exactamente** las que trae el
// bundle del host (`index-DW9qzC71.css`), misma huella de conjunto. No es que
// alcance para las pantallas de hoy: no hay un solo componente del catálogo que
// pueda quedarse sin regla.
//
// Y otra vez el 2026-09-26, con Twenty 2.42.6 y `twenty-ui` 2.42.0 (npm no
// publica los parches): 330 clases con hash, las 330 que traen las hojas del
// host. El paquete no sale en cada parche, así que lo que se compara es el
// menor, y esa medida es la que dice que basta.

const require = createRequire(import.meta.url);

const paquete = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'package.json'), 'utf8')) as {
  devDependencies: Record<string, string>;
  engines: Record<string, string>;
};

/** `>=2.42.0 <2.43.0` → `2.42`. */
const menorDeTwenty = (rango: string): string => {
  const inferior = /^>=(\d+)\.(\d+)\./.exec(rango);

  assert.ok(inferior, `engines.twenty ("${rango}") ya no tiene la forma ">=X.Y.Z <…"`);

  return `${inferior[1]}.${inferior[2]}`;
};

const menor = (version: string): string => version.split('.').slice(0, 2).join('.');

describe('twenty-ui va a la par del host', () => {
  test('la versión declarada es la de Twenty', () => {
    const declarada = paquete.devDependencies['twenty-ui'];

    assert.ok(declarada, 'la app ya no declara twenty-ui');
    assert.match(declarada, /^\d+\.\d+\.\d+$/, `twenty-ui tiene que ir clavada, no en rango ("${declarada}")`);

    assert.equal(
      menor(declarada),
      menorDeTwenty(paquete.engines.twenty),
      'twenty-ui y Twenty tienen que ser la misma versión: con otra, los componentes salen sin estilo',
    );
  });

  test('la instalada es la declarada', () => {
    const instalada = JSON.parse(
      readFileSync(join(dirname(dirname(require.resolve('twenty-ui/style.css'))), 'package.json'), 'utf8'),
    ).version as string;

    assert.equal(instalada, paquete.devDependencies['twenty-ui'], 'el lockfile trae otra versión de twenty-ui');
  });

  test('el paquete sigue trayendo clases con hash, que es lo que ata app y host', () => {
    const css = readFileSync(require.resolve('twenty-ui/style.css'), 'utf8');
    const conHash = new Set(css.match(/\._[A-Za-z0-9-]+_[a-z0-9]{5}_\d+/g) ?? []);

    // Si un día twenty-ui deja de usar módulos CSS, los nombres dejan de
    // depender de la versión y esta guarda sobra: mejor que falle y se mire.
    assert.ok(conHash.size > 100, `twenty-ui cambió de forma: solo ${conHash.size} clases con hash`);
  });
});
