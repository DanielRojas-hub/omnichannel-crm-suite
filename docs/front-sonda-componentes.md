# Sonda de componentes — lo que se midió, y lo que estaba mal supuesto

> **Medido el 2026-09-11** contra la instancia `tcs` (Twenty 2.39.1, local),
> con `twenty-ui@1.0.0-alpha.1`, ventana de 1400×900, **tema oscuro**, en las
> **tres superficies** donde montamos front components: página independiente,
> panel lateral y página de ajustes. El instrumento es
> `apps/chat-app/src/ui/probe-grid.tsx` y sus tres montajes, que **se borran al
> cerrar la fase**. Es la Fase 0 de [plan-front-twenty.md](plan-front-twenty.md).

## El resultado, en una frase

**Nadie carga la hoja de estilos de `twenty-ui` dentro del sandbox, y por eso
36 de 58 componentes llegaban como marcado pelado.** Cargándola nosotros, los
58 se pintan. No era el `ThemeProvider`, no era el sandbox y no eran los
portales: era una hoja de estilos que falta.

> **Actualizado el 2026-09-17.** Lo de arriba se midió con `twenty-ui@1.0.0-alpha.1`
> contra un host que traía otra versión, y la tabla de hashes de más abajo ya
> señalaba la causa de verdad: **no era que faltara la hoja, era que las dos
> mitades no iban a la par**. Con las apps en `twenty-ui@2.41.0`, la del host,
> las clases coinciden y **las reglas salen del bundle del host**; las apps ya
> no publican hoja ninguna. Medido y contado al final de este documento.

## 1 · La hoja de estilos que falta

### Qué se vio

Los componentes de `twenty-ui` se estilan con **módulos CSS**: pintan una clase
con el hash del contenido del fichero —`_tag_5jgty_1`— y la regla vive en
`twenty-ui/dist/style.css`. El invitado no puede pedir ficheros, así que esa
hoja no entra nunca.

La del host no la sustituye. El host trae **la misma regla bajo otro hash**,
porque su build de `twenty-ui` no es la nuestra:

| Componente | Clase que pintamos | Clase que el host define |
|---|---|---|
| `Tag` | `_tag_5jgty_1` | `_tag_13x93_1` |
| `Status` | `_status_1vrpq_1` | `_status_1vjxx_1` |
| `Card` | `_card_1er23_1` | `_card_1cl8g_1` |
| `Chip` | `_chip_rlx2a_1` | `_chip_rk7a7_1` |
| `Callout` | `_container_1o484_1` | **`_container_1o484_1`** ← coincide |

Coinciden **solo los ficheros que no cambiaron** entre la versión que
empaquetamos y la del host. Por eso el reparto parecía caprichoso: `Callout`,
`Banner`, `Info`, `Section`, `HorizontalSeparator`, `H1Title`, `Label`,
`AnimatedPlaceholder` salían bien, y `Button`, `Card`, `Tag`, `Status`,
`Avatar`, `Chip`, `Checkbox`, `Toggle`, `MenuItem…` salían pelados.

**Y falla en silencio.** No hay error, no hay advertencia: sale marcado sin
estilo, que es exactamente lo que `form-kit.tsx` anotó el 2026-09-11 como
«twenty-ui's Button showed up as bare text inside the side panel».

### La prueba

Inyectando **una sola regla** en la página, el `Tag` cambió así:

| | antes | después |
|---|---|---|
| `background` | `rgba(0,0,0,0)` | `color(display-p3 .1 .173 .133)` |
| `display` | `block` | `flex` |
| alto | 15 px | 20 px |
| `padding` | 0 | `0 8px` |
| radio | 0 | 8 px |

Y con la hoja entera dentro del bundle —`scripts/generate-twenty-ui-css.mjs`
la copia a un módulo, y el front component la publica con `createGlobalStyle`—
la medición de las 58 celdas pasó de **36 con clases sin regla** a **0**.

### El arreglo de verdad, medido el 2026-09-17

Publicar la hoja era tratar el síntoma. La causa está en la tabla de arriba: el
hash de una clase depende del contenido del fichero, así que **dos versiones de
`twenty-ui` no comparten nombres**. Contado sobre los dos paquetes:

| | clases con hash | en común con la del host |
|---|---|---|
| `twenty-ui@1.0.0-alpha.1` (la que empaquetábamos) | 382 | 173 (45 %) |
| `twenty-ui@2.41.0` (la del host) | 449 | **449 (100 %)** |

`_tag_5jgty_1` frente a `_tag_1vz7j_1`, `_chip_rlx2a_1` frente a
`_chip_104p8_1`; y `_section_15iqe_1` idéntico en las dos, que es por qué
`Section` salía bien y `Tag` pelado.

