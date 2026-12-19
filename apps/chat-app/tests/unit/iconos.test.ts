import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, test } from 'node:test';

// UN ICONO QUE NO EXISTE NO DA ERROR: SALE COMO UN «123»
//
// `icon` es un `string` en todas las definiciones —campo, objeto, agente, ítem
// de navegación—, así que nadie lo contrasta con nada. En el front, Twenty lo
// resuelve con `useIcons().getIcon(nombre)`, que busca en `ALL_ICONS` y, si no
// está, devuelve `Icon123`:
//
//     return icons[iconKey ?? ''] || icons[customDefaultIcon ?? ''] || defaultIcon;
//
// El resultado es un campo con el glifo de «123» donde debería haber un icono,
// sin un solo error en consola ni en el `apply`. Pasó dos veces —`IconTagStarred`
// y, en la otra app, `IconSignpost`— y las dos se descubrieron mirando la
// pantalla, que es la peor forma de descubrir algo que una prueba ve en 20 ms.
//
// QUÉ ES EL REGISTRO, QUE NO ES LO QUE PARECE
//
// No son los 453 iconos que `twenty-ui` exporta por nombre: `ALL_ICONS` trae el
// catálogo **entero** de Tabler, más de cuatro mil. Por eso conviene comprobarlo
// y no adivinarlo: casi todo nombre de Tabler vale, y los pocos que no valen no
// se distinguen a ojo de los que sí.
const require = createRequire(import.meta.url);

const raizDeTwentyUi = dirname(dirname(require.resolve('twenty-ui/style.css')));

const SRC = join(import.meta.dirname, '..', '..', 'src');

/**
 * Iconos que el **host** tiene y el paquete instalado todavía no.
 *
 * El registro contra el que se compara aquí es el de `twenty-ui` en
 * `node_modules`, que es el único disponible en CI; el que de verdad pinta es el
 * del Twenty que sirve la página, y va por delante. Hoy se diferencian en cinco
 * nombres, y de esos solo uno lo usamos: `IconAddressBook`, que Twenty dibuja
 * como componente propio en vez de sacarlo de Tabler
 * (`AllIcons.ts` lo importa aparte, de `@ui/icon/components/IconAddressBook`).
 *
 * Comprobado en pantalla el 2026-09-12: el campo «Contacto» de Conversaciones
 * pinta la agenda, no el «123». Cuando el paquete se ponga al día, esta lista
 * sobra.
 */
const EN_EL_HOST_PERO_NO_EN_EL_PAQUETE = new Set(['IconAddressBook']);

const leerRegistro = () => {
  const declaraciones = readFileSync(
    join(raizDeTwentyUi, 'dist/icon/providers/internal/AllIcons.d.ts'),
    'utf8',
  );

  // Una clave por línea, con cuatro espacios de sangría: `    IconAbacus: …`.
  // Anclado al principio de línea a propósito, para no recoger el `IconProps`
  // que aparece en mitad del tipo de cada una.
  return new Set(
    [...declaraciones.matchAll(/^ {4}(Icon[A-Za-z0-9]+):/gm)].map(([, nombre]) => nombre),
  );
};

const ficherosDeSrc = (carpeta: string): string[] =>
  readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = join(carpeta, entrada.name);

    if (entrada.isDirectory()) return ficherosDeSrc(ruta);

    return /\.tsx?$/.test(entrada.name) ? [ruta] : [];
  });

const iconosDeclarados = () =>
  ficherosDeSrc(SRC).flatMap((ruta) =>
    readFileSync(ruta, 'utf8')
      .split('\n')
      .flatMap((linea, indice) => {
        const encontrado = linea.match(/icon: '(Icon[A-Za-z0-9]+)'/);

        return encontrado
          ? [{ nombre: encontrado[1], donde: `${relative(SRC, ruta)}:${indice + 1}` }]
          : [];
      }),
  );

describe('los iconos que declaramos', () => {
  test('el registro de twenty-ui se lee entero', () => {
    const registro = leerRegistro();

    // Si el `.d.ts` cambia de forma, el registro sale vacío o a medias y la
    // prueba de abajo fallaría culpando a nuestros iconos. Esto dice la verdad.
    assert.ok(
      registro.size > 4000,
      `solo se leyeron ${registro.size} claves de AllIcons.d.ts: cambió el formato del paquete`,
    );
    assert.ok(registro.has('Icon123'), 'el registro leído no trae ni Icon123');
  });

  test('existen todos en el registro de Twenty', () => {
    const registro = leerRegistro();

    const rotos = iconosDeclarados().filter(
      ({ nombre }) => !registro.has(nombre) && !EN_EL_HOST_PERO_NO_EN_EL_PAQUETE.has(nombre),
    );

    assert.deepEqual(
      rotos,
      [],
      `iconos que no existen y saldrán como un «123»:\n${rotos
        .map(({ nombre, donde }) => `  ${donde}  ${nombre}`)
        .join('\n')}`,
    );
  });
});
