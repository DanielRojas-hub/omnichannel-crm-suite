import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

// NINGÚN TOOLTIP DE BASE-UI DENTRO DEL SANDBOX
//
// Desde Twenty 2.42, los tooltips de `twenty-ui` son de base-ui, y sus
// manejadores leen `event.nativeEvent`, que los eventos del sandbox no traen.
// Cuando uno se abre, el componente entero se cae («Cannot use 'in' operator to
// search for 'composedPath' in undefined»). Se vio el 2026-09-26 en el submenú de
// etiquetas de la bandeja: `MenuItem` pinta su texto con
// `OverflowingTextWithTooltip`, y la nota de una etiqueta no cabía.
//
// El tooltip solo se abre si el texto no cabe, así que el fallo no sale en una
// prueba corta: sale con un nombre largo y el puntero encima. Esta guarda lo
// hace ruidoso:
//   · `MenuItem` de `twenty-ui` no: la fila es nuestra (src/ui);
//   · `Tag` siempre con `preventShrink`, que pinta el texto sin tooltip;
//   · ni `OverflowingTextWithTooltip` ni `tooltip=` en un botón;
//   · `Section.Header` solo por `src/ui/section-header`, con la descripción
//     como nodo: con texto la recorta a cinco líneas y abre un tooltip.

const src = join(import.meta.dirname, '..', '..', 'src');

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);

    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
  });

const sources = files(src).map((path) => ({ path: path.slice(src.length + 1), text: readFileSync(path, 'utf8') }));

describe('ningún tooltip de base-ui en los componentes', () => {
  test('MenuItem no viene de twenty-ui', () => {
    for (const { path, text } of sources) {
      assert.doesNotMatch(text, /import\s*\{[^}]*\bMenuItem\b[^}]*\}\s*from\s*'twenty-ui/, `${path}: MenuItem de twenty-ui abre un tooltip de base-ui`);
    }
  });

  test('cada Tag lleva preventShrink', () => {
    for (const { path, text } of sources) {
      for (const tag of text.match(/<Tag\b[^>]*>/g) ?? []) {
        assert.match(tag, /\bpreventShrink\b/, `${path}: ${tag} sin preventShrink pinta el texto con tooltip`);
      }
    }
  });

  test('ni OverflowingTextWithTooltip, ni tooltip en un botón, ni descripciones recortadas', () => {
    for (const { path, text } of sources) {
      assert.doesNotMatch(text, /import\s*\{[^}]*\bOverflowingTextWithTooltip\b|<OverflowingTextWithTooltip\b/, `${path}: OverflowingTextWithTooltip`);
      assert.doesNotMatch(text, /<(Light)?IconButton\b[^>]*\btooltip=/, `${path}: un botón con tooltip`);
      assert.doesNotMatch(text, /descriptionLineClamp/, `${path}: Section.Header recortado`);
      // Con la descripción en texto, `Section.Header` la recorta con tooltip: va por `src/ui/section-header`.
      if (!path.endsWith('section-header.tsx')) assert.doesNotMatch(text, /<Section\.Header\b/, `${path}: Section.Header directo`);
    }
  });
});
