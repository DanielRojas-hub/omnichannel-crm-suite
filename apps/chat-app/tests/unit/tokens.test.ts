import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { THEME_COMMON } from 'twenty-ui/theme';
import { themeCssVariables } from 'twenty-ui/theme-constants';

import { ICON_SIZE, ICON_STROKE, T } from 'src/ui/chat-tokens';

// LA ATADURA ENTRE NUESTROS TOKENS Y LOS DE TWENTY
//
// `chat-tokens.ts` escribe los nombres de las variables CSS a mano, y no le
// queda otra: el CLI no resuelve los imports de `twenty-ui` al construir el
// manifiesto, así que leer `themeCssVariables` a nivel de módulo revienta el
// despliegue (ver el encabezado de aquel fichero).
//
// Aquí sí se puede importar, porque esto corre en node y no en el sandbox. Así
// que esta prueba es lo que impide que la lista se pudra: compara **hoja por
// hoja** lo que escribimos con lo que publica el paquete instalado.
//
// El modo de fallo que cubre: Twenty renombra un token, nuestro nombre deja de
// existir, y la variable no resuelve. En CSS eso no es un error —la declaración
// se descarta en silencio— así que sin esta prueba la maquetación se degrada sin
// que nada avise. Es la misma clase de fallo que dejó media bandeja sin estilo
// hasta el 2026-09-11 (docs/front-sonda-componentes.md).

const { background, border, color, font, spacing, text } = themeCssVariables;

describe('los tokens que escribimos', () => {
  test('el espaciado sale de la escala de Twenty', () => {
    assert.equal(T.space(2), spacing[2]);
    assert.equal(T.space(2, 3), `${spacing[2]} ${spacing[3]}`);
    assert.equal(T.space(1, 2, 3, 4), [spacing[1], spacing[2], spacing[3], spacing[4]].join(' '));
  });

  test('los fondos', () => {
    assert.equal(T.background.primary, background.primary);
    assert.equal(T.background.secondary, background.secondary);
    assert.equal(T.background.tertiary, background.tertiary);
    assert.equal(T.background.transparentLight, background.transparent.light);
    assert.equal(T.background.transparentLighter, background.transparent.lighter);
    assert.equal(T.background.transparentOrange, background.transparent.orange);
    assert.equal(T.accent.secondary, themeCssVariables.accent.secondary);
  });

  test('los colores y tamaños de letra', () => {
    assert.equal(T.font.primary, font.color.primary);
    assert.equal(T.font.secondary, font.color.secondary);
    assert.equal(T.font.light, font.color.light);
    assert.equal(T.font.inverted, font.color.inverted);
    assert.equal(T.font.danger, font.color.danger);
    assert.equal(T.font.xxs, font.size.xxs);
    assert.equal(T.font.xs, font.size.xs);
    assert.equal(T.font.sm, font.size.sm);
    assert.equal(T.font.md, font.size.md);
    assert.equal(T.font.semiBold, font.weight.semiBold);
    assert.equal(T.font.medium, font.weight.medium);
    assert.equal(T.font.regular, font.weight.regular);
  });

  test('los bordes y los radios', () => {
    assert.equal(T.border.light, border.color.light);
    assert.equal(T.border.medium, border.color.medium);
    assert.equal(T.border.radiusSm, border.radius.sm);
    assert.equal(T.border.radiusMd, border.radius.md);
    assert.equal(T.border.radiusRounded, border.radius.rounded);
  });

  test('la paleta, incluidos los tonos suaves y el halo del composer', () => {
    assert.equal(T.color.blue, color.blue);
    assert.equal(T.color.orange, color.orange);
    assert.equal(T.color.blueSoft, color.blue2);
    assert.equal(T.color.blueHalo, color.transparent.blue2);
    assert.equal(T.color.green, color.green);
    assert.equal(T.color.greenSoft, color.green2);
    assert.equal(T.color.red, color.red);
    assert.equal(T.color.redSoft, color.red2);
    assert.equal(T.color.yellow, color.yellow);
    assert.equal(T.color.yellowSoft, color.yellow2);
  });

  test('la caja de los desplegables', () => {
    assert.equal(T.background.transparentPrimary, background.transparent.primary);
    assert.equal(T.overlay.shadow, themeCssVariables.boxShadow.strong);
    assert.equal(T.overlay.blur, themeCssVariables.blur.medium);
  });

  test('la transición de lo que se pulsa', () => {
    assert.equal(T.clickableTransition, themeCssVariables.clickableElementBackgroundTransition);
  });

  test('la interlínea, que antes se escribía 1.4 a ojo', () => {
    assert.equal(T.lineHeight.lg, text.lineHeight.lg);
    assert.equal(T.lineHeight.md, text.lineHeight.md);
  });
});

const { iconSizeSmall, iconSizeMedium, iconStrikeLight, iconStrikeMedium, iconStrikeBold } = THEME_COMMON.text;

describe('la escala de iconos copiada', () => {
  // Va aparte porque son números y no variables CSS: las props de tamaño de un
  // icono exigen un número, y el token del tema es la cadena `var(--t-…)`.
  test('es la del twenty-ui instalado', () => {
    // twenty-ui 2.41 retiró la constante `ICON`: los números viven en
    // `THEME_COMMON.text`, y solo publica dos tamaños y tres trazos. Se comprueba
    // lo que el paquete sigue publicando; `lg` y `xl` (20 y 24) son nuestros, de
    // la escala que tenía `ICON.size`, y ya no hay con qué contrastarlos.
    assert.equal(ICON_SIZE.sm, iconSizeSmall);
    assert.equal(ICON_SIZE.md, iconSizeMedium);
    assert.equal(ICON_STROKE.sm, iconStrikeLight);
    assert.equal(ICON_STROKE.md, iconStrikeMedium);
    assert.equal(ICON_STROKE.lg, iconStrikeBold);
  });
});
