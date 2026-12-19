// Los tokens del sistema de diseño de Twenty, por su nombre de variable CSS.
//
// POR QUÉ ESTÁN ESCRITOS Y NO IMPORTADOS DE `themeCssVariables`
//
// Porque sería lo suyo y **no se puede**. `twenty-ui/theme-constants` exporta
// `themeCssVariables`: el árbol entero del tema con cada hoja convertida en su
// cadena `var(--t-…)`, que es lo que usa `twenty-front` en sus propias hojas.
// Pero **el CLI no resuelve los imports de `twenty-ui` al construir el
// manifiesto**: a nivel de módulo llegan `undefined`, así que
//
//     const { background } = themeCssVariables;
//
// falla con «Cannot destructure property 'background' … as it is undefined»
// **antes de desplegar nada**. Lo mismo pasa al leer `ICON` de `twenty-ui/theme`
// o un `enum` de `twenty-ui/data-display` fuera de un componente. Medido el
// 2026-09-11 contra `twenty-sdk@2.39.0`.
//
// Dentro de un componente sí cruzan —la bandeja pinta `Status` y los ajustes
// `Button`—; lo que no se puede es leerlos al evaluar el módulo, que es
// justamente cuando `styled.div` interpola estos valores.
//
// ASÍ QUE LA ATADURA ES UNA PRUEBA, NO UN IMPORT
//
// `tests/unit/tokens.test.ts` compara **hoja por hoja** lo de aquí abajo con
// `themeCssVariables` del paquete instalado; ahí sí se puede importar, porque
// corre en node y no en el sandbox. Si Twenty renombra un token, la prueba falla
// en vez de que nos enteremos por un `padding: ;` que el navegador descarta sin
// decir nada.
//
// POR QUÉ VARIABLES CSS Y NO `useTheme()`
//
// Porque dentro del sandbox `useTheme()` devuelve un objeto **con la forma
// correcta y los valores vacíos** —medido con una sonda en pantalla:
// `{ spacing2: "", borderLight: "", fontSm: "" }` con todas las claves
// presentes—. Interpolar eso produce `padding: ;`, que el navegador descarta, y
// la maquetación se cae sin un solo error. El host define las variables en
// `:root`, así que dentro de una hoja de estilos resuelven aunque el tema llegue
// vacío.
//
// Y tienen que ir en una hoja de estilos, no en `style={{ … }}`: el puente de
// estilos inline del sandbox descarta los valores `var(...)`. Ver chat-styled.ts.

const v = (name: string) => `var(--t-${name})`;

/**
 * Tamaños y trazos de icono **en número**, para las props que exigen un número.
 *
 * No vale `var(--t-icon-size-md)` ahí: sirve dentro de una propiedad CSS y no
 * donde se espera aritmética — al pasarlo como `size` de un icono, el SVG queda
 * sin límite y se estira a su contenedor. Es la trampa nº 2 de
 * docs/design-backlog.md, y la que reventaba los iconos a 179 px cuando había un
 * `ThemeProvider` de por medio (docs/front-sonda-componentes.md §2).
 *
 * `sm` = 14 y `md` = 16: la escala de Twenty no tiene 12 ni 15.
 */
export const ICON_SIZE = { sm: 14, md: 16, lg: 20, xl: 24 } as const;

/** `md` = 2, que es el trazo de los iconos de Twenty. */
export const ICON_STROKE = { sm: 1.6, md: 2, lg: 2.5 } as const;

export const T = {
  /** `space(2, 3)` → `var(--t-spacing-2) var(--t-spacing-3)`. */
  space: (...steps: number[]) => steps.map((step) => v(`spacing-${step}`)).join(' '),

  background: {
    primary: v('background-primary'),
    secondary: v('background-secondary'),
    tertiary: v('background-tertiary'),
    transparentLight: v('background-transparent-light'),
    transparentLighter: v('background-transparent-lighter'),
    /** El fondo del aviso del chat de IA. */
    transparentOrange: v('background-transparent-orange'),
    /** El fondo translúcido de los desplegables (`OverlayContainer`). */
    transparentPrimary: v('background-transparent-primary'),
  },

  font: {
    primary: v('font-color-primary'),
    secondary: v('font-color-secondary'),
    light: v('font-color-light'),
    inverted: v('font-color-inverted'),
    /** El rojo del texto de aviso, que no es el mismo que `color.red`. */
    danger: v('font-color-danger'),
    xxs: v('font-size-xxs'),
    xs: v('font-size-xs'),
    sm: v('font-size-sm'),
    /** El cuerpo de una fila de ajustes en Twenty, que es más grande que `sm`. */
    md: v('font-size-md'),
    semiBold: v('font-weight-semi-bold'),
    medium: v('font-weight-medium'),
    regular: v('font-weight-regular'),
  },

  border: {
    light: v('border-color-light'),
    medium: v('border-color-medium'),
    radiusSm: v('border-radius-sm'),
    radiusMd: v('border-radius-md'),
    /** 100 %, que es como Twenty redondea lo que tiene que ser un círculo. */
    radiusRounded: v('border-radius-rounded'),
  },

  /**
   * La caja de un desplegable de Twenty (`OverlayContainer`): la sombra fuerte y
   * el desenfoque de lo que queda detrás.
   */
  overlay: {
    shadow: v('box-shadow-strong'),
    blur: v('blur-medium'),
  },

  /** Los acentos del tema. `secondary` es el fondo del aviso informativo. */
  accent: {
    secondary: v('accent-secondary'),
  },

  color: {
    blue: v('color-blue'),
    orange: v('color-orange'),
    blueSoft: v('color-blue2'),
    /** El halo de foco del composer, copiado de `AiChatEditorSection`. */
    blueHalo: v('color-transparent-blue2'),
    green: v('color-green'),
    greenSoft: v('color-green2'),
    red: v('color-red'),
    redSoft: v('color-red2'),
    yellow: v('color-yellow'),
    yellowSoft: v('color-yellow2'),
  },

  /**
   * La transición de fondo que Twenty le pone a todo lo que se pulsa
   * (`background 0.1s ease`). Vale la pena por lo que evita: cada quien
   * inventándose una duración distinta para el mismo gesto.
   */
  clickableTransition: v('clickable-element-background-transition'),

  /** `lg` = 1,5 y `md` = 1,1. No hay 1,4, que es lo que había escrito a mano. */
  lineHeight: {
    lg: v('text-line-height-lg'),
    md: v('text-line-height-md'),
  },
} as const;