Con las dos apps en la versión del host, **el conjunto de clases del paquete y
el del bundle del host son el mismo** —449 clases, misma huella—, así que no hay
un solo componente del catálogo que pueda quedarse sin regla. No es una medición
pantalla a pantalla: es el catálogo entero.

Comprobado además en tcs, 1440×900, tema oscuro, con las apps ya sin hoja:

| Pantalla | elementos con clase de `twenty-ui` | sin regla | hoja del invitado |
|---|---|---|---|
| Bandeja | 40 | **0** | 9 515 B, 0 clases de `twenty-ui` |
| Ajustes de Chat | 124 | **0** | 3 477 B, 0 clases |
| Ajustes de Suscripciones | 187 | **0** | 1 694 B, 0 clases |

El icono más grande de la bandeja mide 16 px y el `Tag`, 20 px de alto con fondo
y radio: lo mismo que con la hoja puesta.

### Lo que costaba, y ya no

117 415 bytes de CSS en el bundle de **cada** front component, más un script
generador y una prueba que vigilaba que el fichero generado no se quedara atrás.
Todo eso se fue el 2026-09-17: lo que queda es una versión clavada y
`tests/unit/twenty-ui-del-host.test.ts`, que falla si `twenty-ui` deja de ir a
la par de `engines.twenty`.

**Cronometrado el 2026-09-11, con la hoja puesta:** insertarla y forzar el
recálculo costaba **2,1 ms de mediana** (5 tomas: 2,1 · 2,1 · 2,1 · 2,8 · 4,4),
una sola vez por montaje. Era asumible; ya no hace falta asumirlo.

## 2 · El `ThemeProvider` sobra, y además estropea

Los tres front components de hoy —la bandeja y los dos paneles de ajustes—
envuelven su árbol en `ThemeProvider` de `twenty-ui/theme-constants`. Medido con
las dos columnas de la sonda, una con proveedor y otra sin él, **con la hoja ya
cargada**:

| | con `ThemeProvider` | sin él |
|---|---|---|
| `Button` fondo | `color(display-p3 .276 .384 .837)` | **idéntico** |
| `Button` radio / alto | 8 px / 32 px | **idéntico** |
| **icono dentro del `Button`** | **179 × 179 px** | **14 × 14 px** |
| icono dentro del `SearchInput` | **174 × 174** | — |
| icono dentro del `Callout` | 16 × 16 | 16 × 16 |

O sea: **el color no lo aportaba el proveedor** —lo aportan las variables CSS
que el host ya define en `:root`— y en cambio el proveedor **revienta el tamaño
de todo icono que un componente dimensione desde `theme.icon.size.*`**. Es la
trampa nº 2 de [design-backlog.md](design-backlog.md) —los tokens numéricos del
tema son cadenas CSS y el tipo miente—, provocada esta vez por el propio
`ThemeProvider`.

`Callout` se salva porque dimensiona su icono por CSS y no por el tema.

> Lo que decía el comentario de `settings.front-component.tsx` —«sin esto, el
> `Button` pinta con el tema claro dentro del tema oscuro»— era el síntoma de la
> hoja que faltaba: sin reglas, el botón se quedaba con lo que le diera el
> ambiente. Con la hoja puesta, el tema oscuro sale solo.

## 3 · Un defecto en producción, encontrado de paso

Los botones del panel de ajustes de Chat pintan `_button_1u6dh_11`, que es una
de las clases que **el host no define**. Así que hasta este despliegue,
**«Conectar» y «Sincronizar plantillas» se veían sin estilo** para cualquiera
que abriera esa página. Con la hoja cargada miden 32 px de alto, radio 8 y el
azul primario, que es como se ven los botones de Twenty.

Lo mismo vale para lo que la bandeja usa hoy de `twenty-ui`: `Avatar`,
`NotificationCounter`, `Tag` y `Status`. Las cuatro estaban sin regla.

## 4 · El responsive: las dos consultas cruzan, y miden cosas distintas

Las `@media` y las `@container` **sí** atraviesan el puente de estilos. Y la
diferencia entre lo que mide cada una, con **la misma ventana de 1400 px**:

| Superficie | Ancho de la tarjeta | Qué dice `@media` | Qué dice `@container` |
|---|---|---|---|
| Página independiente | 744 px | escritorio (≥1200) | > 640 px |
| Página + panel lateral abierto | 744 px | escritorio (≥1200) | > 640 px |
| **Panel lateral** | **384 px** | **escritorio (≥1200)** | **≤ 640 px** |
| Ajustes | 696 px | escritorio (≥1200) | > 640 px |

La fila del panel lateral es el argumento entero: la ventana dice «escritorio»
mientras el sitio real son 384 px. **En la bandeja, las decisiones de maqueta
van en `@container`**; `@media` solo sirve para lo que de verdad depende del
dispositivo.

