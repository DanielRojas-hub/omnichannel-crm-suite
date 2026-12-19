# Pendiente de diseño — los ajustes, y las tres trampas del tema

> **Repasado el 2026-09-09.** Este documento decía que los front components «no
> usan el sistema de diseño de Twenty». De los dos que hay, **la bandeja ya lo
> usa** desde `503eedb` —el mismo commit que escribió esta frase—, así que quien
> lo leyera se ponía a hacer trabajo hecho. Queda uno.

## Lo que falta

**Mirarlo.** El panel de ajustes (`src/front-components/settings.front-component.tsx`)
migró el 2026-09-09 (#53): tokens de `chat-tokens.ts` en una hoja de
`styled-components`, `Button` de `twenty-ui/input` para todas las acciones,
`ThemeProvider` con el esquema del host como hace la bandeja, y los controles
de formulario compartidos con el panel lateral en
[`src/ui/chat-fields.tsx`](../apps/chat-app/src/ui/chat-fields.tsx). Compila,
despliega y las sondas pasan; **nadie lo ha abierto todavía en tema claro y
oscuro**, que es la regla de abajo. Hasta que alguien lo haga, esto sigue
abierto.

Referencia obligada antes de tocar nada más:
`vendor/twenty/packages/twenty-front-component-renderer/src/__stories__/twenty-ui-gallery/`,
que muestra exactamente qué componentes funcionan dentro del sandbox y con qué
props.

## Cómo lo hizo la bandeja, que es lo que hay que copiar

No con `useTheme()`. Con **nombres de variables CSS escritos a mano**, en
[`src/ui/chat-tokens.ts`](../apps/chat-app/src/ui/chat-tokens.ts), y por un
motivo medido que es la tercera trampa de abajo.

Y en una hoja de estilos —`styled-components`—, nunca en `style={{ … }}`: el
puente de estilos inline del sandbox descarta los valores `var(...)`.

> **Corregido el 2026-09-11.** Este documento mandaba copiar de la bandeja el
> `ThemeProvider` «con el esquema del host». **Ya no lo usa ninguna de las tres
> pantallas**, porque la Fase 0 midió que no aportaba color —lo dan las variables
> que el host define en `:root`— y en cambio reventaba el tamaño de los iconos
> internos de `twenty-ui`: 179 px en vez de 14. Las tres trampas de abajo siguen
> en pie; la segunda, de hecho, es la que provocaba lo de los iconos.
>
> **Al día el 2026-09-17.** Aquello mandaba también **publicar la hoja de
> `twenty-ui`**, porque los componentes salían pelados. Ya no: las apps van con
> la misma versión que el host (`twenty-ui@2.41.0`), las clases coinciden y las
> reglas salen de su bundle. Ver [front-sonda-componentes.md](front-sonda-componentes.md).

## Las tres trampas del tema

Las tres están comprobadas y las tres siguen vigentes. Son la parte de este
documento que hay que conservar cuando el trabajo de arriba se cierre.

**1 · `theme.spacing` es un mapa indexado, no una función.** `theme.spacing[2]`,
no `theme.spacing(2)`.

La confusión tiene una causa concreta: **el paquete `twenty-ui` exporta dos temas
distintos.**

| Import | `spacing` | Quién lo usa |
|---|---|---|
| `twenty-ui/theme` | **función** `(...args: number[]) => string` | el tema de emotion del monorepo |
| `twenty-ui/theme-constants` | **mapa** `{ '0': string, '1': string, … }` de variables CSS | `useTheme()`, que es el que se usa en un front component |

Mirar el otro fichero —o el código fuente del monorepo— lleva a escribir
`theme.spacing(2)`, que no es una función y revienta en tiempo de ejecución.
Verificado el 2026-09-06 sobre `twenty-ui@1.0.0-alpha.1`.

**2 · Los tokens numéricos del tema son cadenas CSS, y el tipo miente.**
`THEME_COMMON` (en `twenty-ui/dist/.../ThemeCommon.d.ts`) declara `icon.size.md` como `number`; en tiempo de
ejecución vale `'var(--t-icon-size-md)'`. Sirve dentro de una propiedad CSS,
donde el navegador la resuelve; **no sirve donde se espera aritmética**. Al
pasarla como `size` de un icono, el SVG queda sin límite y se estira a su
contenedor, que es exactamente lo que reventó la maquetación la primera vez.

> Para props que exigen números, importar las constantes de `twenty-ui/theme`
> (`import { ICON } from 'twenty-ui/theme'`) o usar el literal. Los tokens del
> tema son para CSS.

**3 · Dentro del sandbox, `useTheme()` devuelve un objeto con la forma correcta y
los valores vacíos.** Medido con una sonda en pantalla:

```
{ spacing2: "", borderLight: "", fontSm: "",
  keys: ["icon","modal","text","animation","spacing","background", …] }
```

Las claves están todas; los valores son cadenas vacías. Interpolar
`theme.spacing[2]` en una hoja de estilos produce `padding: ;`, que el navegador
descarta, y **la maquetación se colapsa sin un solo error**. Por eso `chat-tokens.ts`
escribe los nombres de las variables a mano: el host las define en `:root`, así
que dentro de una hoja de estilos resuelven aunque el tema llegue vacío.

Los nombres están verificados uno a uno contra el bundle publicado
(`node_modules/twenty-ui/dist/theme-constants-*.js`).

**4 · Los imports de `twenty-ui` llegan `undefined` al construir el manifiesto.**
Dentro de un componente cruzan sin problema —la bandeja pinta `Status`, los
ajustes `Button`—, pero **leerlos al evaluar el módulo** revienta el despliegue
antes de tocar el servidor:

```
const { background } = themeCssVariables;   // Cannot destructure property 'background' … as it is undefined
const BLUE = ChipVariant.Regular;           // Cannot read properties of undefined (reading 'Regular')
export const ICON_SIZE = ICON.size;         // Cannot read properties of undefined (reading 'size')
```

Los tres medidos el 2026-09-11 contra `twenty-sdk@2.39.0`. Y duele justo donde
más apetece: `styled.div` interpola sus valores **al evaluar el módulo**, así que
un fichero de tokens no puede construirse leyendo el tema de Twenty. Por eso los
nombres de `chat-tokens.ts` siguen escritos a mano, con una prueba que los
compara con el paquete (`tests/unit/tokens.test.ts`).

## Cómo validar

No basta con que compile: **hay que mirarlo**. El fallo de la primera migración
pasó el typecheck y el deploy sin una sola advertencia, y solo se vio al abrir la
página. Abrir los ajustes en tema claro y oscuro antes de dar nada por bueno.
