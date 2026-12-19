# Tres huecos del resumen F5–F11 — revisión y medidas alternas

> Revisión de tres de los «no se pudo» de `resumen-f5-f11.md`: **tiempo real**,
> **adjuntar un fichero desde el composer** y **badge de no leídos en la
> navegación**. Para cada uno: qué se confirma, qué hay que matizar, y qué
> medidas alternas existen con su coste.
>
> Fecha: 2026-09-07. Upstreams fijados: Twenty `sdk/v2.37.0`, Chatwoot `v4.17.1`.

## Cómo leer las afirmaciones de este documento

El resumen tiene una sección —«Cuatro cosas que dimos por ciertas y eran
falsas»— que existe porque en su momento se escribió como verdad algo que solo
se había supuesto. Para no repetirlo, cada afirmación de aquí lleva su nivel de
evidencia:

| Marca | Qué significa |
|---|---|
| **[código]** | Leído en el fuente de los upstreams fijados, con archivo y línea. No se ejecutó nada. |
| **[esquema]** | Leído en `apps/chat-app/node_modules/twenty-client-sdk/dist/core/generated/schema.ts`, que es el esquema real de **este** workspace, con sus objetos ya instalados. |
| **[por medir]** | Se deduce del código pero **no está comprobado en ejecución**. No es un hecho todavía. |

Nada de lo que sigue se probó contra el navegador ni contra el servidor. Es una
revisión de fuentes, y por eso lo que propone son **candidatos con evidencia**,
no resultados.

---

## 0 · Dos matices al resumen antes de empezar

Las dos frases del resumen son correctas en lo esencial. Las dos necesitan un
matiz que abre camino.

### «Origen opaco y sin salida de red directa»

Exacto para el sandbox. Incompleto para el módulo entero, porque hay dos vías de
red y solo una está cerrada:

1. **Desde el worker.** `globalThis.fetch` está reemplazado por un proxy que
   manda la petición al host cuando la URL cae en una lista de orígenes, y deja
   pasar al `fetch` nativo —que muere por el origen opaco— cuando no
   **[código: `remote/worker/fetch-proxy/utils/installHostFetchProxy.ts`]**. La
   lista se construye con `apiUrl`, `functionsBaseUrl`, `componentUrl` y
   `sharedDependenciesUrl`, y nada más
   **[código: `host/fetch/utils/buildHostFetchPolicyFromFrontComponentUrls.ts`]**.
   Chatwoot nunca está en esa lista: aunque el navegador dejara salir la
   petición, el host la rechazaría con
   `FRONT_COMPONENT_HOST_FETCH_BLOCKED_ORIGIN`. **El bloqueo es doble, y el
   segundo candado es de Twenty, no del navegador.**

2. **Desde los elementos que el host pinta.** Un front component que renderiza
   `<img src="…">` no hace una petición desde el sandbox: el host crea un `<img>`
   de verdad en **su** documento **[código: `host/generated/host-component-registry.ts:53`,
   `host/elements/utils/createHtmlHostWrapper.ts`]**. Esa carga no pasa por la
   lista de orígenes ni por el origen opaco, y no hay cabecera CSP que la limite
   —no se encontró ninguna en `twenty-server` ni en el `index.html` de
   `twenty-front` **[código]**. Los tags disponibles incluyen `img`, `iframe`,
   `video`, `audio` y `form`.

Esto no da tiempo real por sí solo, pero sí abre un canal de señal de un bit
hacia dentro del worker. Se desarrolla en §1.6.

### «Los ~5 s son el suelo, no un punto de partida»

**El polling sí es el único mecanismo** —eso se confirma, y con un argumento más
fuerte que el del resumen (§1.1). Pero **los 5 s no son un suelo de la
plataforma**: son el intervalo que se eligió para una consulta cara. El suelo
real lo pone el coste de lo que se pregunta, y hoy se pregunta lo más caro que
hay: 30 conversaciones con sus relaciones, cada cinco segundos, se mire o no se
mire la pantalla.

Existe una pregunta de coste casi nulo que responde «¿cambió algo?» sin traer
una sola fila, y **ya está en el esquema de este workspace** (§1.2).

---

## 1 · Tiempo real

### 1.1 Lo que se confirma, y un hallazgo que lo agrava

Confirmado tal cual lo dice el resumen:

- El iframe se crea con `sandbox = 'allow-scripts'`, sin `allow-same-origin`
  **[código: `remote/sandbox/utils/createFrontComponentSandboxIframe.ts:1`]**.
- El puente no puede transportar un flujo: el host hace `await response.text()`
  sobre la respuesta entera antes de devolverla, con un tope de 50 MB
  **[código: `host/fetch/utils/serializeResponseToHostFetchResult.ts`]**. Con eso
  **SSE queda descartado también por el puente**, no solo por el navegador: aunque
  el origen dejara abrir un `EventSource`, el `fetch` proxiado nunca entrega nada
  hasta que el servidor cierra.
- El SDK de front components no exporta ninguna API de suscripción
  **[código: `twenty-sdk/src/sdk/front-component/index.ts`]**. Las únicas cosas
  que el host puede empujar al worker son `render`, `updateContext`,
  `onConfirmationModalResult`, `pushGeometryUpdates` y `pushMediaSessionEvents`
  **[código: `types/WorkerExports.ts`]** — más los eventos de DOM.

Y el hallazgo que agrava el diagnóstico, porque cambia a quién hay que pedirle
la solución:

> **~~Twenty no tiene tiempo real en ninguna capa.~~ Era falso** (corregido el
> 2026-09-17, #145). La búsqueda original miró `graphql-ws` y los WebSocket, y
> Twenty no usa ninguno de los dos: usa **SSE**. El servidor expone
> `onEventSubscription` en `/metadata`
> **[código: `twenty-server/src/engine/subscriptions/event-stream.resolver.ts`,
> ya en v2.37.0]** y el front monta `SSEProvider` siempre
> **[`WorkspaceAppProviders.tsx`]**. **Medido el 2026-09-17**: con la ficha de
> una conversación abierta en el navegador, un cambio de `title` hecho por otro
> cliente apareció en la página y en el título de la pestaña sin recargar.
>
> Lo que sigue en pie es el techo de verdad: **ese stream no llega al sandbox**.
> El iframe tiene origen opaco, el puente espera la respuesta entera y el SDK de
> front components no expone ninguna API de suscripción. Por eso lo que hay que
> pedirle a Twenty es concreto: que el stream SSE que ya tiene llegue a los
> front components.

La consecuencia práctica es incómoda y conviene tenerla escrita: **el fork
aditivo de `twenty-front` que ADR-0001 dejó descartado tampoco trae tiempo real
de regalo** para lo nuestro: heredaría el SSE de Twenty para los registros
nativos, pero los mensajes de Chatwoot no viajan por ahí. En el fork desaparece el origen opaco y se podría abrir el
ActionCable de Chatwoot a mano —eso sí es cierto— pero habría que escribir el
cliente, el mapeo de eventos y la reconciliación con el espejo. El fork deja de
ser «lo mismo pero con WebSocket» y pasa a ser «lo mismo, más un cliente de
tiempo real que hay que mantener contra dos upstreams». Es un argumento **a
favor** de seguir con la app, no en contra.

### 1.2 Medida 1 — Latido por agregados (recomendada)

El coste de un poll no es la frecuencia: es lo que se pide. Hoy `loadConversations`
pide 30 nodos con 19 campos cada uno, más las relaciones, cada 5 s
**[`apps/chat-app/src/ui/chat-api.ts`, `CONVERSATION_FIELDS`]**.

Twenty expone agregados **en la propia conexión**, calculados sobre el conjunto
filtrado. Verificado en el esquema generado de este workspace, no en la
documentación **[esquema]**:

| Campo | Dónde | Para qué sirve aquí |
|---|---|---|
| `totalCount` | `ChatConversationConnection` | detecta altas y bajas |
| `maxUpdatedAt` | `ChatConversationConnection` | detecta cualquier escritura del espejo |
| `maxLastMessageAt` | `ChatConversationConnection` | detecta mensaje entrante |
| `sumUnreadCount` | `ChatConversationConnection` | el número de no leídos (§3) |
| `minWaitingSince` | `ChatConversationConnection` | el más antiguo esperando |
| `totalCount`, `maxSentAt` | `ChatMessageConnection` | el hilo abierto |
| `countFalseIsRead` | `ChatNotificationConnection` | avisos sin leer (§3) |

La medida es un cambio de forma, no de arquitectura:

```
cada ~1 s   →  una consulta con dos campos raíz —conversaciones y mensajes—
               pidiendo solo agregados: cero `edges`, cero filas
si el cursor no se movió  →  no se hace nada más
si se movió               →  se relee la página / el hilo como hoy
```

Los dos agregados caben en **una sola petición**. Corrección sobre lo que decía
antes esta línea: **no son «tres conexiones aliaseadas»**. El runtime de genql que
trae el cliente no conoce alias —solo `__args`, `__scalar`, `__name` y
`on_<Tipo>`, y emite el nombre de cada clave tal cual— así que se pueden pedir
campos raíz **distintos** en una operación, que es lo que hace falta, pero no el
mismo dos veces con filtros distintos. Aquí no se necesita: son dos.

Lo que da: latencia de 5 s a ~1 s. Lo que no da: sigue siendo polling, y la
latencia total incluye lo que tarde el webhook de Chatwoot en llegar y escribirse.

**Y una corrección sobre el tráfico, que esta sección decía mal.** Antes ponía
«menos tráfico que ahora, no más». Vale para la **carga útil** —el latido no trae
ni una fila, y hoy cada tick arrastra 30 conversaciones con relaciones más 50
mensajes más sus adjuntos— y vale para una bandeja tranquila. **No vale para el
número de peticiones**: en reposo se pasa de 0.6/s a 1/s, y en una bandeja con
cambio constante cada latido dispara una relectura completa, hasta **5×** las de
hoy. El backoff de §1.4 es lo que hace tolerable la primera mitad; para la segunda
no hay compensación, y es el precio.

**Coste:** bajo. Toca `chat-api.ts` (una función nueva) y los dos `useEffect` de
`inbox.front-component.tsx`.

**Medido el 2026-09-07, ya no es una suposición.** La consulta de agregados
tarda **24–35 ms** contra el servidor y **21–34 ms** medida desde dentro del
sandbox, con el espejo en 3 conversaciones y 17 mensajes. A ese volumen el
`MAX(updatedAt)` sin índice no se nota; el `[por medir]` sobre el índice sigue
abierto **para un espejo grande**, y la sonda que lo vigila ya está escrita —«La
conexión sirve agregados sin traer filas», en `tests/contract/run.mjs`, imprime
la duración en cada ejecución. El manifiesto admite `indexes` el día que haga
falta **[código: `twenty-shared/src/application/manifestType.ts:37`]**.

**Y el tráfico, medido en el navegador con la bandeja quieta:** 12 peticiones en
12.4 s —**0.97/s**— sumando **5448 bytes**, o sea **454 bytes de media**. Contra
las 3 peticiones cada 5 s de kilobytes cada una que hacía antes. Confirma las dos
mitades de la corrección de arriba: más peticiones, mucho menos dato.

### 1.3 Medida 2 — Eco optimista en las acciones propias

Buena parte de la sensación de «esto no es tiempo real» no la produce el mensaje
de otro: la produce el propio. Hoy, al enviar, el composer se limpia y se
**espera 1200 ms** antes de releer el hilo
**[`inbox.front-component.tsx:458`]**; al cambiar estado o prioridad, otros
1200 ms **[`:432`]**. Durante ese segundo largo la pantalla no dice nada.

La medida: pintar el mensaje enviado en el acto, marcado como «enviando», y
dejar que el siguiente latido lo sustituya por el del espejo —cotejando por
`chatwootMessageId`, que ya se pide en `fetchThread`. Si el latido no lo trae en
N segundos, la burbuja pasa a «no confirmado» en vez de desaparecer.

Lo mismo para el panel de acciones: aplicar el cambio en local y revertirlo si el
espejo no lo confirma.

**Coste:** bajo. **Efecto sobre la percepción:** probablemente mayor que el de
bajar el poll, porque afecta a la acción que el agente hace cada minuto.

### 1.4 Medida 3 — Backoff por inactividad

Un latido de 1 s no se puede dejar corriendo toda la noche en una pestaña
olvidada. Y no hay `visibilitychange`: el `document` del sandbox es virtual.

Lo que sí hay es los propios manejadores del componente. Un `ref` con la marca
de tiempo del último evento de usuario (tecla, clic, scroll) y del último cambio
de cursor da una escalera honesta:

| Situación | Ritmo |
|---|---|
| Hubo cambio o interacción hace < 2 min | 1 s |
| Sin cambios ni interacción, < 10 min | 5 s |
| Más de 10 min | 30 s, y se recupera al primer evento |

**Coste:** bajo. Es la condición para que la medida 1 no salga más cara que lo
que arregla.

**Medido el 2026-09-07, sin nadie delante**: 1 s → **5 s a los 2.5 min** → **30 s
a los 10.5 min**, muestreando cada 20 s con la bandeja en un filtro vacío. Un
clic la devuelve a 1 s en el acto.

La primera corrida se reinició a los 4 minutos, y el motivo vale la pena: la
conversación seguía **seleccionada**, así que el cursor del hilo la miraba y un
mensaje de prueba la movió. O sea que el reinicio fue correcto —el sistema
detectó un cambio real y despertó— y lo que estaba mal era el aislamiento de la
prueba. Es justo la propiedad que esta medida quería comprobar: la señal no es
«el agente tecleó», es «pasa algo».

### 1.5 Medida 4 — Long-poll en una logic function: **descartada, con motivo**

Es la primera idea que aparece y parece buena: una ruta HTTP que retenga la
respuesta hasta que haya novedad. `timeoutSeconds` llega hasta 900 y la columna
lo admite **[código: `logic-function.entity.ts:63`, `@Check("timeoutSeconds" >= 1 AND
"timeoutSeconds" <= 900)`]**,
así que retener 25 s es legal.

No sale a cuenta, por tres cosas medidas en el fuente:

1. **Dentro de la función no hay una espera barata.** `kv` no es memoria ni
   Redis: cada `kv.get` es una petición GraphQL contra el servidor, que acaba en
   Postgres **[código: `twenty-sdk/src/sdk/logic-function/key-value/kv.ts`]**. Un
   bucle que consulte cada 500 ms durante 25 s son 50 ida y vuelta por agente y
   por ciclo. El cliente preguntando una vez por segundo cuesta la mitad.
2. **Cada invocación es cara.** Con `LOGIC_FUNCTION_TYPE: LOCAL` —que es lo que
   usa `infra/docker-compose.yml:21`— cada ejecución crea un directorio temporal,
   ensambla `node_modules` y **lanza un proceso hijo**
   **[código: `logic-function-drivers/drivers/local.driver.ts`]**. Un proceso hijo
   retenido 25 s por agente conectado.
3. **Hay un cubo de fichas.** 1000 ejecuciones por minuto y workspace por defecto
   **[código: `config-variables.ts:702`, `LOGIC_FUNCTION_EXEC_THROTTLE_LIMIT`]**.
   El long-poll no lo agota, pero se come presupuesto que hoy usan las
   operaciones reales del agente.

Queda escrito aquí para que no se vuelva a proponer sin leer esto primero.

### 1.6 Medida 5 — El canal `<img>`: **documentada, no implementada**

Si algún día hiciera falta latencia por debajo del segundo, hay una vía que sí
cruza el sandbox y no depende de que Twenty cambie nada:

- `load` y `error` están en el mapa de eventos que el host reenvía al worker
  **[código: `constants/DomEventTypeToReactProp.ts:47` y `:64`]**, y cualquier
  prop que empiece por `on` se envuelve y se serializa
  **[código: `host/elements/utils/buildHostReactPropsFromRemoteProps.ts`,
  `host/events/utils/isEventHandlerKey.ts`]**.
- `img` es un tag soportado y lo pinta el host en su propio documento
  **[código: `host/generated/host-component-registry.ts:53`]**.

Es decir: un `<img src="…/chat/wait?cursor=X">` cuyo servidor retenga la
respuesta y devuelva un píxel cuando haya novedad **entrega un aviso de un bit
dentro del worker**, sin pasar por el `fetch` proxiado ni por la lista de
orígenes.

No se propone implementarlo, por honestidad con el punto anterior: la parte cara
sigue siendo la del servidor, que es exactamente la que §1.5 descarta. El truco
solo se vuelve interesante el día que exista un despertador barato del lado del
servidor —hoy no lo hay. Y arrastra un problema propio: un `<img>` no lleva
cabecera `Authorization`, así que la ruta tendría que ir sin auth y validar un
token efímero por query string, con todo lo que eso obliga a pensar.

Se deja escrito porque es un hallazgo que no estaba en ADR-0001 y porque explica
que **el sandbox es menos hermético de lo que el resumen sugiere**: lo hermético
es la salida de red *del worker*, no la del componente.

### 1.7 Forzar el WebSocket — qué costaría de verdad

Es la idea que vuelve cada vez que alguien lee que no hay tiempo real, así que
conviene tenerla contestada por escrito y no discutirla otra vez de memoria.

#### La última puerta dentro del sandbox también está cerrada

Quedaba una vía que ADR-0001 no exploró: un front component puede pintar un
`<iframe>`, y un iframe es un contexto de navegación de verdad, capaz de abrir su
propio WebSocket. **No puede.** El host impone el atributo `sandbox` a todo
iframe que pinta, y `allow-same-origin` está en una lista negra explícita —junto
con `allow-top-navigation` y `allow-popups-to-escape-sandbox`— **[código:
`host/elements/utils/sanitizeIframeSandbox.ts`, aplicado en
`host/elements/hooks/useHtmlHostElementProps.ts:50`]**. El iframe anidado hereda
el mismo origen opaco y cierra con 1006 igual que el worker.

Con eso, forzar el WebSocket **obliga a modificar código que no es nuestro**. No
hay variante dentro de las reglas.

#### Las puertas que quedan

| Puerta | Qué habría que hacer | Por qué no |
|---|---|---|
| **A · Parchear el renderer** para que no quite `allow-same-origin` | una línea en `sanitizeIframeSandbox` | ver abajo: no es aflojar una bandera, es borrar el aislamiento |
| **B · Fork de `twenty-front`** | la bandeja fuera del sandbox, con su cliente de ActionCable escrito a mano | el rebase semanal de ADR-0001, más un cliente de tiempo real propio (§1.1: no hay nada que reutilizar) |
| **C · Un WebSocket en la página host** | — | no hay código del host que sea nuestro. No es una puerta |

Sobre la A, que es la que parece barata: el documento del sandbox es un `srcdoc`,
así que con `allow-scripts` **y** `allow-same-origin` hereda el origen del padre.
Desde ahí puede leer el DOM de Twenty, su `localStorage` —donde vive el token de
acceso— y quitarse su propio atributo `sandbox`. Es la razón de que Twenty tenga
un test que afirma que lo quita **[código:
`host/elements/utils/__tests__/sanitizeIframeSandbox.test.ts`, «should strip
allow-same-origin while keeping allow-scripts»]**. Un PR que lo revierta se va a
rechazar, y con razón; y mantener el parche contra releases semanales es
exactamente el impuesto que ADR-0001 se negó a pagar.

#### Lo que se lleva puesto, valga la puerta que valga

**Credenciales.** El canal de Chatwoot exige `pubsub_token`, `user_id` y
`account_id` como parámetros de suscripción **[código:
`chatwoot/app/channels/room_channel.rb`, `current_user` y `pubsub_token`]**. Hoy
los tokens de Chatwoot viven en `kv`, del lado del servidor, y solo los tocan las
logic functions. Esto mete un token de Chatwoot por agente en el navegador.

**Alcance.** `ensure_stream` hace `stream_from "account_#{id}"` para los usuarios
**[código: mismo archivo]**. El navegador del agente recibiría los eventos de
**toda la cuenta**, no los de sus conversaciones. El acotado por objeto de Twenty
deja de aplicar a lo que llega por el cable —y el acotado por fila ya estaba
fuera de alcance en la edición comunitaria, según el resumen.

**Y la implicación de fondo: la verdad se parte en dos.** El webhook y el
broadcast salen del mismo despacho de evento, los dos como jobs de Sidekiq:
`WebhookJob.perform_later` **[código:
`chatwoot/app/listeners/webhook_listener.rb:116`]** y
`ActionCableBroadcastJob.perform_later` **[código:
`chatwoot/app/listeners/action_cable_listener.rb:230`]**. Pero el del cable es un
publish a Redis, y el del webhook es un POST HTTP a Twenty **más** una ejecución
de logic function **más** las escrituras del espejo. **El socket siempre va a
llegar antes que el espejo.** De ahí salen dos caminos, y ninguno es bueno:

- **Socket como señal** para releer → releés y el espejo todavía no lo tiene.
  Harían falta reintentos con backoff, y la ganancia tiende a cero.
- **Socket como dato** → la bandeja muestra un mensaje que el CRM no tiene. Dos
  verdades: dedupe por `chatwootMessageId`, orden entre las dos fuentes, y qué
  hacer si el webhook nunca llega. Es reintroducir dentro de la bandeja el
  problema de «las dos puertas» que este proyecto existe para cerrar.

#### Dónde sí valdría la pena

Para ser justos con la idea: **escritura en curso y presencia**. Son datos que no
tienen espejo ni webhook, así que no hay verdad que partir, y su valor caduca en
segundos —justo el perfil que el polling sirve mal. Pero eso no es «tiempo real
para los mensajes», que es lo que el resumen daba por perdido.

### 1.8 Resumen de tiempo real

| Medida | Latencia | Coste | Estado |
|---|---|---|---|
| Latido por agregados | 5 s → ~1 s | bajo | **recomendada** |
| Eco optimista | 1.2 s → 0 en lo propio | bajo | **recomendada** |
| Backoff por inactividad | — | bajo | **recomendada** (condiciona la primera) |
| Long-poll en logic function | ~0 | alto | descartada, §1.5 |
| Canal `<img>` | ~0 | medio + servidor | documentada, no implementada |
| Parche a `sanitizeIframeSandbox` | ~0 | borra el aislamiento | **no**, §1.7 |
| Fork de `twenty-front` | ~0 | muy alto | **no da tiempo real de regalo**, §1.1 y §1.7 |
| Suscripción del SDK / `allow-same-origin` upstream | ~0 | upstream | pedir, no esperar |

---

## 2 · Adjuntar un fichero desde el composer

### 2.1 Lo que se confirma

Todo lo del resumen, y algo más que también cierra puertas:

- `serializeFileList` recorta cada `File` a `name`, `size`, `type` y
  `lastModified`, y descarta el resto **[código:
  `host/events/utils/serializeFileList.ts`]**.
- **Arrastrar tampoco vale.** `onDrop` sí se reenvía —hay incluso un guard que
  prepara el `dragover` para que el `drop` llegue **[código:
  `host/elements/utils/createDropTargetGuardProps.ts`]**— pero `serializeEvent`
  nunca mira `dataTransfer` **[código: `host/events/utils/serializeEvent.ts`]**.
  Del arrastre no llega ni el nombre del fichero.
- **Pegar solo trae texto**, y cortado a 100 000 caracteres **[código:
  `host/events/utils/applyPasteClipboardText.ts`,
  `constants/MaxSerializedEventTextLength.ts`]**.
- Y aunque hubiera bytes, el `fetch` del worker no los podría mandar: el puente
  solo acepta cuerpos `string` o `URLSearchParams`, y lanza `TypeError` con
  cualquier otra cosa **[código:
  `remote/worker/fetch-proxy/utils/getTextBodyFromFetchRequestArguments.ts`]**.

### 2.2 El dato que cambia el diagnóstico

El resumen lo cuenta como una limitación del puente. **No lo es.**

El mismo transporte host→worker ya lleva binario hoy: cuando hay una grabación en
curso, el host empuja cada trozo como `{ type: 'recorder-data', recorderId,
data: event.data }`, y `data` es un `Blob`
**[código: `host/media/utils/createFrontComponentMediaSessionHost.ts`]**, que el
worker recibe como `Blob` de verdad **[código:
`polyfills/media/types/WorkerMediaBridge.ts`, `onData: (data: Blob) => void`]**.

Y del otro lado, `uploadFile` del SDK pide justamente un `Blob` y lo sube
host-side **[código: `frontComponentHostCommunicationApi.ts`,
`UploadFileFunction = (file: Blob, params) => …`]**.

> El transporte sabe llevar ficheros. `serializeFileList` **decide** no
> llevarlos. Es una línea de política, no una barrera de arquitectura.

Eso convierte el hueco en un PR upstream pequeño y bien acotado (§2.6) — y hasta
que llegue, en dos medidas que se pueden escribir hoy.

### 2.3 Y la pata del servidor no es problema

Conviene decirlo porque condiciona el diseño: **mandar el fichero a Chatwoot no
requiere multipart**. `MessageBuilder` acepta cada entrada de `attachments` como
fichero subido **o como una cadena**, y si es cadena la resuelve como `signed_id`
de ActiveStorage **[código: `chatwoot/app/builders/messages/message_builder.rb`,
`attachment_file_type` → `file_type_by_signed_id`]**. Chatwoot expone
`direct_uploads` para obtener ese id **[código: `chatwoot/config/routes.rb:177`]**.

Además, una logic function corre en Node, no en el sandbox: ahí `fetch` con
`FormData` funciona sin más. Cualquiera de los dos caminos sirve.

### 2.4 Medida A — El campo `FILES` nativo (recomendada, se puede hoy)

La idea es sacar la elección del fichero del sandbox y dársela a la UI de Twenty,
que sí tiene un selector de ficheros de verdad **[código:
`twenty-front/.../FilesFieldInput.tsx`, que usa `useFileUpload`]**.

```
1. Campo nuevo `outboxAttachments` de tipo FILES en `chatConversation`.
   El SDK admite el tipo FILES [código: twenty-sdk/.../validate-fields.ts:43].

2. En la bandeja, un botón «Adjuntar» que llama a
   openSidePanelPage({ page: SidePanelPages.ViewRecord,
                        recordId, objectNameSingular: 'chatConversation',
                        tab: '…' })
   [código: frontComponentHostCommunicationApi.ts, OpenSidePanelPageParams].
   El agente suelta el fichero en el panel nativo.

3. Logic function con disparador de evento de base de datos sobre
   chatConversation.updated: si outboxAttachments trae algo,
     · lee la URL firmada que guarda el campo,
     · la descarga —la sirve /files/:folder/:id con FileByIdGuard, que valida
       el token de la URL, sin sesión [código: file.controller.ts:192],
     · la manda a Chatwoot con el mensaje,
     · vacía el campo.
```

Lo que gana, más allá de que el fichero salga: el adjunto queda **registrado en
el CRM**, con su conversación, y no solo en Chatwoot.

Lo que cuesta: la UX es peor que un clip en el composer. Son dos clics y un panel
lateral. Es el precio de no tener los bytes.

**[por medir]** Que el valor del campo `FILES` que llega al handler traiga una
URL utilizable desde el servidor y no una que caduque antes de usarse
—`FILE_TOKEN_EXPIRES_IN` es configurable **[código: `file-url.service.ts:106`]**.

### 2.5 Medida B — Nota de voz (complemento, se puede hoy)

Es el único caso en que el worker **sí** puede tener bytes reales: la captura de
medios está expuesta y devuelve `Blob` (§2.2). Con eso:

```
getUserMedia({ audio: true }) → MediaRecorder → Blob
  → uploadFile(blob, { fieldMetadataId })    (host-side, admite binario)
  → misma logic function que la medida A
  → Chatwoot, marcándolo como is_voice_message
    [código: chatwoot/app/builders/messages/message_builder.rb, tag_voice_message]
```

No cubre «adjuntar un PDF», que es lo que pedía el resumen. Sí cubre un caso de
soporte real en WhatsApp y Telegram, y se apoya en la misma pata de servidor que
la medida A, así que el coste marginal es pequeño si A ya está.

**[por medir]** Que la captura esté habilitada en la superficie donde vive la
bandeja: el host puede montar el hilo **sin** sesión de medios, y en ese caso
`mediaStartStream` devuelve `NotSupportedError` **[código:
`host/thread/utils/createFrontComponentHostThread.ts`,
`MEDIA_SESSION_UNAVAILABLE_FAILURE`]**. Es lo primero que hay que comprobar antes
de escribir una línea de esto.

### 2.6 Medida C — `<form>` nativo al route: **descartada, con motivo**

Tentadora, porque `form`, `input` e `iframe` son tags soportados y el host los
pinta de verdad: un `<form method="post" enctype="multipart/form-data"
target="un-iframe-oculto">` haría que **el navegador** subiera el fichero a una
ruta de logic function, sin pasar por el worker.

No funciona, por dos razones independientes, y la primera es la que zanja:

1. **El envío nunca sale.** El host impone su propio `onSubmit` sobre **todo**
   `<form>` que pinta, y ese manejador hace `preventDefault` antes de reenviar el
   evento al worker **[código:
   `host/elements/hooks/useHtmlHostElementProps.ts:52`,
   `preventDefaultThenForwardToRemote`]**. No hay forma de que el navegador
   ejecute el POST nativo.
2. Y aunque saliera, llegaría roto: el evento que recibe la función se construye
   con `rawBody.toString('utf-8')` y con `isBase64Encoded` fijado a `false`
   **[código:
   `logic-function-trigger/triggers/route/utils/build-logic-function-event.util.ts`,
   `extractRawBody`]**. Un cuerpo binario no sobrevive a la conversión a UTF-8. El
   campo `isBase64Encoded` existe en el tipo, pero nadie lo pone a `true`.

La primera razón cierra también cualquier variante del truco —codificar en
base64, partir en trozos, lo que sea—: el problema no es el formato del cuerpo,
es que el formulario no se envía.

Queda escrito para que no cueste el mismo día dos veces.

### 2.7 El PR upstream, acotado

Es el arreglo de verdad, y es pequeño:

| Archivo | Cambio |
|---|---|
| `host/events/utils/serializeFileList.ts` | añadir el contenido —el `File` tal cual, que es clonable, o un `ArrayBuffer`— junto a los cuatro campos actuales, con un tope de tamaño |
| `types/SerializedFileData.ts` | el campo nuevo |
| `host/events/utils/serializeEvent.ts` | serializar también `dataTransfer.files`, que arregla el arrastre de paso |

El argumento para el issue ya está escrito en §2.2: el transporte demuestra hoy
que sabe llevar `Blob`, en el camino de `MediaRecorder`. No hay que pedir una
capacidad nueva, hay que pedir que se use la que ya existe.

---

## 3 · Badge de no leídos en la navegación

### 3.1 Lo que se confirma, y dónde está el hueco exactamente

- El manifiesto de un ítem de navegación tiene `type`, `name`, `icon`, `color`,
  `position` y a dónde apunta. **No tiene contador** **[código:
  `twenty-shared/src/application/navigationMenuItemManifestType.ts`]**.
- Pero el componente que lo pinta **sí** admite `secondaryLabel` —que se dibuja
  como `Etiqueta · algo`— y `rightOptions` **[código:
  `twenty-front/.../NavigationDrawerItem.tsx`, `NavigationDrawerItemProps`]**.
  Y el display de un ítem de app pasa solo `label = item.name` **[código:
  `NavigationMenuItemPageLayoutDisplay.tsx`]**.

> El hueco no está en el componente de UI, que ya sabe pintar algo a la derecha.
> Está en el manifiesto y en el componente intermedio que no le pasa nada.

Eso vuelve a ser un PR upstream acotado (§3.5).

### 3.2 El número ya existe, y no hace falta escribirlo

Verificado en el esquema generado de este workspace **[esquema]**:

```graphql
chatNotifications(filter: { isRead: { eq: false } }) { totalCount }
# o, sin filtro:
chatNotifications { countFalseIsRead }

chatConversations(filter: { status: { eq: "open" } }) { sumUnreadCount }
```

Una consulta, sin filas. Lo que falta es un sitio donde pintarlo, no una forma de
calcularlo. Eso reencuadra el problema: no es «Twenty no sabe contar», es «Twenty
no deja escribir en el menú».

### 3.3 Medida A — Un tablero con los números (recomendada, se puede hoy)

Twenty tiene un tipo de widget que es exactamente un número grande con etiqueta,
prefijo, sufijo y filtro: `AGGREGATE_CHART` **[código:
`twenty-shared/src/types/page-layout/page-layout-widget-configuration.type.ts`,
`AggregateChartConfiguration`]**. Y un tipo de página `DASHBOARD` **[código:
`PageLayoutType.ts`]**.

El detalle que lo hace declarable desde la app —y que no es obvio— es cómo viaja
la referencia al campo: en el manifiesto, `aggregateFieldMetadataId` se escribe
como **`aggregateFieldMetadataUniversalIdentifier`**, porque el tipo universal
renombra toda propiedad marcada como relación **[código:
`FormatRecordSerializedRelationProperties.type.ts`]**. Así que la app puede
apuntar a sus propios campos sin conocer ningún UUID de instalación.

Con eso, un `page-layout` nuevo de tipo `DASHBOARD` con cuatro números:

| Número | Consulta |
|---|---|
| Sin leer | `sum` de `unreadCount` sobre abiertas |
| Sin asignar | `count` de conversaciones con `assigneeName` vacío |
| SLA vencido | `count` con `slaState = BREACHED` |
| Avisos sin leer | `count` de `chatNotification` con `isRead` falso |

y el ítem de navegación «Avisos» apuntando ahí en vez de a la vista actual —o uno
nuevo, «Soporte», encima de los dos—.

Lo que da: números nativos, que Twenty refresca solo, en la pantalla en la que el
agente aterriza. Lo que no da: no es una insignia sobre el ítem; es un clic.

**Coste:** bajo-medio. Es un archivo de `page-layouts` y un ajuste de
`navigation-menu-items`, sin front component nuevo.

**[por medir]** Que `definePageLayout` de esta versión del SDK acepte
`type: 'DASHBOARD'` con widgets `GRAPH` sin pasar por el editor visual. El tipo lo
admite; el validador del SDK no se leyó entero.

### 3.4 Medida B — El aviso fuera de la app (se puede hoy, y es gratis)

Lo que un badge resuelve de verdad es «hay algo esperando **y no estoy mirando**».
Para eso ya hay un canal montado y sin usar.

Chatwoot tiene ajustes de notificación por usuario, con banderas separadas de
email y de push, y una API para leerlos y cambiarlos **[código:
`chatwoot/app/models/notification_setting.rb`,
`chatwoot/config/routes.rb:338`]**. Y desde F7 **cada `WorkspaceMember` tiene su
propio usuario en Chatwoot**, creado al primer uso.

Es decir: el aprovisionamiento puede encender las notificaciones por correo de
asignación y de mensaje nuevo para cada miembro, y el agente se entera aunque no
tenga Twenty abierto. Ninguna línea de Twenty se toca.

Dos cautelas que hay que decir al proponerlo:

- El push web de Chatwoot depende de su propio service worker, así que fuera de
  la UI de Chatwoot lo fiable es el correo.
- Encender notificaciones ajenas sin avisar es una decisión de producto, no
  técnica: debería ser una casilla en los ajustes de la app, no un valor
  impuesto por el aprovisionamiento.

### 3.5 Medida C — Renombrar el ítem con el número: **descartada, con motivo**

El label sale de `item.name` (§3.1), así que llamar al ítem «Avisos (3)»
funcionaría visualmente. No se debe hacer:

- `name` es una columna de `core.navigationMenuItem` **[código:
  `navigation-menu-item.entity.ts`]**. Escribirlo es una escritura de metadatos,
  y cada escritura de metadatos invalida la caché del workspace y obliga a todo
  el mundo a recargar el esquema. A ritmo de badge, es una tormenta.
- La tabla tiene `userWorkspaceId` nullable, pero el ítem que instala la app es
  de workspace: el número sería **el mismo para todos**, que es justo lo contrario
  de lo que un badge de no leídos significa.

Y hay un tercer motivo, de fondo: el mismo problema —«el espejo guarda el asignado
como texto, no como relación a `WorkspaceMember`»— ya está anotado en el resumen
como pendiente. **Mientras eso no se cierre, ningún badge puede ser personal**,
lo pinte quien lo pinte. Ese pendiente es prerrequisito de este, no un vecino.

### 3.6 El PR upstream, acotado

| Archivo | Cambio |
|---|---|
| `twenty-shared/src/application/navigationMenuItemManifestType.ts` | campo `badge?: { objectUniversalIdentifier, aggregate, filter }` |
| `twenty-sdk/.../define-navigation-menu-item.ts` | validarlo |
| entidad + flat entity + converter del servidor | persistirlo |
| `NavigationMenuItemPageLayoutDisplay.tsx` / display de vista | resolver el agregado y pasarlo como `secondaryLabel` |

El argumento para el issue: `NavigationDrawerItem` ya sabe pintarlo, y el
servidor ya sabe calcularlo —los agregados de conexión son los mismos que usan
los widgets `AGGREGATE_CHART`—. Lo único que falta es dejar que una app lo pida.

---

## 4 · Qué haría, y en qué orden

| # | Qué | Hueco | Coste | Por qué en este orden |
|---|---|---|---|---|
| 1 | Eco optimista en enviar y en el panel de acciones | tiempo real | bajo | quita el retardo que el agente nota más, y no depende de nada |
| 2 | Latido por agregados + backoff | tiempo real | bajo | 5× de latencia y **menos** tráfico; hay que hacerlo con el backoff, no sin él |
| 3 | Tablero de números + ítem de navegación | badge | bajo-medio | da el número de hoy, nativo, sin front component nuevo |
| 4 | Notificaciones de Chatwoot por miembro, opcionales | badge | bajo | es el «te enteras aunque no mires», que es lo que el badge resuelve |
| 5 | Campo `FILES` + reenvío a Chatwoot | adjuntos | medio | cierra la función; la UX es peor que un clip y hay que asumirlo |
| 6 | Nota de voz por `MediaRecorder` | adjuntos | bajo *si* 5 está | reutiliza la pata de servidor de 5 |
| 7 | Dos issues upstream: contenido en `serializeFileList`, `badge` en el manifiesto | los tres | bajo | los dos son pequeños y los dos están argumentados con código de ellos mismos |

Lo que **no** haría: forzar el WebSocket por cualquiera de sus tres puertas
(§1.7), long-poll en logic function (§1.5), `<form>` nativo (§2.6), renombrar el
ítem de navegación (§3.5). Los cuatro están descartados con archivo y línea para
que descartarlos no cueste otra vez.

Y una cosa que sí haría **en paralelo al punto 2**: cronometrar el tramo
webhook → espejo (§5). Es barato y es el número que decide si esta discusión
vuelve a abrirse.

---

## 5 · Protocolo de medición — los tres tramos de la latencia

Este protocolo existe porque la pregunta «¿cuánto ganaríamos con un WebSocket?»
**no se puede contestar con un cara a cara**. El experimento sería asimétrico:
medir el latido por agregados cuesta una tarde sobre código que ya existe; medir
el WebSocket exige **construirlo primero** —parchear el renderer o forkear
`twenty-front`, escribir el cliente de ActionCable, resolver el token por
agente—. Se pagaría el coste entero de la opción cara solo para averiguar si vale
la pena pagarlo.

Lo que sí se puede hacer es medir los tramos por separado. Ninguno exige el fork.

### Los tres tramos

```
   Chatwoot despacha el evento
        │
        ├── tramo 1 ──►  ActionCable  ──►  navegador
        │                                  (el techo del WebSocket)
        │
        └── tramo 2 ──►  WebhookJob → POST a Twenty → logic function
                         → escrituras del espejo
                              │
                              └── tramo 3 ──►  visible en pantalla
                                               (el intervalo del latido)
```

**WebSocket de punta a punta ≈ tramo 1. Nuestro método ≈ tramo 2 + tramo 3.**

### Cómo se mide cada uno

| Tramo | Instrumento | Nota |
|---|---|---|
| **1** · despacho → cable | script en el terminal contra el ActionCable de Chatwoot, suscrito a `RoomChannel` con `pubsub_token` + `user_id` + `account_id`; se manda un mensaje y se marca la llegada | Que se puede conectar desde fuera del navegador ya está probado: ADR-0001 hizo el handshake a mano con `Origin: null` y Chatwoot respondió **101** y mandó `welcome`. Desde el terminal el camino de red no es idéntico al del navegador, pero **acota la parte que varía**, que es la del servidor |
| **2** · despacho → espejo | `tests/contract/latencia-espejo.mjs`, que compara el `sentAt` del mensaje —hora de Chatwoot— con el `createdAt` de la fila —hora de escritura en Twenty— | **Medido el 2026-09-07: p50 335 ms, p90 585 ms, p99 596 ms** sobre 12 mensajes. Ver abajo qué decide ese número |
| **3** · espejo → pantalla | no se mide: **se elige**. Es el intervalo del latido | Con la medida §1.2 son ~1 s |

### Lo que salió, y lo que decide

**Medición del 2026-09-07, con el stack local y 17 mensajes espejados.**

| Tramo | Resultado |
|---|---|
| **1** · despacho → cable | no medido: el tramo 2 salió lo bastante bajo como para no hacer falta (ver abajo) |
| **2** · despacho → espejo | **p50 335 ms · p90 585 ms · p99 596 ms** |
| **3** · espejo → pantalla | **~1 s**, el latido, y es una decisión nuestra |

De punta a punta: **~1.3 s de mediana**, contra los ~5.3 s de antes.

**Qué decide.** El tramo 2 en 335 ms es **bajo**, así que estamos en el segundo
caso de la regla de abajo: sí hay una conversación de milisegundos que tener. Un
WebSocket contra Chatwoot llegaría en decenas de milisegundos, o sea que ganaría
~1.3 s sobre lo que hay ahora. Y **sigue costando lo que dice §1.7**: parche al
aislamiento del sandbox o fork, token de Chatwoot en el navegador, eventos de
toda la cuenta, y la partición de la verdad —porque con un tramo 2 de 335 ms el
socket sigue llegando **antes** que el espejo, solo que por menos—. La cifra no
lo habilita; lo que hace es dejar claro que la discusión es sobre ~1.3 s, no
sobre «no hay tiempo real».

**Un hallazgo lateral que vale más que la cifra.** El script separa los mensajes
que tardaron más de un minuto en aparecer, porque no son latencia: son webhooks
que no llegaron en vivo. Salieron **2 de 14**, el peor con 9.5 h de retraso —el
stack estaba parado—. Si ese número crece, el problema está en la entrega y no en
la velocidad, y ninguna optimización del tramo 3 lo arregla.

### Un bug que encontró la sonda, y que llevaba ahí desde F6

Al escribir la sonda «Y NO se mueve cuando el webhook no cambia nada» salió roja,
y la causa resultó ser real: **`mirror-conversation.ts` no seleccionaba
`chatwootConversationId` en la consulta del nodo existente**, pero `data` siempre
lo escribe. `onlyChanged` comparaba `2` contra `undefined`, concluía que había
cambiado, y **todo webhook de conversación acababa escribiendo**.

O sea que la función que existe para que un evento repetido no escriba, no lo
conseguía para las conversaciones. Es la misma familia que el
`assigneeWorkspaceMemberId` inventado que documenta la §5 del resumen: **genql no
avisa de un campo que falta en la selección, igual que no avisa de uno que no
existe.**

El arreglo es una línea. La sonda quedó verde después, y con ella la propiedad
sobre la que se apoya el latido entero.

### Qué decide cada número

**El tramo 2 no es contexto: es la decisión.**

- **Tramo 2 alto** (segundos). El WebSocket no va «N segundos más rápido»: va **N
  segundos por delante de la verdad**. Eso deja de ser una cifra de latencia y
  pasa a ser la partición de la verdad de §1.7, que ninguna medición resuelve. Y
  además dice dónde está el trabajo de verdad: en el tramo 2, no en el 3.
- **Tramo 2 bajo** (cientos de ms). Entonces sí hay una conversación de
  milisegundos que tener —y sigue costando lo que dice §1.7.

En los dos casos, lo que los números **pueden** decidir es si el poll alcanza. Lo
que **no** pueden es habilitar el WebSocket: lo que lo bloquea no son los
milisegundos.

### El orden

1. Implementar el eco optimista y el latido por agregados (§1.3 y §1.2). Días, no
   semanas, sobre código nuestro.
2. Medir el tramo 2 mientras tanto. Es un `updatedAt` contra una marca de tiempo.
3. Mirar el resultado **en uso**, con un agente trabajando. Si con eso no se nota
   el retardo, la comparación nunca hay que correrla.

Ese tercer punto es el mismo criterio con el que ADR-0001 dejó pendiente revisar
su decisión: «cuando haya agentes de soporte usándola de verdad». Antes de eso,
sería decidir sobre una suposición.

---

## 6 · Lo que hay que medir antes de dar algo de esto por bueno

Este documento es lectura de fuentes. Siguiendo el estándar de la §5 de
`resumen-f5-f11.md` —«nada se dio por bueno contra un `ok: true`»—, estas son las
comprobaciones que convierten cada propuesta en un hecho:

1. **Agregados**: pedir `maxUpdatedAt` y `sumUnreadCount` desde la bandeja y
   comprobar el tiempo de respuesta con la tabla del espejo poblada; después,
   ensuciar una conversación a mano y confirmar que el cursor se mueve **y** que
   con un cambio que no toca el espejo **no** se mueve. Las dos direcciones, no
   solo la primera.
2. **Eco optimista**: forzar un fallo de envío —token inválido— y confirmar que la
   burbuja optimista acaba marcada como no confirmada y no se queda mintiendo.
3. **Captura de medios**: leer el resultado de `mediaStartStream` en la bandeja
   real antes de escribir nada de la nota de voz. Si devuelve `NotSupportedError`,
   la medida B se cae entera.
4. **Campo `FILES`**: subir un fichero por el panel nativo y comprobar, desde la
   logic function, que la URL guardada se puede descargar **desde el servidor** y
   que sigue sirviendo pasado el plazo del token.
5. **Tablero**: hacer `apply` de un `DASHBOARD` con un `AGGREGATE_CHART` y
   confirmar que sale sin pasar por el editor. Y confirmarlo mirando la pantalla,
   no el verde del `apply` —el resumen ya documenta que `apply` puede salir en
   verde sin hacer nada.
6. **Notificaciones de Chatwoot**: cambiar las banderas de **un** miembro y
   verificar en la base de Chatwoot que cambiaron solo para él, igual que se hizo
   con la disponibilidad en F11.

---

## Dónde encaja esto

| Documento | Relación |
|---|---|
| `docs/resumen-f5-f11.md` | de aquí salen los tres huecos; §0 matiza dos de sus frases |
| `docs/adr/0001-…md` | §1.1 y §1.7 añaden un argumento nuevo a la decisión app vs. fork: el fork tampoco trae tiempo real hecho, y el iframe anidado tampoco es una salida |
| `docs/pendientes.md` | §3.5 señala que «destinatario de los avisos» es prerrequisito del badge personal, no un pendiente vecino |
