# Plan — reestructurar el front sobre los componentes de Twenty, y que aguante tablet y teléfono

> **La Fase 0 ya se corrió el 2026-09-11, y cambió dos cosas de este plan.** Los
> resultados están en [front-sonda-componentes.md](front-sonda-componentes.md):
> nadie carga la hoja de estilos de `twenty-ui` dentro del sandbox —36 de 58
> componentes llegaban pelados, y la bandeja y los ajustes tienen componentes
> sin estilo **hoy, en producción**—, y el `ThemeProvider` no aportaba color
> pero reventaba el tamaño de los iconos. Lo de abajo se conserva como estaba
> escrito, con las correcciones marcadas.
>
> Escrito el 2026-09-11 leyendo el código de las dos apps, el paquete publicado
> `twenty-ui@1.0.0-alpha.1`, el renderer de front components de
> `vendor/twenty` y las historias oficiales de la galería. **Nada de esto se ha
> ejecutado todavía contra la instancia viva**: lo que está medido se dice
> medido, lo que es inferencia se dice inferencia, y la Fase 0 existe
> precisamente para convertir las inferencias en medidas antes de tocar una
> línea de maquetación.

## Estado, al 2026-09-12

| Fase | Estado |
|---|---|
| 0 · La sonda | **hecha** · [front-sonda-componentes.md](front-sonda-componentes.md); la sonda se borró al cerrarla |
| Reparación · la hoja de `twenty-ui` y fuera el `ThemeProvider` | **fusionada** (#89) |
| 1 · Tokens atados al paquete y barrido de valores inventados | **fusionada** (#90) |
| 2 · Ajustes y formularios de Subscriptions | **fusionada** (#91) |
| 2 · Ajustes de Chat | **fusionada** (#92) |
| 2 · Lista de conversaciones | **fusionada** (#93) |
| 2 · Cabecera del hilo | **fusionada** (#94) |
| 2 · Hilo | **fusionada** (#95) |
| 2 · Composer | en #96 |
| 3 · Responsive de la bandeja (#35) | en #97 |
| 4 · Cierre | pendiente: mirar con el ojo, y cerrar #35 y #53 |

Lo que **no** está hecho y hay que decirlo:

- **Nadie ha mirado esto con los ojos desde la Fase 2.** El panel del navegador
  dejó de componer cuadros a mitad de sesión, así que las últimas cuatro tandas
  están comprobadas **midiendo el DOM** —qué clase tiene regla, qué mide cada
  caja, qué se ve a cada ancho—, que es más preciso que una captura pero no la
  sustituye: un solapamiento o un color feo no se ven en un número.
- **El tema claro está medido, no mirado** (ver el doc de la sonda).
- **Railway no se ha tocado.** Todo esto está aplicado en `tcs`.

## El diagnóstico, en dos números

**142 componentes con estilo propio. 6 de Twenty.**

- `grep '= styled'` sobre `apps/*/src` da **142** definiciones de
  `styled.div` / `styled.button` / `styled.span`… repartidas en 11 ficheros.
- De `twenty-ui` se usan **seis** componentes en total: `Avatar`,
  `NotificationCounter`, `Tag` (lista de conversaciones), `Status` (cabecera),
  `LinkifiedText` (burbujas) y `Button` (los dos paneles de ajustes). Más los
  iconos y `ThemeProvider`.
- `twenty-ui` publica, solo en los siete subpaths que la galería oficial
  ejercita dentro de un front component, más de **130** componentes.

Y **cero consultas de medios**. `grep '@media'` sobre las dos apps no devuelve
nada: no hay una sola regla responsive en todo el front que hemos escrito. Los
únicos `max-width` que existen son anchos de burbuja y de miniatura.

Eso es el trabajo: no «mejorar el aspecto», sino **cambiar de dónde viene cada
pieza** y **decidir qué pasa cuando la pantalla se estrecha**.

## Lo que ya está medido (no hay que volver a discutirlo)

Cinco hechos que condicionan el plan entero y están comprobados leyendo el
código del renderer y del paquete publicado.

### 1 · El tema completo ya existe publicado, y nuestro fichero de tokens es una copia parcial a mano

`twenty-ui/theme-constants` exporta **`themeCssVariables`**: el árbol entero de
tokens como cadenas `var(--t-…)`. Está en
`node_modules/twenty-ui/dist/theme-constants/themeCssVariables.d.ts`, y es lo
que usa el propio `twenty-front` en sus hojas de Linaria
(`AiChatTabMessageList.tsx`, `PageLayoutGridLayout.tsx`, y otros cien sitios).

Nuestro [`chat-tokens.ts`](../apps/chat-app/src/ui/chat-tokens.ts) escribe a mano
**25** de esos nombres. Y
[`tokens.ts`](../apps/subscriptions-app/src/ui/tokens.ts) es el **mismo fichero
byte a byte** salvo una línea de comentario (comprobado con `diff`).

Lo que falta por escribirlos a mano, no por capricho sino porque nadie copió lo
que no necesitaba aquel día: `font.color.tertiary`, `extraLight`, `danger`;
`border.radius.xs/xl/xxl/pill/rounded`; `border.color.strong/danger/blue`;
`boxShadow` entero; `text.lineHeight`; `icon.size`; `blur`. Cada vez que hace
falta uno de esos, se inventa un valor: de ahí los `line-height: 1.4`,
`border-radius: 50%` y `size={15}` que hay repartidos.

> El razonamiento de `chat-tokens.ts` **sigue siendo correcto** —`useTheme()`
> devuelve valores vacíos dentro del sandbox, así que hay que usar nombres de
> variables CSS en una hoja de estilos— y no se toca. Lo que cambia es el
> **origen** de esos nombres: en vez de una lista nuestra, el objeto oficial.

### 2 · La escala tipográfica y de iconos no se respeta

`THEME_COMMON` (en `vendor/twenty/packages/twenty-ui/src/theme/constants/ThemeCommon.ts`)
fija:

| Token | Valores |
|---|---|
| `icon.size` | **14, 16, 20, 24** |
| `text.lineHeight` | **1.5** (`lg`), **1.1** (`md`) |
| `spacingMultiplicator` | 4 |

Lo que hay hoy en nuestro código: iconos a `12`, `14`, `15` y `16` —el `12` y el
`15` no existen en la escala de Twenty— y `line-height: 1.4` y `1.5` escritos a
mano en seis sitios. El `15` aparece tres veces en cada panel de ajustes; el `12`
once veces entre hilo, composer y cabecera.

### 3 · Dentro del sandbox hay CSS responsive, pero no hay JavaScript responsive

Comprobado leyendo el renderer:

- **`matchMedia` no existe.** No aparece en ninguna parte de
  `twenty-front-component-renderer/src`. Así que **`useIsMobile` de
  `twenty-ui/utilities` no sirve**: está construido sobre
  `react-responsive`, que llama a `matchMedia`.
- **`ResizeObserver` tampoco está del lado del invitado.** Solo existe en el
  host (`createGeometryWakeSources.ts`), para alimentar el espejo.
- **Sí hay geometría.** `installWindowGeometryPolyfill` define `innerWidth`,
  `innerHeight`, `devicePixelRatio`, `scrollX/Y` leyendo el espejo del host, y
  `getBoundingClientRect()` funciona sobre nuestros nodos. Pero **no hay evento
  ni suscripción**: el ejemplo oficial (`geometry-measure.front-component.tsx`)
  lo resuelve con un `setInterval` de 50 ms.
- **El puente de estilos copia el CSS literal.** `installStyleBridge` pasa
  `styleElement.textContent` tal cual a un `remote-style`.

De ahí la decisión de diseño del plan: **el responsive se hace en CSS**
—`@media` y `@container`—, no en React. Un hook que sondee anchos cada 50 ms
para decidir una maqueta es justo lo que ADR-0001 dice que hay que evitar al
cruzar el puente.

> **Inferencia, no medida:** que `@media` y `@container` sobrevivan al puente es
> lo que se deduce de que copie el CSS literal y lo inserte en el `head` del
> host. Es lo primero que mide la Fase 0, porque el plan entero cuelga de ello.

### 4 · El ancho real no es el de la ventana

`THEME_COMMON.sidePanelWidth` vale **`500px`**, y la bandeja abre la ficha de la
conversación en ese panel (`openConversationPanel`). O sea: en un portátil de
1280, con el panel abierto, a la bandeja le quedan **780 px** para una barra
lateral de 320 y el hilo. Una `@media` mira la ventana y no se entera.

Por eso el plan usa **consultas de contenedor** para la bandeja y deja `@media`
para lo que de verdad depende del dispositivo. Es la diferencia entre «la
pantalla es pequeña» y «a esta columna no le cabe lo que tiene dentro», y el
issue [#35](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/35)
es exactamente el segundo caso.

> #35 está **parcialmente caducado**: describe `Sidebar` a 260 px y un panel
> derecho propio de 260 px. Hoy la barra mide 320 px y el panel derecho es el
> nativo de Twenty. Los dos escalones que describe hay que volver a medirlos.

### 5 · En los formularios del panel lateral falta el `ThemeProvider`, y eso explica el único «esto no funciona» que tenemos anotado

[`form-kit.tsx`](../apps/subscriptions-app/src/ui/form-kit.tsx) dice, el
2026-09-11: *«twenty-ui's Button showed up as bare text inside the side panel»*,
y por eso los cinco formularios de Subscriptions llevan botones propios.

Pero la bandeja y los dos paneles de ajustes **envuelven su árbol en
`ThemeProvider`** de `twenty-ui/theme-constants`, y ahí `Button` se ve bien. Los
formularios **no lo envuelven**: `FormFrame` monta un `styled.div` y nada más
(comprobado: `grep ThemeProvider` devuelve tres ficheros, y ninguno es un
formulario).

Los componentes de `twenty-ui` son de emotion y leen el tema por contexto. Sin
`ThemeProvider` el tema llega vacío y las interpolaciones salen `undefined`:
**texto pelado**, que es exactamente el síntoma descrito.

> **REFUTADA por la Fase 0.** El `ThemeProvider` no era el problema: con la hoja
> de estilos cargada, el `Button` sale **idéntico con y sin él** (mismo azul,
> mismo radio, misma altura). Lo que faltaba era la hoja de `twenty-ui`, que
> dentro del sandbox no carga nadie. Y el proveedor, además, hace que los
> iconos internos midan 179 px en vez de 14. Los tres que lo usan hoy tienen que
> quitarlo. Ver [front-sonda-componentes.md](front-sonda-componentes.md) §1 y §2.

---

## Fase 0 · La sonda (medir antes de reestructurar nada)

Un solo front component desechable, `probe.front-component.tsx`, declarado en
**tres sitios a la vez**: una página independiente (como la bandeja), el panel
lateral (como los formularios) y la página de ajustes. Pinta una rejilla con:

1. **Cada componente candidato de `twenty-ui`** de la tabla de la Fase 2, con
   props mínimas, cada uno dentro de un `ErrorBoundary` que diga si reventó.
2. **Una caja con `@media (max-width: 768px)`** que cambie de color, y otra con
   `@container (max-width: 640px)` dentro de un contenedor con
   `container-type: inline-size`. Responden o no responden: eso zanja el punto 3.
3. **Los números del entorno**: `typeof matchMedia`, `window.innerWidth`, y el
   `getBoundingClientRect().width` de la propia tarjeta. La diferencia entre los
   dos últimos es el presupuesto real de la bandeja.
4. **Con y sin `ThemeProvider`**, en columnas contiguas, para zanjar el punto 5.

Lo que sale: una tabla en `docs/front-sonda-componentes.md` con una fila por
componente y una columna por superficie: **se pinta / se pinta sin estilo /
revienta**. Con capturas en tema oscuro y claro.

Sospechas concretas que la sonda tiene que responder, porque ADR-0001 dice que
`createPortal` no pinta nada:

- `Modal`, `ModalBackdrop` — ¿overlay propio o portal?
- `AppTooltip`, `OverflowingTextWithTooltip`, `Chip` con `tooltipLabel` — la
  galería oficial los pinta, pero react-tooltip suele portalizar.
- `MenuPicker`, `MenuItemSelect` — si sirven, los dos `<select>` nativos de la
  cabecera (issue #16) se van.
- `AnimatedPlaceholder` — carga imágenes desde `/images/placeholders/…` del host; ¿cruzan?
- `SearchInput`, `TabButton`, `NavigationBar`, `ResizeHandle`,
  `AutogrowWrapper`, `HorizontalSeparator`, `SeparatorLineText`, `Callout`,
  `Banner`, `InlineBanner`, `Info`, `Loader`, `Card*`, `Section`, `H1/H2/H3Title`,
  `Label`.

**La sonda se borra al acabar la fase.** No se queda como deuda.

Y en la misma fase, la línea base: capturas de las ocho pantallas de hoy
—bandeja, ajustes de chat, ajustes de Subscriptions y los cinco formularios— a
los tres anchos, en tema oscuro. Sin la línea base no se puede decir que algo
mejoró.

## Fase 1 · Una sola fuente de tokens, la hoja de estilos, y fuera el ThemeProvider

> Reescrita tras la Fase 0. Los puntos 0 y 0-bis son nuevos y son los que
> arreglan lo que hoy está roto; el resto estaba escrito de antes.

**0 · ~~Cada app publica la hoja de `twenty-ui`.~~ Cada app va con la `twenty-ui`
del host.** Hecho así en un primer momento —un script copiaba
`twenty-ui/dist/style.css` a un módulo y el front component la montaba con
`createGlobalStyle`—, y **rehecho el 2026-09-17**: la causa no era que faltara
la hoja sino que las apps empaquetaban otra versión, y los nombres de clase
llevan hash del contenido. Con `twenty-ui@2.41.0` en las dos apps, las 449
clases son las del bundle del host y no hace falta publicar nada. Lo vigila
`apps/*/tests/unit/twenty-ui-del-host.test.ts`.

**0-bis · Fuera los tres `ThemeProvider`** (bandeja y los dos paneles de
ajustes). No aportan color y revientan el tamaño de los iconos internos.

1. ~~`chat-tokens.ts` y `tokens.ts` pasan a ser una reexportación de
   `themeCssVariables`.~~ **No se puede, y es la cuarta trampa** (abajo): el CLI
   no resuelve los imports de `twenty-ui` al construir el manifiesto, así que
   leer ese objeto a nivel de módulo revienta el despliegue antes de empezar.
   Los nombres se quedan escritos, y la atadura es **una prueba**
   (`tests/unit/tokens.test.ts`) que compara hoja por hoja lo escrito con lo que
   publica el paquete. Falla si Twenty renombra un token, que es justo lo que un
   `var(...)` roto no hace: el navegador descarta la declaración en silencio.
2. Las dos apps son paquetes independientes —no hay workspace raíz—, y la lista
   sigue duplicada en las dos por la misma razón; lo que ya no puede pasar es que
   **se separen**, porque las dos pruebas miran el mismo paquete.
3. Barrido de valores inventados: `size={12}`→`14`, `size={15}`→`16`,
   `line-height: 1.4` y `1.5`→`text.lineHeight.lg`, `border-radius: 50%`→
   `border.radius.rounded`, y el halo azul del composer, que estaba escrito a
   mano en `ChatComposer.tsx`, a `T.color.blueHalo`. Comprobado en tcs: **todos
   los iconos de la bandeja miden ahora 14 o 16**, y ninguno 12.
4. `docs/design-backlog.md` se actualiza: las tres trampas del tema se quedan, la
   frase sobre el panel de ajustes se cierra o se corrige.

Esto no cambia un píxel si está bien hecho, y es lo que hace posible el resto.

## Fase 2 · De dónde viene cada componente

La pregunta del encargo —«cuestionar de dónde viene todo»— se responde con una
tabla, y la tabla se rellena módulo a módulo. Tres destinos posibles para cada
una de las 142 piezas:

- **A · Hay componente de Twenty.** Se sustituye.
- **B · No hay, pero hay patrón.** Se construye copiando el componente análogo
  de `twenty-front` —tokens, alturas, radios, estados `:hover`/`:focus`— y se
  documenta de cuál se copió.
- **C · Es nuestro y tiene que serlo.** La burbuja de conversación, la ventana de
  24 h de WhatsApp, el formulario de plantilla. Se queda, pero **con los tokens y
  la escala de Twenty**, y se dice por qué no hay equivalente.

### El mapa propuesto (candidatos; la Fase 0 decide qué sobrevive)

| Nuestro | Hoy | Destino |
|---|---|---|
| `SearchBox` (bandeja) | `styled.input` | **A** · `SearchInput` de `twenty-ui/input` |
| `TabChip` ×4 filtros | `styled.div` + `$active` | **A** · `TabButton` + `StyledTabContainer` |
| `Mode` (responder / nota) | `styled.div` + `$active` | **A** · `ButtonGroup` o `TabButton`. Ojo: `SegmentedControl` existe en el código de Twenty pero **no lo exporta `twenty-ui@1.0.0-alpha.1`**, que es el que tenemos instalado (comprobado contra `input/index.d.ts`) |
| `Dropdown` ×2 | `<select>` nativo | **A** · `MenuPicker`/`MenuItemSelect`, los dos medidos y pintando (cierra #16) |
| `HeadButton`, `ToolButton`, `SendButton`, `SmallButton`, `ActionButton`, `Close` | 6 botones propios | **A** · `Button` / `LightButton` / `IconButton` / `FloatingIconButton` / `ButtonGroup` |
| `Separator` + `Rule` + `SeparatorLabel` (fecha en el hilo) | 3 `styled` | **A** · `SeparatorLineText` — el mismo dibujo |
| divisores `1px solid border.light` (×14) | borde a mano | **A** · `HorizontalSeparator` donde sea un divisor de verdad |
| `ErrorStrip`, `SignWarning`, `Notice`, `NoticeBox`, `Feedback` ×2 | 6 avisos distintos | **A** · `Callout` / `InlineBanner` / `Info` / `Banner`, uno por tono |
| `Empty` ×3, `Placeholder` | texto gris | **A** · `AnimatedPlaceholder` + `AnimatedPlaceholderEmpty*` |
| `Card` (ajustes ×2, atajos) | `styled.div` | **A** · `Card` / `CardHeader` / `CardContent` / `CardFooter` |
| `SectionTitle`, `BlockLabel`, `Title`, `Intro`, `Help` | 9 `styled` | **A** · `Section`, `H2Title`/`H3Title`, `Label` de `twenty-ui/typography` |
| `Backdrop` + `Card` de `ChatShortcuts` | overlay inline | **C · se queda.** La Fase 0 midió que `Modal` **no pinta nada**: portal |
| `Preview`, `Name`, `RowName`, `TemplateName` (elipsis) | `text-overflow` a mano | **A** · `OverflowingTextWithTooltip` (recorta bien; su tooltip no aparece, que también es portal) |
| `CrmLink`, `BotTag`, `LabelChip`, `Badge`, `ShortCode` | 5 `styled` | **A** · `Pill`, `Tag`, `Chip`, `CommandBlock`. `LinkChip` **revienta** en el sandbox: `Chip` + `onClick` |
| `Textarea` del composer | alto fijo + `resize` | **A** · `AutogrowWrapper` |
| ancho de `Sidebar` (320 fijo) | no se puede cambiar | **A** · `ResizeHandle` + `useResizeHandle`, y el ancho a `inbox-memory` |
| `TextInput`, `Select`, `TextArea`, `VariableInput` | 4 controles propios | **B** · `twenty-ui` no publica input de texto; copiar `TextInputV2` de `twenty-front` |
| `Row` de la lista de conversaciones | 14 `styled` | **B** · patrón de `MenuItem`/`AiChatThreadListItem`; alto, padding y `:hover` de ahí |
| `Bubble` + `Footline` + `Quote` + `Thumb`/`Player`/`Clip` | 21 `styled` | **C** · no hay burbuja en Twenty; tokens y escala sí |
| `TemplateForm`, `VariableRow`, `PickerPreview` | plantillas WhatsApp | **C** · nuestro dominio; `Card` + controles de **B** |
| `ThreadHead` | flex sin orden de sacrificio | **C** + Fase 3 · es el corazón de #35 |

Orden de ejecución, de menos riesgo a más: **~~ajustes de Subscriptions~~ →
~~formularios de Subscriptions~~ → ajustes de chat → lista de conversaciones →
cabecera → hilo → composer**. Los dos primeros, hechos: la columna de ajustes
adopta la forma de `SettingsPageContainer` —una columna de 760 px, `Section` +
`H2Title`, listas como filas de `Card`, estados como `Tag`, resultados como
`Callout`—, y los formularios del panel lateral vuelven al `Button` de
`twenty-ui`, con lo que se cae el rodeo de `form-kit`. Cada paso es un PR con su revisión visual; el
composer va al final porque son 1014 líneas y 26 `styled`.

## Fase 3 · Que quepa, sin perder el patrón de Twenty

**La escala de tres tramos es solo para la bandeja.** En el resto de pantallas la
pregunta no es «a qué ancho cambio qué», sino «¿cuál es el contenedor que Twenty
ya usa para esto?» — y usarlo, porque inventar un responsive propio en una
pantalla que Twenty ya sabe maquetar es justo cómo se pierde el patrón.

### La bandeja: tres tramos y dos cortes de contenedor

Es la única pantalla nuestra que ocupa el viewport entero con una maqueta de
varias columnas, y Twenty **no tiene** un patrón para eso: su única maqueta de
ese tipo es el chat de la IA, que es de una columna. Así que aquí los cortes los
elegimos nosotros:

| | Ancho | De dónde sale |
|---|---|---|
| Escritorio | ≥ 1200 | el portátil de referencia que #35 pide elegir |
| Tablet | 768 – 1199 | nuestro, porque Twenty no lo tiene |
| Teléfono | < 768 | `MOBILE_VIEWPORT` de Twenty |

Y dos cortes **de contenedor**, que son los que de verdad importan porque el panel
lateral se come 500 px de la ventana sin que ninguna `@media` se entere: columna
del hilo < 640 → una sola columna; < 420 → la cabecera en dos líneas.

- **Escritorio**: como hoy. El ancho arrastrable de la barra (`ResizeHandle` +
  `inbox-memory`) **no entró**: los cortes de contenedor resuelven el problema de
  #35 sin pedirle nada al agente, y un ancho guardado por persona es una
  preferencia, no un arreglo.
- **Tablet / hilo estrecho** *(hecho, medido)*: la barra pasa de 320 a 260 px por
  debajo de 900 px de tarjeta, y por debajo de 640 se enseña **una sola
  columna** —lista **o** hilo—. No es el cajón superpuesto que decía este plan:
  un cajón necesitaría un overlay posicionado sobre el hilo, y lo que hace
  cualquier bandeja en un teléfono es enseñar una cosa a la vez. El hilo **ya no
  desaparece**: medido a 820 px de ventana —el caso exacto de #35—, la tarjeta
  mide 599 y la columna que se ve ocupa los 599.
- **El orden de sacrificio de la cabecera** *(hecho, medido)*: ≤ 640 se cae la
  espera y el «pospuesta hasta»; ≤ 520, el número de la conversación; ≤ 420, «Ver
  ficha» y los atajos. **Nunca** el estado, el SLA, «Resolver» ni el nombre.
  Medido a 323 px de columna: se ven nombre, estado, SLA y Resolver; los otros
  tres, ocultos.
- **Teléfono**: una sola vista a la vez —lista **o** hilo—, con vuelta atrás; el
  composer pegado abajo con `env(safe-area-inset-bottom)`, copiado de
  `MobileNavigationBar` de Twenty; objetivos de toque de 32 px mínimo.
- **Todo con `@media` y `@container`, un solo árbol de DOM.** Sin ramas de React
  por ancho: no hay `matchMedia` y sondear cuesta travesías del puente.
- **Medido, y no pasa**: la duda era si en teléfono el widget se quedaba con un
  alto fijo pequeño, porque `react-grid-layout` lo pone en línea. A 560×900 la
  tarjeta mide **560×771**: ocupa el alto entero menos la cabecera de la página.
  El modo CANVAS del `page-layout` le da el viewport, así que no hay que tocar
  nada ahí.

### El resto: el contenedor de Twenty, y un solo corte

En las demás pantallas no hay tramo de tablet **a propósito**. Twenty tiene uno
solo —`MOBILE_VIEWPORT = 768`— y sus propias pantallas lo respetan; añadir un
tramo intermedio nuestro haría que nuestros ajustes se comportaran distinto de
los ajustes de al lado.

**Paneles de ajustes.** El patrón está en
`twenty-front/src/modules/settings/components/SettingsPageContainer.tsx`, y es
sorprendentemente simple: **una columna**, `max-width: 760px`, centrada
(`margin: 0 auto`), `gap: spacing[8]` entre secciones, y una sola variación por
ancho —en móvil el `width` pasa a `unset`—. Nada de rejillas que se reacomoden.
Nuestros dos paneles hoy son rejillas de campos de ancho libre; el trabajo es
**adoptar esa forma**, con `Section` + `H2Title` + `Card` como hace cualquier
página de ajustes de Twenty, y entonces el responsive sale gratis: una columna ya
cabe en un teléfono.

**Formularios del panel lateral.** El panel mide 500 px fijos
(`THEME_COMMON.sidePanelWidth`) y `SidePanelFrontComponentPage` monta nuestro
componente **sin contenedor ni padding propio**: lo que se ve ahí dentro es
enteramente nuestro. O sea que aquí no hay responsive que hacer —el ancho no
cambia nunca— y lo que hay que copiar es el padding que Twenty usa en su propio
contenido de panel lateral: `spacing[4]` a los lados, `spacing[8]` abajo (la rama
`isInSidePanel` del mismo fichero). Hoy usamos 3 y 4.

**Widgets en fichas y dashboards.** Ahí el responsive **ya lo hace Twenty**:
`PAGE_LAYOUT_CONFIG` pasa la rejilla de 12 columnas a 1 por debajo de 768. Lo
único que tenemos que hacer es no pelearnos con él —sin anchos fijos, sin
`min-width` que desborde la celda— y dejar que la rejilla decida.

**Atajos de teclado.** En teléfono no hay teclado: el diálogo de `⌘/` sobra y la
tecla que lo abre tampoco existe. Se oculta por debajo de 768, que es el único
corte que esta pantalla necesita.

## Fase 4 · Dar algo por hecho

Por cada PR de la Fase 2 y 3, en este orden:

1. `yarn typecheck`, `yarn lint`, `yarn validate:definitions`, `yarn test` en la
   app tocada.
2. `yarn twenty -r tcs apply` y **mirarlo en el navegador integrado**, en **tema
   oscuro**, a los **tres anchos**. Una captura por ancho, comparada con la línea
   base de la Fase 0. Compilar no es haberlo visto: la primera migración del
   panel de ajustes pasó typecheck y despliegue con la maqueta colapsada.
3. Tema claro al menos una vez por pantalla, que es la regla que
   `design-backlog.md` dejó abierta.

Al cerrar: se cierran **#35** (responsive de la bandeja) y **#53** (paleta propia
en ajustes) con el commit que los resuelve, y se revisa si **#16** cae con los
`<select>`. Si la Fase 0 dice que `Modal` o los tooltips no cruzan, eso es un
issue nuevo con la medida dentro, no una nota al pie.

## Lo que este plan no hace

- **No parte el fichero de 2101 líneas de la bandeja** (issue #8). Es el mismo
  fichero, así que tienta; pero mezclar «de dónde viene este botón» con «dónde
  vive este `useState`» hace irrevisable el diff. Va después, y #8 ya lo describe.
- **No toca el dominio.** Ni la conciliación de ecos, ni el latido, ni la ventana
  de 24 h. Si algo de eso cambia, es que el PR se fue de alcance.
- **No añade dependencias.** Todo sale de `twenty-ui`, que ya está instalado.
