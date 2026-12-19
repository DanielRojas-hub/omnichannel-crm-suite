# ADR-0001 — Plataforma de la UI del módulo Chat

- **Fecha:** 2026-09-05
- **Estado:** aceptada
- **Decide:** si la bandeja se construye como app de Twenty (`twenty-sdk`) o como fork aditivo de `twenty-front`

## Contexto

El plan maestro dejó esta decisión a un spike medido en F0, con cuatro criterios de
aceptación escritos contra el perfil de **agente de soporte**, que es la vara alta
(el vendedor es menos exigente y pasa cualquier listón que pase el agente).

El instrumento es `apps/chat-app/src/front-components/inbox.front-component.tsx`:
24 conversaciones, 500 mensajes por hilo, navegación con `j`/`k`, y una sonda de
capacidades del worker que se pinta en pantalla.

Medido sobre Twenty v2.37.0 self-hosted, Chrome, macOS arm64.

## Lo que se midió

| Capacidad del worker | Resultado |
|---|---|
| `WebSocket` | el constructor existe — **pero no conecta**, ver la corrección de abajo |
| `EventSource` | el constructor existe — **pero no conecta** |
| `MutationObserver` | disponible |
| `fetch` | disponible |
| `localStorage` | disponible |
| `ResizeObserver` | ausente |
| `IntersectionObserver` | ausente |

| Criterio de aceptación | Resultado |
|---|---|
| 1 · Cambiar de conversación con teclado dejando el composer utilizable sin ratón | **falla a medias** — `j`/`k` funcionan; `ref.focus()` lanza, así que el cursor no vuelve al composer |
| 2 · Mensaje entrante visible en <5 s sin recargar | **pasa**, pero por polling: lo de `WebSocket` era falso (ver corrección) |
| 3 · 500 mensajes con scroll fluido | **falla** — 2252–2344 ms por cambio de conversación, medido dos veces |
| 4 · Adjuntar y enviar un archivo | no medido |

## Cómo se leen esos números

**~~El hallazgo bueno es `WebSocket`.~~ Era falso. Ver la corrección al final.**
Se comprobó que el constructor existe y se concluyó que había tiempo real. Existir y
conectar no son lo mismo, y la sonda solo medía lo primero.

**Los 2.3 segundos no son lo que parecen.** Son 500 burbujas cruzando remote-dom de una
sola vez, que es un test de estrés deliberado, no el diseño objetivo. El número útil que
se deriva es el coste por nodo: **~4.5 ms por mensaje**. Una ventana realista de 50
mensajes cuesta ~225 ms por cambio de conversación. Perceptible, trabajable. Pero fija un
límite de diseño que no se puede ignorar: **los hilos hay que paginarlos siempre**, y sin
`IntersectionObserver` la paginación va por evento `scroll`, que sí cruza al host.

**El fallo sin salida es el foco.** `ref.focus()` lanza y `document.activeElement` es
`undefined`, así que después de cambiar de conversación con el teclado el cursor no vuelve
al composer: hay que ir al ratón. Para un agente que salta entre conversaciones todo el
día, es un impuesto por cada salto. No hay rodeo dentro del sandbox — ni `autoFocus`, que
no está entre los atributos que el host reenvía.

## Decisión

**Seguimos con la app de Twenty.** No se abre el fork de `twenty-front` por ahora.

El razonamiento es de coste comparado, no de entusiasmo:

- De cuatro criterios, uno falla del todo y su coste real es **un clic por cambio de
  conversación**. Molesto, no incapacitante.
- El fork cuesta un rebase por cada release de Twenty, que salen semanalmente, **para
  siempre**. Es un impuesto permanente y creciente contra un clic.
- El resto del plan —bridge, objetos espejo, aprovisionamiento, canales— se escribe igual
  en los dos escenarios, así que nada de lo hecho se tira si más adelante cambiamos.
- El problema del foco es exactamente el tipo de hueco que la documentación de Twenty
  invita a reportar, y el sandbox está en desarrollo activo.

## Consecuencias

**Restricciones de diseño que quedan fijadas:**

1. **Paginar siempre.** Ventana de ~50 mensajes, más carga por evento `scroll`. Nunca
   renderizar un hilo entero.
