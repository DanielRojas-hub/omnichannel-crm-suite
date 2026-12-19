#!/usr/bin/env node
//
// Valida las definiciones de la app **sin servidor**.
//
// `tsc --noEmit` comprueba los tipos y `twenty plan` comprueba el manifiesto,
// pero `plan` exige un Twenty levantado, así que en un portátil sin Docker —o
// en CI antes de que el stack arranque— no hay nada entre escribir un objeto
// mal y descubrirlo al aplicar.
//
// Esto cubre ese hueco: cada `define*` del SDK devuelve
// `{ success, errors, warnings }`, así que basta con importar todas las
// definiciones y mirar el resultado. Además comprueba dos invariantes que el
// SDK no puede ver por sí solo y que duelen mucho cuando se rompen:
//
//   1. Ningún identificador universal repetido. Dos entidades con el mismo id
//      son la misma entidad para la instancia, y la segunda pisa a la primera.
//   2. Ningún nombre de campo repetido dentro del mismo objeto.
//
// Uso: node scripts/validate-definitions.mjs

import { build } from 'esbuild';
import { readdirSync, readFileSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const APP_ROOT = resolve(import.meta.dirname, '..');
const SRC = join(APP_ROOT, 'src');

// Los directorios que se validan **importándolos de verdad**, que es lo que hace
// correr la validación del propio SDK. Se recorren en profundidad, porque la CLI
// también lo hace.
//
// `front-components` no está, y no puede estar: son React con
// styled-components, y `styled.div` no es una función fuera del navegador — el
// import revienta antes de llegar a validar nada. La CLI los lee con el AST, sin
// ejecutarlos. Para ellos hay una segunda pasada, estática, más abajo.
const DEFINITION_DIRS = [
  'objects',
  'fields',
  'indexes',
  'views',
  'page-layouts',
  'navigation-menu-items',
  'command-menu-items',
  'timeline-activity-types',
  'logic-functions',
  'skills',
  'agents',
];

const SUPPORT_DIRS = new Set(['handlers', 'utils', 'ui']);

const listDefinitions = (dir) =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);

    if (statSync(full).isDirectory()) {
      return SUPPORT_DIRS.has(entry) ? [] : listDefinitions(full);
    }

    return /\.tsx?$/.test(full) && !/\.(test|spec)\.tsx?$/.test(full)
      ? [full]
      : [];
  });

const entryPoints = DEFINITION_DIRS.flatMap((dir) => {
  const full = join(SRC, dir);
  try {
    return listDefinitions(full);
  } catch {
    return [];
  }
});

// Los .ts se compilan a un temporal **dentro de la app**, no en /tmp: el módulo
// se importa de verdad para que corra la validación del SDK, y desde /tmp Node
// no encontraría `twenty-sdk` al resolver node_modules hacia arriba.
const outdir = mkdtempSync(join(APP_ROOT, '.definitions-check-'));

let failures = 0;
let warnings = 0;
const seenIds = new Map();

/** `<objeto>.<campo>` → valores de su SELECT, para el cotejo con enums.ts. */
const selectOptions = new Map();

// `enums.ts` vive en `handlers/`, que es un SUPPORT_DIR y no entra en
// `entryPoints`. Se añade solo al build —no al bucle de validación, que espera
// un `define*()` por módulo— para poder leer sus listas en la tercera pasada sin
// montar un segundo esbuild con su propio temporal y su propia limpieza.
const ENUMS_ENTRY = join(SRC, 'logic-functions/handlers/chatwoot-webhook/enums.ts');
const ENUMS_OUT = 'logic-functions/handlers/chatwoot-webhook/enums.mjs';

