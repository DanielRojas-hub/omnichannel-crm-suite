#!/usr/bin/env node
//
// Mezcla en los catálogos las cadenas que el extractor del SDK **no mira**.
//
// Comprobado con la versión 2.41: `twenty dev:translations-extract` recorre el
// manifiesto y los `*.front-component.tsx` que este declara, y nada más. Se
// quedan fuera dos sitios:
//
//   - `src/ui/`, que es casi toda la interfaz;
//   - los módulos de `src/front-components/` que **no** son un front component,
//     como `commands/status-command.ts`, aunque los importe uno que sí lo es.
//
// Una cadena envuelta en `t()` en cualquiera de los dos no llega al catálogo, y
// —peor— si alguien la añade a mano, la siguiente extracción la borra sin
// avisar. Lo destapó `t('snoozed until they reply')`, que llevaba desde #192
// fuera del catálogo y por tanto siempre en inglés.
//
// Y hay un segundo problema, peor: el extractor **borra** las claves de primer
// nivel que no produce él. O sea que una cadena de `src/ui` añadida a mano
// sobrevive hasta la siguiente extracción, y su traducción se pierde en
// silencio.
//
// Por eso este script no va después del extractor: **lo envuelve**. Guarda las
// traducciones, lo llama, y las repone.
//
//   yarn translations:extract
//
// No inventa traducciones y **no borra nada**: añade la clave con su valor
// vacío en cada catálogo que no la tenga y deja intactas las que ya están. Las
// que queden vacías se listan al final, que es la lista de lo que falta.
//
// Lo de no borrar es deliberado. El extractor del SDK también escribe claves de
// primer nivel —las de `src/front-components/`— y este script no tiene forma
// barata de distinguirlas de una clave muerta de `src/ui`. Entre dejar basura y
// borrar lo que otro paso acaba de poner, se deja basura.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RAIZ = resolve(import.meta.dirname, '..');
const FUENTES = [join(RAIZ, 'src', 'ui'), join(RAIZ, 'src', 'front-components')];
const CATALOGOS = ['en.json', 'es-ES.json'];

// `t('…')` y `msg('…')`, con comillas simples o dobles. Las plantillas con
// backtick quedan fuera a propósito: una cadena interpolada no es una clave.
const LLAMADA = /\b(?:t|msg)\(\s*(['"])((?:\\.|(?!\1).)+)\1/g;

const ficherosDe = (dir) =>
  readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);

    if (statSync(ruta).isDirectory()) return ficherosDe(ruta);

    return /\.tsx?$/.test(ruta) ? [ruta] : [];
  });

// 1 · Lo que ya estaba traducido, antes de que el extractor pase por encima.
const guardado = {};

for (const nombre of CATALOGOS) {
  const catalogo = JSON.parse(readFileSync(join(RAIZ, 'locales', nombre), 'utf8'));

  guardado[nombre] = Object.fromEntries(
    Object.entries(catalogo).filter(([, valor]) => typeof valor === 'string'),
  );
}

// 2 · El extractor del SDK: el manifiesto y sus front components.
execFileSync('yarn', ['twenty', 'dev:translations-extract'], { cwd: RAIZ, stdio: 'inherit' });

const cadenas = new Set();

for (const fichero of FUENTES.flatMap(ficherosDe)) {
  const contenido = readFileSync(fichero, 'utf8');

  for (const [, , cadena] of contenido.matchAll(LLAMADA)) {
    cadenas.add(cadena.replace(/\\'/g, "'").replace(/\\"/g, '"'));
  }
}

let huecos = [];

for (const nombre of CATALOGOS) {
  const ruta = join(RAIZ, 'locales', nombre);
  const catalogo = JSON.parse(readFileSync(ruta, 'utf8'));
  const esFuente = nombre === 'en.json';

  // 3 · Se reponen las traducciones que el extractor acaba de tirar, y se
  //     añaden las cadenas nuevas de los dos sitios que no mira.
  for (const [clave, valor] of Object.entries(guardado[nombre])) {
    if (valor !== '' && !(clave in catalogo)) catalogo[clave] = valor;
  }

  for (const cadena of cadenas) {
    if (!(cadena in catalogo)) catalogo[cadena] = esFuente ? cadena : '';
    if (esFuente && catalogo[cadena] === '') catalogo[cadena] = cadena;
  }

  if (!esFuente) {
    huecos = [...cadenas].filter((cadena) => catalogo[cadena] === '');
  }

  const ordenado = Object.fromEntries(
    Object.keys(catalogo).sort((a, b) => {
      const grupoA = typeof catalogo[a] === 'object';
      const grupoB = typeof catalogo[b] === 'object';

      return grupoA === grupoB ? a.localeCompare(b) : grupoA ? 1 : -1;
    }).map((clave) => [clave, catalogo[clave]]),
  );

  writeFileSync(ruta, `${JSON.stringify(ordenado, null, 2)}\n`);
}

console.log(`✓ ${cadenas.size} cadenas de src/ui y src/front-components en los catálogos`);

if (huecos.length > 0) {
  console.log(`\n  ${huecos.length} sin traducir en es-ES.json:`);
  for (const hueco of huecos.slice(0, 10)) console.log(`    ${hueco}`);
  if (huecos.length > 10) console.log(`    …y ${huecos.length - 10} más`);
}