2. **Tiempo real por WebSocket** contra el ActionCable de Chatwoot, no por polling. El
   plan maestro decía polling; queda superado.
3. **Composer sin foco automático.** Se asume el clic, y se abre issue upstream.
4. **Nada de librerías de componentes con portales** (Radix, MUI, react-select): siguen sin
   funcionar. Overlays inline.

**Deuda encontrada de paso:** el componente del spike hardcodea colores claros, así que en
el tema oscuro de Twenty los nombres de contacto quedan casi ilegibles. No es un límite de
la plataforma sino un error nuestro: hay que tomar el tema con `useColorScheme()` del SDK.
Se arregla cuando la bandeja deje de ser un instrumento de medición.

**Cuándo se revisa esta decisión:** cuando haya agentes de soporte usándola de verdad y se
pueda medir si el clic al composer y los ~225 ms molestan en la práctica. Antes de eso,
sería decidir sobre una suposición.


---

## Corrección — 2026-09-06

**El punto 2 de «lo que se midió» estaba mal, y era el hallazgo del que más se
presumió.** La sonda comprobaba `typeof WebSocket !== 'undefined'`. El constructor
existe; la conexión no se establece.

### Lo que pasa de verdad

El sandbox corre en un iframe con `sandbox="allow-scripts"` y **sin
`allow-same-origin`**, así que su origen es opaco. El navegador le corta toda
salida de red directa. Medido en el navegador con un iframe idéntico creado a
mano, para descartar que fuera cosa de nuestro código:

| Intento | Resultado |
|---|---|
| `new WebSocket('ws://localhost:3001/cable')` | cierra con `code=1006`, sin handshake |
| `new WebSocket('ws://localhost:3000/ws')` — mismo origen del host | `code=1006` también |
| `new EventSource(...)` | error inmediato |
| `fetch(...)` a otro origen | «Failed to fetch» |

Y para descartar que fuera Chatwoot, se hizo el handshake a mano con `Origin: null`:
responde **101 Switching Protocols** y manda `{"type":"welcome"}`. El servidor
acepta; el navegador no deja salir.

Lo único que cruza es el puente del host, que es por donde van `RestApiClient` y
`CoreApiClient` — y por eso esos sí funcionan.

### Qué significa

**El polling no es una decisión de diseño: es el único mecanismo disponible.** El
SDK de front components no expone ninguna API de suscripción
(`twenty-sdk/front-component` exporta 25 símbolos y ninguno es de tiempo real), así
que dentro de un front component no hay forma de enterarse de un cambio salvo
preguntando.

Consecuencias que arrastra:

- **El estado de entrega de un mensaje no se puede obtener por cable.** Era la
  única vía que lo traía —`status` no está en el payload del webhook— así que
  ahora depende del reflujo por REST, que está en cola.
- Los ~5 s de latencia del poll son el suelo, no un punto de partida a mejorar.
- Si el tiempo real llega a ser un requisito duro, la salida no es el sandbox: es
  el fork aditivo de `twenty-front` que esta ADR dejó descartado, o que Twenty
  añada `allow-same-origin` o una API de suscripción.

**La decisión de fondo no cambia.** Se sigue con la app de Twenty: el criterio era
coste comparado, y un poll de 5 s sigue costando menos que un rebase semanal para
siempre. Pero se toma sabiendo lo que hay, que es distinto de tomarla creyendo que
había tiempo real.

---

## Corrección — 2026-09-17 (#145)

**«Twenty no tiene tiempo real en ninguna capa» era falso, y la decisión no
cambia.** Twenty no usa WebSocket: usa SSE. El servidor expone
`onEventSubscription` en `/metadata`
(`twenty-server/src/engine/subscriptions/event-stream.resolver.ts`, ya en
v2.37.0) y el front monta `SSEProvider` siempre. Medido el 2026-09-17 en local:
con la ficha de una conversación abierta, un cambio hecho por otro cliente se
vio en la página sin recargar.

Lo que esta ADR midió sigue siendo cierto donde importa: **ese stream no entra
en el sandbox**, y el SDK de front components no expone ninguna API de
suscripción. El polling sigue siendo el único mecanismo dentro de la bandeja.