// La CLI del SDK convierte la `conditionalAvailabilityExpression` de un comando,
// escrita como código con sus variables, al lenguaje de expresiones de Twenty
// antes de ejecutar el fichero (su plugin de esbuild
// `conditional-availability-transform`, que el SDK no exporta). Importadas sin
// transformar, esas variables lanzan un error («can only be used inside a
// command's conditionalAvailabilityExpression»), así que la misma
// transformación corre aquí. Copiada de twenty-sdk 2.39.0 (igual en 2.41.0); si la de la CLI
// cambia, `twenty plan` sigue mostrando la expresión que se guarda.
const EXPRESSION_REWRITES = [
  [/\bfavoriteRecordIds\.length\b/g, 'arrayLength(favoriteRecordIds)'],
  [/\bselectedRecords\.length\b/g, 'arrayLength(selectedRecords)'],
];
const toExpressionLanguage = (code) =>
  EXPRESSION_REWRITES.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    code
      .replace(/!==/g, '!=')
      .replace(/===/g, '==')
      .replace(/&&/g, 'and')
      .replace(/\|\|/g, 'or')
      .replace(/!(?!=)/g, 'not ')
      .replace(/,(\s*\))/g, '$1'),
  );
const CONDITION = /(conditionalAvailabilityExpression\s*:\s*)(?!['"`])((?:[^,}()]|\([^()]*\))+)/g;
const conditionalAvailabilityTransform = {
  name: 'conditional-availability-transform',
  setup: (pluginBuild) => {
    pluginBuild.onLoad({ filter: /\.tsx?$/ }, (args) => {
      const source = readFileSync(args.path, 'utf8');

      if (!source.includes('conditionalAvailabilityExpression')) return null;

      const contents = source.replace(CONDITION, (_, key, code) => key + JSON.stringify(toExpressionLanguage(code.trim())));

      return contents === source ? null : { contents, loader: args.path.endsWith('.tsx') ? 'tsx' : 'ts' };
    });
  },
};

try {
  await build({
    entryPoints: [...entryPoints, ENUMS_ENTRY],
    outdir,
    outbase: SRC,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    logLevel: 'silent',
    outExtension: { '.js': '.mjs' },
    alias: { src: SRC },
    plugins: [conditionalAvailabilityTransform],
  });

  // (se usa también en la segunda pasada, de ahí que viva fuera del try)

  for (const entry of entryPoints) {
    // `.tsx` además de `.ts`: los comandos de ⌘K son componentes.
    const rel = relative(SRC, entry).replace(/\.tsx?$/, '.mjs');
    const mod = await import(pathToFileURL(join(outdir, rel)).href);
    const result = mod.default;
    const label = relative(APP_ROOT, entry);

    if (!result || typeof result !== 'object' || !('success' in result)) {
      console.error(`✗ ${label}: el export por defecto no es un define*()`);
      failures += 1;
      continue;
    }

    for (const error of result.errors ?? []) {
      console.error(`✗ ${label}: ${error}`);
      failures += 1;
    }
    for (const warning of result.warnings ?? []) {
      console.warn(`! ${label}: ${warning}`);
      warnings += 1;
    }

    const config = result.config ?? {};
    const ids = [
      [config.universalIdentifier, label],
      ...(config.fields ?? []).map((field) => [
        field.universalIdentifier,
        `${label} · campo ${field.name}`,
      ]),
    ].filter(([id]) => typeof id === 'string');

    for (const [id, where] of ids) {
      const previous = seenIds.get(id);
      if (previous) {
        console.error(`✗ identificador repetido ${id}\n    ${previous}\n    ${where}`);
        failures += 1;
      } else {
        seenIds.set(id, where);
      }
    }

    // Solo para objetos: una vista también trae `fields`, pero son referencias
    // a campos ajenos y no llevan `name`.
    if (typeof config.nameSingular === 'string') {
      const names = new Set();
      for (const field of config.fields ?? []) {
        if (names.has(field.name)) {
          console.error(`✗ ${label}: campo duplicado "${field.name}"`);
          failures += 1;
        }
        names.add(field.name);

        if (Array.isArray(field.options)) {
          selectOptions.set(
            `${config.nameSingular}.${field.name}`,
            field.options.map((option) => option.value),
          );
        }
      }
    }
  }

  // ── Los enums del espejo cuadran con las opciones SELECT ────────────────
  //
  // `handlers/chatwoot-webhook/enums.ts` guarda a mano la lista de valores que
  // acepta de Chatwoot. Antes esas listas se tipaban contra el cliente generado,
  // así que un desajuste no compilaba — buena idea con un efecto secundario
  // malo: ataba la compilación al esquema desplegado y cerraba un círculo (para
  // construir la app hacía falta haberla aplicado ya).
  //
  // La garantía se comprueba aquí, sin servidor, y en las **dos** direcciones:
  // un valor que el objeto declara y el espejo no reconocería se descartaría en
  // silencio; uno que el espejo acepta y el objeto no declara reventaría el
  // `apply`.
  const { ENUM_VALUES } = await import(
    pathToFileURL(join(outdir, ENUMS_OUT)).href
  );

  for (const [clave, esperados] of Object.entries(ENUM_VALUES ?? {})) {
    const declarados = selectOptions.get(clave);

    if (!declarados) {
      console.error(
        `✗ enums.ts declara "${clave}", pero ningún objeto tiene ese campo SELECT`,
      );
      failures += 1;
      continue;
    }

    for (const valor of declarados.filter((v) => !esperados.includes(v))) {
      console.error(
        `✗ ${clave}: el objeto declara "${valor}" y enums.ts no lo reconoce (llegaría de Chatwoot y se descartaría en silencio)`,
      );
      failures += 1;
    }
    for (const valor of esperados.filter((v) => !declarados.includes(v))) {
      console.error(
        `✗ ${clave}: enums.ts acepta "${valor}" y el objeto no lo declara (el apply lo rechazaría)`,
      );
      failures += 1;
    }
  }
} finally {
  rmSync(outdir, { recursive: true, force: true });
}

// ── Segunda pasada: identificadores repetidos en TODO el árbol ─────────────
//
// La de arriba solo ve lo que puede importar. Un identificador repetido entre un
// front component y un objeto pasaría desapercibido y la CLI lo desplegaría
// igual, dejando dos entidades peleándose por el mismo UUID.
//
// Esta pasada no ejecuta nada: busca literales `universalIdentifier: '...'` y
// `universalIdentifier:\n  '...'` en el texto. Es tosca y no entiende
// constantes, pero los identificadores de esta app son literales por convención,
// así que cubre justo lo que hace falta.
const walk = (dir) =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);

    return statSync(full).isDirectory()
      ? walk(full)
      : /\.tsx?$/.test(full) && !/\.(test|spec)\.tsx?$/.test(full)
        ? [full]
        : [];
  });

const LITERAL_ID = /universalIdentifier:\s*'([0-9a-f-]{36})'/g;
const literalIds = new Map();

for (const file of walk(SRC)) {
  const label = relative(APP_ROOT, file);
  const text = readFileSync(file, 'utf8');

  for (const [, id] of text.matchAll(LITERAL_ID)) {
    // El fichero de constantes los declara todos: no cuenta como uso.
    if (label.endsWith('universal-identifiers.ts')) continue;

    // Una vista lista los ids de sus propias columnas como literales; la primera
    // pasada ya los vio bajo «<fichero> · campo …», que es el mismo fichero.
    const previous = literalIds.get(id) ?? seenIds.get(id);
    const previousFile = previous?.split(' · ')[0];

    if (previous && previousFile !== label) {
      console.error(`✗ identificador repetido ${id}\n    ${previous}\n    ${label}`);
      failures += 1;
    } else {
      literalIds.set(id, label);
    }
  }
}

const total = entryPoints.length + literalIds.size;
if (failures > 0) {
  console.error(`\n${failures} error(es) en ${total} definiciones.`);
  process.exit(1);
}
console.log(
  `✓ ${total} definiciones válidas${warnings > 0 ? ` (${warnings} aviso(s))` : ''}.`,
);