## 5 · El entorno del invitado

```
matchMedia:           undefined
ResizeObserver:       undefined
IntersectionObserver: undefined
innerWidth:           1400   (la ventana del host, no la tarjeta)
devicePixelRatio:     2
```

Confirmado: **`useIsMobile` de `twenty-ui` no sirve** —está construido sobre
`react-responsive`, que llama a `matchMedia`— y no hay forma de enterarse de un
cambio de tamaño salvo sondeando. Que es el motivo de hacer el responsive en CSS.

## 6 · Lo que no sirve, y por qué

| Componente | Qué pasa | Qué se usa en su lugar |
|---|---|---|
| `Modal`, `ModalBackdrop/Header/Content/Footer` | **no pinta nada**: portal | el overlay inline que ya tiene `ChatShortcuts` |
| `AppTooltip` | **no pinta nada**: portal | `title` nativo, o nada |
| `LinkChip` | **revienta** (sin mensaje) | `Chip` + `onClick` con `openRecord` |
| `SegmentedControl` | no lo exporta `twenty-ui@1.0.0-alpha.1` | `ButtonGroup` o `TabButton` |

El control de que el fallo del `Modal` es del portal y no del clic: se escribió
«hola» en el `SearchInput` de la sonda y el valor llegó al estado de React, así
que los eventos sí cruzan. El modal se abrió en React y no pintó nada.

`OverflowingTextWithTooltip` **sí** sirve para recortar con elipsis; lo que no
aparece es su tooltip.

## 7 · Medir y colocar: lo que sí se puede (2026-09-16)