Lo que cambia es a quién se le pide qué: ya no «que Twenty tenga tiempo real»,
sino **que el stream SSE que ya tiene llegue a los front components**. Y una
consecuencia práctica: las partes nativas —la ficha del panel derecho— ya se
refrescan solas, así que el latido solo tiene que ocuparse de lo que pinta la
propia bandeja.


## Segunda corrección — 2026-09-06, al construir la bandeja de verdad

Además de lo del tiempo real, el criterio 1 estaba mejor valorado de lo que
merecía. Decía «falla a medias — `j`/`k` funcionan; `ref.focus()` lanza». La
realidad es peor: **no se cumple.**

Lo que se midió al implementar los atajos:

| Tecla en el composer | Resultado |
|---|---|
| Una tecla normal (`x`, `/`, `#`) | llega: escribe y dispara los menús |
| `Escape` | llega: cierra el menú abierto |
| `⌘ + Enter` | **no llega**: ni envía ni escribe |
| `Alt + P`, `Alt + J`, `Alt + E` | **no llegan**: ni acción ni carácter |

Y un listener sobre `document` tampoco es salida: el `document` del sandbox es
virtual, los eventos reales solo llegan a los elementos por el puente que
serializa `onKeyDown`. Comprobado con un iframe `sandbox="allow-scripts"` creado
a mano: un `keydown` despachado en el documento padre nunca entra.

El `j`/`k` del spike funcionaba porque eran teclas sueltas sobre un contenedor.
En una bandeja de verdad el foco está en el composer, y ahí una tecla suelta
escribe. Sin modificadores no hay atajos posibles.

**Qué queda en pie:** `/` para respuestas rápidas, `#` para macros y `Escape`
para cerrar. Los demás están implementados y anunciados como no disponibles en el
propio modal de ayuda, para que nadie los pruebe y crea que están rotos.
Empezarán a funcionar solos el día que el sandbox entregue las combinaciones.

**Esto sí toca la decisión.** El criterio 1 era el listón que ponía el agente de
soporte, y no se pasa. Lo que la ADR sopesaba era «un clic por cambio de
conversación» contra «un rebase semanal para siempre»; ahora es «ratón para todo»
contra lo mismo. Sigue sin ser suficiente para abrir el fork —el resto de la
bandeja funciona y se ve bien— pero es el argumento más fuerte a favor que ha
aparecido, y conviene revisarlo cuando haya agentes usándola de verdad.

## Tercera corrección — 2026-09-10: el marco de la tarjeta

La bandeja se veía dentro de un recuadro con borde, esquinas redondeadas y 8 px
de aire alrededor. No era nuestro: Twenty enmarca todo widget de una página
independiente (`getWidgetCardVariant` devuelve `'framed'` para
`STANDALONE_PAGE`), y ni el widget ni el page layout tienen una propiedad que lo
quite. Corremos la imagen oficial de Twenty, así que tampoco hay parche.

Lo que sí hay es el puente de estilos: la hoja de styled-components se copia
**tal cual al `head` del host**, y los atributos `data-*` cruzan al DOM real.
Así que el componente puede declarar una regla global que alcance la tarjeta que
lo contiene.

Y no basta con la tarjeta: dentro hay un **segundo marco**,
`StyledWidgetContentFrame` —1px de `border.color.medium` y `radius.md`—, que
Twenty pone alrededor de todo contenido de terceros como frontera de contención.
La primera versión solo quitaba la tarjeta, y ese borde quedaba a la vista con
sus esquinas redondeadas a 1px del borde de la página. La jerarquía real es
tarjeta `.widget` → contenido → marco de contención → envoltorio del renderer →
nuestra raíz. Por eso la segunda regla no cuenta niveles: alcanza a todo
ancestro de la bandeja dentro de la tarjeta.

```css
.widget[data-widget-id]:has([data-chat-inbox]) { border: none; padding: 0; … }
.widget[data-widget-id]:has([data-chat-inbox]) :has([data-chat-inbox]) { border: none; border-radius: 0; padding: 0; margin: 0; }
```

Medido en el navegador, en claro y oscuro: ningún nivel entre la tarjeta y la
bandeja conserva borde, radio ni padding, y la raíz de la bandeja ocupa la
página de borde a borde (x 221 → 1440 a 1440×900); la regla aparece en
`<style data-remote-style>`; los widgets de otros dashboards siguen enmarcados.

**El precio.** Una regla global de un invitado actúa sobre el host mientras el
componente está montado —el host borra la hoja al desmontar—, así que va acotada
con `:has()` sobre un atributo nuestro y nunca sobre las clases de Linaria, que
son hashes. Depende de dos cosas de Twenty: la clase `.widget` y el atributo
`data-widget-id`. Si cambian, la regla deja de casar y vuelven los marcos; nada
se rompe. En el modo edición del layout tampoco se ve el borde azul de esta
tarjeta. Y la frontera de contención deja de verse para este widget, que es a
propósito: el contenido de terceros aquí es nuestro.

## Cuarta corrección — 2026-09-11: la tercera columna, al panel lateral nativo

La columna de acciones de la bandeja (estado, prioridad, asignación, equipo,
etiquetas, asistente, ficha del CRM) se fue al **panel lateral de Twenty**, el
mismo donde se abren la persona, la empresa o el asistente. La bandeja queda en
dos columnas y, al elegir una conversación, abre sus acciones ahí.

**Primero se probó como pestaña de la ficha, y no funciona en Twenty 2.39.1.**
El plan era un `RECORD_PAGE` propio de `chatConversation` con una pestaña
«Acciones» hecha de un widget FRONT_COMPONENT. Twenty aceptó el layout —el de
la app gana al automático— y la ficha se abría en el panel con sus pestañas,
pero «Acciones» pintaba **«No Data»**. Medido leyendo las props del componente
en el navegador: el widget llega al renderer desde el almacén de metadatos como
entidad plana —con `workspaceId` y la configuración cruda
`{ configurationType, frontComponentId }`, **sin `__typename`**— y
`FrontComponentWidgetRenderer` decide el tipo precisamente por `__typename`
(`isWidgetConfigurationOfType`). La configuración en el servidor era correcta.
Un widget FIELDS en la misma ficha sí se pinta: el fallo es de ese renderer.

**Lo que funciona: página propia del panel.**
`openSidePanelPage({ page: ViewFrontComponent, frontComponentId, recordId,
objectNameSingular })` monta el componente directamente, sin widget, y le pasa
el registro como selección (`SidePanelFrontComponentPage`). El id de base de
datos del componente se resuelve en tiempo de ejecución con el cliente de
metadatos (`frontComponents`), como el del campo de adjuntos. La ficha nativa de
la conversación —«Ficha · Timeline · Tareas · Notas»— queda a un clic desde
arriba del panel, apilada encima para que «Atrás» vuelva a las acciones.

Consecuencias:

- **Dos componentes que no comparten estado.** La bandeja y el panel son dos
  sandboxes. Cada uno lee el espejo con su propio latido: lo que se cambia en
  el panel llega a la lista en el siguiente latido de la bandeja, y al revés.
  El del panel es de una fila y corto mientras hay actividad (2 s).
- **Un sandbox nuevo por conversación.** Cada selección monta el panel de cero;
  los catálogos (agentes, equipos, etiquetas) se guardan diez minutos en su
  `localStorage` para no pedirlos en cada clic.
- **Se abre solo al elegir**, y una vez al montar si hay una conversación
  recordada. Nunca desde el latido: que el agente cerró el panel no se puede
  observar desde el sandbox, y reabrirlo sería pelearse con él. Volver a pulsar
  la fila lo reabre.
- **En móvil** `openSidePanelPage` navega la superficie principal, así que el
  panel tapa la bandeja. La bandeja no apunta a móvil.

Si Twenty arregla el renderer —que decida por `configurationType` o que el
almacén conserve `__typename`— las acciones pueden volver a ser una pestaña de
la ficha, que era lo natural.

## Quinta corrección — 2026-09-11: el panel es la ficha, sin panel de acciones