Medido en tcs con Twenty v2.39.1, al hacer el menú «⋯» de las filas de la
bandeja (#13). El apartado 5 decía que no había forma de enterarse del tamaño;
**para leer medidas sí la hay**, aunque sigue sin haber `ResizeObserver`.

- **`getBoundingClientRect()` funciona sobre los elementos del invitado.** El
  renderizador trae un polyfill (`polyfills/geometry` en
  `twenty-front-component-renderer`): el host mide lo que el invitado le pide y
  se lo pasa. Con una trampa: **la primera lectura de un elemento solo lo apunta
  y devuelve ceros**, y las medidas llegan en lecturas posteriores. Por eso la
  lista lee cada fila una vez al montarla. El host mide **500 elementos como
  mucho**.
- **Las coordenadas son las de la ventana del host**, y
  `document.documentElement.getBoundingClientRect()` devuelve el **contenedor del
  componente**: en la bandeja, x=221, y=40, 819×860.
- **`position: fixed` se coloca respecto a ese contenedor, no respecto a la
  ventana**, porque el contenedor lleva `container-type: size` y la contención lo
  convierte en el marco de lo fijo. Con las coordenadas de la ventana, el menú
  salió 221 px a la derecha, encima del hilo. Restando las del contenedor, cae
  en su sitio. Una capa `fixed` con `inset: 0` cubre el componente, no la página.
- **Los números sí cruzan en un `style` en línea** —`top`, `left`, `width`—;
  lo que se descarta son los `var(...)` (ver `chat-styled.ts`).
- **El clic derecho cruza, pero no sirve.** `contextmenu` llega como
  `onContextMenu`, y el host solo hace `preventDefault` por el invitado en
  `onSubmit` y en arrastrar y soltar (`preventDefaultThenForwardToRemote`). El
  `preventDefault` del invitado llega tarde, así que saldría también el menú del
  navegador. Por eso el menú de la fila se abre con un botón «⋯».

## 8 · Twenty 2.42: lo que se fue de `twenty-ui`, y los tooltips que tiran el sandbox (2026-09-26)

Medido al subir a Twenty v2.42.6 en local, con `twenty-ui@2.42.0` (npm no publica los
parches). Las **330 clases con hash** de su hoja son las 330 del host, así que las
reglas siguen saliendo del bundle del host. Lo que cambió es qué publica el paquete, y
cómo se portan sus tooltips dentro del sandbox.

**Se movieron a `twenty-ui/components`, con otra API:**

- `Callout`, `LightIconButton`, `IconButton`, `TabButton`, `MenuItem`,
  `NotificationCounter` y `getIconTileColorShades`;
- `Section` pasa a ser `Section.Root` y `Section.Header`, que sustituye a `H2Title`;
- los botones de icono llevan el icono como hijo y `aria-label` obligatorio;
- `RoundedIconButton` es ahora `IconButton shape="round"`;
- `TabButton` lleva el texto como hijo y `startIcon`.

**Ya no se publican,** y los sustituimos con lo nuestro (las dos apps, `src/ui`):

| Pieza de 2.41 | Qué es ahora | Lo nuestro |
|---|---|---|
| `AnimatedPlaceholder*` | vive en `twenty-front` | `empty-state.tsx`: título y descripción del `EmptyState` de Twenty, sin la ilustración |
| `Label` | interno | `label.tsx`: su regla (11 px, seminegrita, color claro) |
| `LinkifiedText` | interno | `linkified-text.tsx`, con `linkifyText` y `getSafeUrl`, que sí se publican |
| `SeparatorLineText` | quitado | `HorizontalSeparator` con `text` |
| `MenuItemSelect` | quitado | `menu-item.tsx` (ver abajo) |
| `StyledTabContainer` | quitado | una fila con el hueco de la barra de pestañas de Twenty |
| `StyledTintedIconTileContainer` | interno | un cuadro con su regla en la hoja |

El cuadro tintado de `TintedIconTile` pinta sus colores con variables en `style`, y el
sandbox las descarta (§ «styled»), así que el nuestro las lleva en la hoja.

**Los tooltips de base-ui tiran el componente entero.** Su `TooltipTrigger` maneja
`onMouseOver` con `event.nativeEvent`, y los eventos del sandbox no lo traen: «Cannot
use 'in' operator to search for 'composedPath' in undefined».

- `OverflowingTextWithTooltip` abre el tooltip solo si el texto no cabe. Se vio en el
  submenú de etiquetas de la bandeja, donde la nota de cada etiqueta no cabe.
- Lo heredan:
  - `MenuItem`;
  - `Tag` con un texto y sin `preventShrink`;
  - `Section.Header` con la descripción en texto, que recorta a cinco líneas;
  - `IconButton` con `tooltip`.
- Por eso:
  - la fila de menú es nuestra (`menu-item.tsx`, con la regla de la de Twenty 2.42);
  - cada `Tag` lleva `preventShrink`;
  - `Section.Header` va por `section-header.tsx`, con la descripción como nodo.
- Lo vigila `tests/unit/sin-tooltips-de-base-ui.test.ts`. El informe, sin publicar,
  está en [upstream/twenty-tooltips-base-ui-en-el-sandbox.md](upstream/twenty-tooltips-base-ui-en-el-sandbox.md).

## Lo que ya se arregló con esto

La reparación —las dos apps publican la hoja, y fuera los tres
`ThemeProvider`— iba aparte del plan de reestructuración, porque era reparar y no
rediseñar. Verificado en tcs, en tema oscuro: la bandeja pasó de **51 elementos
sin regla a 0**, el `Avatar` de 10×16 transparente a 16×16 con fondo, el `Tag` de
16 px sin nada a 20 px con fondo y radio 8, y el icono más grande de la pantalla
mide 16 px en vez de 179.

**Desde el 2026-09-17 la mitad de la hoja ya no hace falta**: las apps van con la
`twenty-ui` del host y las reglas salen de su bundle (ver «El arreglo de verdad»
más arriba). Lo de los `ThemeProvider` sigue igual de vigente.

## Qué cambia en el plan

1. **Fase 1 deja de ser solo tokens.** Son tres cosas: la hoja de `twenty-ui`
   publicada por cada app, **quitar los tres `ThemeProvider`**, y el barrido de
   valores inventados.
2. **La Fase 2 se abarata mucho.** Con la hoja puesta, el catálogo entero está
   disponible en las tres superficies; la tabla de sustituciones se mantiene
   salvo las cuatro filas de arriba.
3. **El diálogo de atajos se queda como está.** `Modal` no es una opción.
4. **Aparece un trabajo que no estaba: la bandeja y los ajustes tienen
   componentes de `twenty-ui` sin estilo hoy.** Eso es un arreglo, no una
   mejora, y va primero.

## Lo que esta medida no cubre

- ~~**Tema claro.**~~ **Comprobado el 2026-09-12**, y sin tocar los ajustes de
  nadie: el host marca el tema con una clase en `<html>` (`class="dark"`), así
  que basta cambiarla en el DOM —un recargar lo deshace— y medir. La bandeja pasa
  de fondo `0.09` y texto `0.922` a fondo blanco y texto `0.2`, y un `Tag` de
  twenty-ui de rojo oscuro a rojo claro. Los tokens siguen al host, que es lo que
  se quería. **Medido, no mirado**: sigue faltando pasar el ojo por ambas.
- ~~**Tablet y teléfono.**~~ Medidos en la Fase 3 a cinco anchos (1400, 1100,
  900, 820 y 560), incluida la duda del alto: a 560×900 la tarjeta mide 560×771,
  así que la rejilla de una columna **no** la aplasta.
- **La descarga** del bundle en una conexión lenta. Lo cronometrado es parsear e
  insertar la hoja una vez en el host (2,1 ms), no lo que tarda en llegar.