La cuarta corrección dejó las acciones como página propia del panel lateral
(`ViewFrontComponent`). Funcionaba, pero se veía igual que la columna de antes,
solo que en otro sitio. Y lo que se había pedido era otra cosa: que a la
derecha de la bandeja estuviera **la ficha nativa de la conversación**, sin otro
panel.

Así queda:

- **La bandeja abre la ficha nativa** (`ViewRecord`, pestaña «Ficha») al elegir
  una conversación. No hay front component nuestro en el panel.
- **Las acciones son los propios campos.** El grupo «Atención» abre la ficha:
  Estado, Prioridad, Agente asignado, Equipo, Etiquetas, Etiquetas sugeridas y
  Pospuesta hasta. Prioridad, agente, equipo y etiquetas se editan ahí mismo.
- **Esos cambios se llevan a Chatwoot** con `chat-push-conversation-edit`, que
  escucha `chatConversation.updated`. El evento trae `workspaceMemberId` del
  contexto de autenticación: solo se empuja lo que cambió una persona, firmado
  con su token. Lo que escribe la app no lleva miembro y no se empuja, y el eco
  vuelve con los mismos valores, que `onlyChanged` descarta. Si Chatwoot lo
  rechaza, la ficha vuelve al valor anterior de lo que falló.
- **Estado y «Pospuesta hasta» se ven pero no se editan** (`isUIEditable:
  false`): `status` es texto libre hasta que se migre a SELECT (#72). Se cambian
  con «Resolver» en la cabecera de la bandeja y con comandos ⌘K: Reabrir,
  Pendiente, Posponer hasta que conteste.
- **El asistente pasa a ⌘K**: «Resumir el hilo», «Proponer respuesta» y «Sugerir
  etiquetas» dejan la pregunta escrita en el asistente de Twenty.

Medido en local: cambiar Prioridad a «Alta» en la ficha la deja en `high` en
Chatwoot (`conversations.priority = 2`). En Twenty sigue `HIGH`, y `updatedAt` no
se mueve en los diez segundos siguientes: no hay reversión ni bucle.

**El composer, como el chat de IA de Twenty (2026-09-11).** La caja de escribir de
la bandeja copia `AiChatEditorSection`: una caja con borde fino que se enciende en
azul al escribir, el texto sin borde propio, y debajo el clip y el micrófono a la
izquierda y el envío redondo a la derecha. El micrófono graba ahí mismo (la
captura de medios sí entrega un `Blob` al worker). El clip no puede subir nada:
`serializeFileList` sigue quedándose con el nombre, el tamaño, el tipo y la fecha,
comprobado otra vez sobre 2.39.1. Así que abre la pestaña «Adjuntar» de la ficha
de la conversación, que solo tiene el campo «Adjuntar al canal», con el selector
nativo. «Adjuntar al canal» sale de la pestaña «Ficha».

Los comandos del asistente, lanzados desde la ficha, sí abren el panel del
asistente con la pregunta escrita (medido). Desde la bandeja solo la dejan
escrita, sin abrir el panel.

## Sexta corrección — 2026-09-26: el cliente, dentro de la ficha

> Sustituida en parte por la **décima corrección** (2026-09-27): las pestañas del cliente
> pasan a ser una sola, «Cliente».

La ficha de la conversación era solo de la conversación. El agente que atiende tenía
que salir de ella para saber a quién atiende. Ahora trae al cliente entero, con piezas
nativas de Twenty y sin componente propio:

- **La tarjeta de la persona** (#314), debajo de los campos. Es un widget FIELD en modo
  CARD sobre `person`: el chip abre su ficha y la flecha la despliega.
- **Pestañas del cliente**, detrás de la Ficha:
  - Suscripciones (10) y Pagos (12), que cuelga Subscriptions desde su manifiesto;
  - Conversaciones (14), de Chat;
  - luego Tareas, Notas, Cronología y Adjuntar.

  Las tres del cliente son tablas que saltan dos relaciones: conversación → persona →
  lo suyo (`nestedRelationFieldMetadataId`). Son de solo lectura y solo salen con
  persona.

**Se descartó una tarjeta curada** como componente propio. El dueño prefiere todo en el
detallado, y además sigue siendo frágil en 2.42.6. La carga inicial de los layouts va
por GraphQL y trae el `__typename`. Pero un cambio en vivo llega por SSE como entidad
plana, sin él (`MetadataStoreSSEEffect`), y así se queda guardado en IndexedDB. Se vio
en el almacén del navegador: el widget que el dueño creó a mano estaba sin
`__typename`. `FrontComponentWidgetRenderer` sigue decidiendo por ese campo, así que
quien tuviera Twenty abierto durante el apply vería «No Data». Los widgets FIELD y
FIELDS miran `configurationType` y no les pasa.

Lo que se midió en el código de Twenty 2.42.6 y condiciona el diseño:

- **La tarjeta desplegada no se configura.** Enseña todos los campos legibles de Person
  menos las relaciones, en orden alfabético del nombre interno
  (`useFieldListFieldMetadataItems`). Por eso no salen la plataforma ni la cotización.
- **Dos relaciones como mucho.** Un pago cuelga de su suscripción, a tres. Por eso
  Subscriptions copia en cada pago el cliente de su suscripción (`payment.person`), como
  ya copiaba la plataforma.
- **`conditionalDisplay` solo lee la conversación.** Sirve `personId`, pero no los campos
  de la persona: la conversación carga sus relaciones solo con su identificador.
- **Sin persona, Twenty quita la pestaña entera**, porque todos sus widgets quedan
  ocultos. Por eso cada una lleva un único widget.
- **El lápiz de la cabecera no se quita.** Cada tabla lo lleva, y cambia la persona de la
  conversación: el primer salto es editable, y tiene que serlo para enlazar.
- **Un apply no valida la cadena.** Una tabla mal encadenada se instala sin error y no
  pinta nada. Lo vigilan las pruebas `ficha-de-la-conversacion.test.ts` de las dos apps
  y una sonda de contrato.

**El precio: Subscriptions depende de Chat** en el manifiesto. Nombra la ficha y su
relación `person`, así que Chat se instala antes, y desinstalar Chat se lleva sus
pestañas. Lo decidió el dueño; está en ESQUEMA.md, «Acoplamiento con Chat».

## Séptima corrección — 2026-09-26: sin atajos de teclado

El dueño quitó todos los atajos de la bandeja, también `/` y `#`. De la segunda
corrección quedaba en pie `/` para respuestas rápidas, `#` para macros y `Escape` para
cerrar. Ahora queda solo `Escape`: cierra el selector y quita la cita. Los atajos con
modificador nunca llegaron a funcionar, porque el sandbox no los entrega. Se va también
el diálogo de ayuda que lo explicaba.

- **Un botón junto a «Enviar»** sustituye a `/`:
  - con la ventana abierta, o en una nota, lista las respuestas rápidas;
  - con la ventana de WhatsApp cerrada, lista las plantillas aprobadas de la bandeja,
    que es lo único que saldría;
  - si no se puede escribir, está apagado y dice por qué.
- **Elegir no envía.** La respuesta rápida va al cuadro de texto, debajo de lo escrito.
  La plantilla abre su formulario:
  - con la vista previa completa, pie incluido;
  - con los huecos que se saben del cliente ya rellenados, sin pisar lo que el agente
    escriba mientras llegan.
  - Se envía con «Enviar».
- **Con la ventana cerrada, el cuadro de texto queda en solo lectura.** Antes se podía
  escribir en él para teclear la `/`.
- **Las macros salen de la bandeja.** Sus funciones siguen, porque las usan la IA y el
  workflow «Run a chat macro».

El selector va en línea, encima del cuadro, como iba el menú: `createPortal` no pinta
dentro del sandbox. Su buscador no se enfoca solo, porque `focus()` lanza.
La lógica, probada, vive en `src/ui/composer-menu.ts`, y la pieza en
`src/ui/ComposerPicker.tsx`.

El criterio 1 («cambiar de conversación con el teclado») deja de estar en juego. Ya no
hay atajos que medir.

## Octava corrección — 2026-09-26: la tarjeta del cliente, un componente en la ficha

> Sustituida por la **décima corrección** (2026-09-27): la tarjeta pasa a ser una lista en
> la pestaña «Cliente», y sus botones, comandos del pie.

La sexta corrección descartó una tarjeta curada como componente propio: el dueño prefería
todo en el detallado, y en 2.42.6 un componente como widget es frágil. Ese mismo día el
dueño pidió lo contrario, **una tarjeta ordenada arriba del detalle**, con los botones
que había en el panel «Cliente». Aceptó el riesgo.

- **Qué es.** Un componente de Subscriptions (`customer-card.front-component.tsx`), colgado
  de la pestaña «Record» de la conversación de Chat en el índice 0 y solo con persona.
  - Enseña unas seis líneas: nombre y etapa; plataforma, descuento y desde cuándo es
    cliente; lo cotizado; la suscripción que importa ahora; el motivo si está perdido;
    y el siguiente paso.
  - Debajo, Cotizar, Seguimiento y Nuevo servicio. No lleva teléfono ni correo.
  - Sustituye a la tarjeta «Persona» de Twenty y al panel «Cliente» de la persona.
- **Los campos de Chat pasan a ser un widget suelto en el índice 10.** En una lista
  vertical, los widgets propios de una pestaña se ordenan por el array y no admiten
  `position`. Un índice negativo se rechaza. Así que la única forma de poner algo por
  encima de los campos de Chat era sacarlos de la pestaña.
- **Los formularios vuelven a la conversación.** Cotizar, Seguimiento y Nuevo servicio se
  abren sobre la conversación y encuentran a la persona. Al terminar o cancelar reabren la
  conversación con `resetNavigationStack` en vez de cerrar el panel. El seguimiento
  enlaza la tarea también a la conversación (`targetChatConversationId`).
- **El riesgo aceptado.** La carga inicial de los layouts trae el `__typename`, pero un
  cambio en vivo llega por SSE sin él y se guarda así en IndexedDB.
  `FrontComponentWidgetRenderer` decide por ese campo. Por eso quien tenga Twenty abierto
  durante un apply que cree o cambie la tarjeta la ve «No Data», y recargar no lo
  arregla: hay que borrar `twenty-front-metadata-store`.
  - Se despliega sin nadie conectado (runbook de Railway).
  - Una instalación o un inicio de sesión nuevos no lo sufren.

## Novena corrección — 2026-09-26: adjuntar es la pestaña «Adjuntos»

El dueño pidió adjuntar directamente en el chat, soltando el fichero o eligiéndolo
del dispositivo. **Dentro del composer sigue sin poderse en 2.42.6**, medido en el
código del renderer:

- al soltar llegan solo coordenadas;
- el selector entrega nombre, tamaño y tipo, sin contenido (`serializeFileList`);
- el sandbox no puede subir un fichero con `fetch`.

Así que el fichero se suelta en la UI nativa de Twenty, y la app hace el resto:

- **La pestaña «Adjuntos»** (antes «Adjuntar») lleva el widget de ficheros de Twenty:
  su zona de soltar, su selector y la lista, lo más reciente primero. Cada fichero es
  un `attachment` estándar de la conversación. Sustituye al campo «Adjuntar al canal»
  (`outboxAttachments`), que se vaciaba al enviar y no dejaba rastro.
- **`chat-send-attachments`** lo manda al canal. Escucha `attachment.created`, y un
  cron por minuto recoge lo que el evento no llegó a mandar.
  - Relee el adjunto para tener la URL firmada.
  - Lo manda con el token de quien lo soltó, un mensaje por fichero y en orden.
  - Rechaza lo que no llegaría: la conversación fuera de Chatwoot, la ventana cerrada,
    más de 16 MB.
  - Cada adjunto guarda cómo fue en dos campos de la app (`chatDeliveryStatus`,
    `chatDeliveryError`). Solo se manda uno sin estado, y lo primero que se escribe
    es «Enviando», así que **nunca sale dos veces**. Uno que lleva «Enviando» cinco
    minutos pasa a fallido: pudo haber llegado.
  - Si no sale, quien lo soltó recibe un aviso «File not sent» en «Mis avisos».
- **Las notas de voz** van por el mismo camino: se suben al campo de fichero del
  adjunto y se crea el adjunto.
- **El composer:**
  - el clip abre la pestaña;
  - arrastrar un fichero encima también la abre;
  - soltarlo encima no navega y dice que se suelte en «Adjuntos». El host previene lo
    que haría el navegador en cuanto el elemento declara `onDragOver` y `onDrop`
    (`createDropTargetGuardProps`).
- **`CHAT_ATTACHMENTS_DRY_RUN=true`** hace todo menos mandarlo: para probar en local
  sin escribirle a nadie.

## Décima corrección — 2026-09-27: «Conversación» y «Cliente»

La tarjeta del cliente de la octava corrección no le gustó al dueño. Pidió dos pestañas
para atender, cada una con lo suyo:

- **«Conversación»** (hasta ese día «Ficha»): los campos de la conversación, sueltos en el
  índice 10. A página completa va fijada a la izquierda, así que el nombre solo se ve en
  el panel lateral y en el móvil.
- **«Cliente»**: todo lo del cliente, de arriba abajo, por índice:
  - sus datos, una lista ordenada de solo lectura (0);
  - sus suscripciones (1) y sus pagos (2), de Subscriptions;
  - sus conversaciones (10) y un aviso de «sin cliente» (11), de Chat.
  - Sustituye a la tarjeta y a las pestañas sueltas «Suscripciones», «Pagos» y
    «Conversaciones». Es la antigua pestaña «Conversations», con el mismo id.
- **Los datos, una lista y no una tarjeta.** Mismas filas y en el mismo orden, para que cada
  una esté siempre en su sitio: nombre, etapa y desde cuándo, teléfono, correo, plataforma,
  nivel de precio, cliente desde, cotizado, suscripción o prueba, el motivo si está perdido
  y, debajo, el siguiente paso.
  - La tarjeta nativa de Twenty no sirve: desplegada enseña todos los campos en orden
    alfabético de nombre interno, sin relaciones, y no se configura.
  - **Con el aspecto de la lista de campos de Twenty** (decisión del dueño, el mismo día):
    el icono de cada campo y su nombre en gris en una columna de 110 px; un valor vacío
    enseña el nombre del campo en gris más claro; el nombre y la plataforma, chips con el
    avatar de Twenty que abren su registro; la etapa y el nivel de precio, etiquetas en
    los colores de sus campos. Es nuestro componente, de solo lectura: un campo de la
    persona se edita en la persona.
  - **Sin el marco de Twenty.** Twenty pone un borde de 1 px con esquinas redondeadas
    alrededor de todo componente de una app (`StyledWidgetContentFrame`), y ninguna opción
    del widget lo quita. Se quita con una regla global acotada al widget que lleva nuestro
    marcado (`data-customer-details`), la misma técnica que la bandeja de Chat. Si Twenty
    cambia `.widget` o `data-widget-id`, el marco vuelve y nada se rompe.
- **Las acciones, en el pie con las demás.** «Nuevo servicio» va fijado, y en el pie del
  panel queda `⋮ ♡ [Nuevo servicio]`. Cotizar y Seguimiento, en «⋯» y ⌘K.
  - Twenty solo pone texto al primer fijado con etiqueta corta, y todos los de una app
    tienen la posición 0: se fija uno solo.
  - A página completa no hay menú «Opciones»: lo que no está fijado queda en ⌘K.
  - Un comando no ve la etapa de la persona. «Nuevo servicio» sale también con un
    cliente bloqueado, y lo rechazan el formulario y la ruta; la tarjeta escondía sus
    botones.
- **El aviso sin cliente.** Twenty quita una pestaña cuyos widgets quedan todos ocultos
  (`getTabsWithVisibleWidgets`), y sin persona todo lo de «Cliente» se oculta. El aviso,
  que solo sale sin persona, mantiene la pestaña y dice cómo enlazarla. En producción, 3
  de las 4 conversaciones no tenían persona.
- **La trampa de mudar un widget de una pestaña que se borra.** Twenty borra las pestañas
  antes de actualizar los widgets, y el borrado cae en cascada sobre los suyos. Las
  tablas de Subscriptions, que salían de sus pestañas, llevan ids nuevos: con el id de
  antes desaparecerían en silencio. Los widgets cuya pestaña sobrevive conservan el suyo.

