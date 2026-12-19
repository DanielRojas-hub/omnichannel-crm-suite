# Auditoría del módulo Chat — 2026-09-08

Tres preguntas, en este orden:

1. ¿Los procedimientos que se eligieron fueron los correctos, y siguen siéndolo?
2. ¿Qué tiene Chatwoot en *My Inbox* y en *Conversations* que aquí no está?
3. ¿La información está donde un agente la necesita?

## Cómo leer esto

**Esto es una lectura del código, no una ejecución.** No se levantó el stack, no
se llamó a la instancia viva, no se abrió la pantalla. Todo lo que se afirma
lleva `fichero:línea` y se puede comprobar sin arrancar nada. Lo que es
inferencia —una consecuencia razonada pero no medida— va marcado como
**(inferencia)**.

Es deliberado: [evaluacion-2026-09-08.md](evaluacion-2026-09-08.md) ya hizo la
pasada contra la instancia. Esta hace la otra mitad, que es la que encuentra
cosas distintas: controles que existen y no hacen nada no se ven en una sonda de
contrato, porque la sonda no mira la pantalla.

Leído: `apps/chat-app/src` entero, `ESQUEMA.md`, `ADR-0001`, `pendientes.md`,
`evaluacion-2026-09-08.md`, `design-backlog.md`, y del upstream de Chatwoot
v4.17.1 las rutas `dashboard/conversation`, `dashboard/inbox`, los locales `en`,
`app/models/webhook.rb`, `lib/webhooks/trigger.rb` y
`app/models/concerns/liquidable.rb`.

---

# Parte A · Depuración

## A1 · Un webhook perdido no se recupera nunca

Es el hallazgo grave, y no está en ninguna lista.

**Chatwoot no reintenta los webhooks de cuenta.**
`vendor/chatwoot/lib/webhooks/trigger.rb:29-38`: `execute` captura
`StandardError` y llama a `handle_failure`, que hace exactamente dos cosas —
`handle_error` (que solo actúa en webhooks de `agent_bot` y de `api_inbox`) y un
`Rails.logger.warn`. El único reintento que existe es para
`agent_bot_webhook` con estado 429 o 500 (`RETRYABLE_AGENT_BOT_STATUSES`). El
nuestro es `:account_webhook`. Y el timeout por defecto son **5 segundos**
(`webhook_timeout`).

**Y el espejo no tiene camino de reparación para conversaciones ni mensajes.**
`chat-reconcile` corre cada quince minutos y cubre cuatro cosas:
`reconcileInboxes`, `reconcileLabels`, `reconcileTeams` y `reconcileDelivery`
(`handlers/chatwoot/reconcile.ts:60,155,230,323`). Las tres primeras son
catálogos. La cuarta **solo actualiza filas que ya están en el espejo**: parte de
una consulta de `chatMessages` con `deliveryStatus IS NULL`
(`reconcile.ts:326-334`) y les pone el estado. Un mensaje que nunca llegó no está
en esa consulta, porque no está.

Las dos cosas juntas dicen esto: **si Twenty está caído, reiniciándose o tarda
más de cinco segundos, ese mensaje desaparece.** No se reintenta, no se
reconcilia, y no deja rastro en ningún sitio que alguien mire.

Y ya pasó. [evaluacion-2026-09-08 §1](evaluacion-2026-09-08.md) dice que *«el
worker estuvo diez horas caído sin que nadie se enterara»*. Diez horas de eventos
contra un destino que no respondía. El mismo documento nombra el patrón —«los
tres fallos más caros no daban error»— sin darse cuenta de que este es el cuarto,
y el único con pérdida de datos.

**Esto toca una decisión escrita.** `ESQUEMA §12` cierra el descarte del servicio
intermedio así: *«Si alguna vez hace falta algo que Twenty no puede hospedar —un
proceso de larga duración, o recibir webhooks mientras Twenty está caído— vuelve
a tener sentido; hoy no.»* La condición que ese párrafo puso como disparador
**ya se cumplió**, al menos una vez, durante diez horas. No significa que haya
que construir el bridge: significa que la decisión ya no se sostiene sobre «no ha
pasado», y hay que rehacerla sobre lo que sí se puede hacer sin él.

### Qué haría, por orden de coste

1. **Rellenar mensajes dentro del barrido que ya existe.** `reconcileDelivery` ya
   hace `GET /conversations/{displayId}/messages` por cada conversación con
   entregas pendientes (`reconcile.ts:375-381`), y esa llamada devuelve los
   últimos veinte mensajes **completos**. Comparar esa lista con el espejo y dar
   de alta lo que falte cuesta un bucle más sobre una respuesta que ya se pidió.
2. **Un barrido de conversaciones.** `GET /conversations?status=all` ordenado por
   última actividad, contrastado contra `chatConversations`. Da de alta las que
   no estén y arrastra sus mensajes por el camino de (1).
3. **El chivato de canales sin recibir** que
   [evaluacion §5](evaluacion-2026-09-08.md) ya recomienda. Con (1) y (2) deja de
   ser la única defensa y pasa a ser el aviso de que algo va mal.
4. Solo si (1) y (2) no bastan —por volumen o por ventana— vuelve a la mesa el
   receptor externo. Y entonces es una decisión con datos.

---

## A2 · Tres controles que están en pantalla y no hacen nada

### La pestaña «Mías» no filtra

`inbox.front-component.tsx:583` fija `myAgentName: null` en el objeto de
consulta. Y `chat-api.ts:98` solo añade el filtro `if (query.tab === 'mine' &&
query.myAgentName)`. Con `null`, la condición nunca entra y **«Mías» devuelve
exactamente lo mismo que «Todas»**.

No es un descuido cualquiera: es el filtro que un agente usa cien veces al día, y
es el que separa «mi trabajo» de «el trabajo del equipo».

El arreglo ya no necesita el nombre. La raíz 2 de
[evaluacion §3](evaluacion-2026-09-08.md) se cerró: existe
`chatConversation.assigneeMember`, una relación real. Filtrar por
`assigneeMemberId` es exacto donde comparar nombres era frágil (dos agentes que
se llaman igual, alguien que cambia de apellido). El id del miembro se puede
sacar del `userId` que da `useUserId()` del SDK, o —más directo— de una operación
que devuelva `context.workspaceMemberId`, que `prepare` ya recibe
(`handlers/chatwoot/operations.ts:44`).

### El filtro por etiqueta solo se puede quitar, nunca poner

`setLabel` se llama exactamente una vez en todo el fichero, con `null`, dentro
del `onClick` del propio chip que solo aparece cuando hay etiqueta
(`inbox.front-component.tsx:1440`). No hay ningún camino que la ponga: las
etiquetas de la fila se pintan como `Tag` sin `onClick`
(`ChatConversationList.tsx:181-184`), y el catálogo cargado solo se usa en el
panel de acciones para editar las de una conversación.

O sea que `LabelChip` es un componente que no se renderiza nunca, y la rama
`containsIlike` de `filterFor` (`chat-api.ts:102`) es inalcanzable desde la
interfaz. Esa rama es, literalmente, **el motivo documentado de usar GraphQL en
vez de REST** (`chat-api.ts:24-31`). La razón de una decisión de arquitectura
está sostenida por un camino que nadie puede recorrer.

Arreglo: un clic en el `Tag` de una fila fija el filtro. Una línea.

### El filtro por bandeja tampoco existe

`inboxName: null` en la misma línea de arriba (`:582`). El filtro está
implementado (`chat-api.ts:103`), el dato está en el espejo y se pinta en cada
fila. Falta el desplegable, y el catálogo de bandejas ya se reconcilia cada
quince minutos.

---

## A3 · `chatwoot-request` es código muerto que dice que no lo es

Su propia cabecera lo justifica así: *«Sigue existiendo porque el front component
de la bandeja todavía la llama, y romperlo hoy dejaría el chat sin usar mientras
F8 lo reescribe»* (`chatwoot-request.logic-function.ts:25-28`).

F8 ya lo reescribió. La bandeja llama a `/s/chat/<path>` por `callOperation`
(`chat-api.ts:395-408`). Una búsqueda de `chatwoot/request` en `src/`, `tests/`,
`docs/`, `infra/` y `scripts/` devuelve **una sola coincidencia: su propia
definición de ruta** (`:81`).

Es una segunda puerta autenticada a cinco operaciones de Chatwoot, viva porque un
comentario dejó de ser verdad y nadie volvió a leerlo. Borrarla —con su
constante en `universal-identifiers.ts`— es la limpieza más barata de la lista.

---

## A4 · Seis campos que se espejan y que el agente no ve

El patrón se repite lo bastante como para merecer nombre.

| Campo | Se escribe en | Se lee en la bandeja |
|---|---|---|
| `slaDueAt`, `slaState` | `chat-sla-sweep.logic-function.ts:89` | **no** |
| `aiSummary` | `chat-summarize-conversation.logic-function.ts:48` | **no** |
| `suggestedLabels` | `chat-suggest-labels.logic-function.ts:81` | **no** |
| `inReplyToId`, `contentAttributes`, `senderType` | `mirror-message.ts:120-142` | **no** — `fetchThread` ni los pide |
| `signedByMember` | `handlers/chatwoot/run-operation.ts:41` | **no** |

Un `grep` de `slaState\|slaDueAt\|aiSummary\|suggestedLabels` sobre `src/ui/` y
`src/front-components/` devuelve cero.

Dos de estos duelen especialmente:

**El SLA.** Es de las pocas cosas donde este producto le gana a Chatwoot CE —allí
el SLA es enterprise y aquí está construido (`handlers/chatwoot/sla.ts`). El
barrido genera avisos, pero la conversación que el agente tiene delante no dice
nada. Chatwoot lo pone en la cabecera del hilo y en la tarjeta de la lista
(`ConversationHeader.vue` → `SLACardLabel`, `ConversationCard.vue` →
`CardLabels #before`). Aquí está calculado y escondido.

**`signedByMember`.** Se inventó para que *«una degradación silenciosa no haga que
toda la autoría vuelva a ser de Twenty Chat sin que nadie se entere»*
(`run-operation.ts:37-39`). Viaja hasta el tipo `OperationResult`
(`chat-api.ts:391`) y ahí se acaba. La degradación sigue siendo silenciosa. Y no
es cosmética: `identity.ts:130` cae al token compartido de administrador, que es
el que ve **todas** las conversaciones de la cuenta.

**La regla que propondría escribir:** un campo del espejo se añade con el nombre
de la superficie que lo va a pintar, o no se añade.

---

## A5 · El hilo no se ancla abajo

`grep -rn "scrollTop\|scrollIntoView\|scrollHeight\|scrollTo" src/` → cero.

El `Scroller` es un `div` con `overflow-y: auto` y `ChatThread` pinta de más
viejo a más nuevo. Consecuencias:

- Al abrir una conversación se ve **el mensaje más antiguo de la ventana de 50**,
  no el último. El agente tiene que hacer scroll hasta abajo cada vez que cambia
  de conversación.
- Un mensaje entrante se añade fuera de la vista.
- «Cargar mensajes anteriores» está arriba: al pulsarlo se antepone contenido y
  el viewport salta.

**El arreglo no necesita el DOM,** que es lo que lo hace viable donde
`ref.focus()` lanza: `flex-direction: column-reverse` en el `Scroller` con el
array invertido ancla el scroll abajo por defecto **y** conserva la posición al
anteponer, todo en CSS — el único canal que `chat-styled.ts` demostró que cruza.
**(inferencia:** no se probó `column-reverse` dentro de este sandbox; lo que
sostiene la propuesta es que no usa ninguna API de DOM, no una medición.)

Es, con diferencia, el defecto que más se nota al usar la bandeja diez minutos.

---

## A6 · Un componente de 1660 líneas con 35 `useState`

`inbox.front-component.tsx` mezcla en un solo cuerpo: conciliación de ecos
optimistas, *holds*, el latido con su backoff, la paginación de dos listas, la
subida de ficheros, la llamada a la IA, y la maquetación de tres columnas.

Dos consecuencias distintas, y conviene no confundirlas:

**La legible es cierta.** Cinco responsabilidades en un fichero hacen que cada
cambio obligue a releer las otras cuatro. Los comentarios son excelentes —de los
mejores que he leído en un repo de este tamaño— y precisamente por eso el
fichero se sostiene; pero eso no es una arquitectura, es una compensación.

**La de rendimiento es una hipótesis, no un defecto.** No hay `React.memo` en
ningún sitio, y `draft` vive en `Inbox`, así que cada tecla del composer
re-renderiza las 30 filas de la lista y las 50 burbujas del hilo. Ahora bien: los
~4.5 ms por nodo de ADR-0001 son el coste de **crear** nodos que cruzan el
puente, no el de un re-render que no produce mutaciones. Así que esto **hay que
medirlo antes de tratarlo como problema** —y cerrar la duda es barato: `memo` en
`ChatConversationList` y `ChatThread`, o bajar `draft` al propio composer.

---

## A7 · La red de seguridad no cubre lo más delicado

CI corre dos cosas: `typecheck`, y las sondas de contrato contra un stack Docker
completo (`.github/workflows/ci.yml`).

**No hay tests unitarios ni runner que los corra.** Y lo que está sin cubrir es
justo lo más sutil del repo, que además es puro y no necesita red:

- `echoOf`, `unechoed`, `mergeMessages`, `applyHolds`, `anchorSelected`
  (`inbox.front-component.tsx:305-450`)
- `onlyChanged` (`handlers/chatwoot-webhook/diff.ts`)
- `matchAgentToWorkspaceMember` (`handlers/chatwoot/assignee.ts:52`), que está
  exportada **con un comentario que dice que es así para poder probarla sin red**
  — y no tiene ni una prueba

Son las funciones cuyos fallos producen burbujas duplicadas, burbujas que
desaparecen, o cambios optimistas que se revierten solos. Exactamente la familia
de bugs más cara de diagnosticar a mano.

`node --test` viene con el Node 24 que ya se usa. Una tarde.

**Y el linter es decorativo.** `.oxlintrc.json` existe con reglas útiles —incluida
una que prohíbe importar `twenty-shared` desde las logic functions—, pero
`oxlint` no está en `devDependencies`, no hay script `lint` en `package.json`, y
CI no lo llama. La regla que protege el tamaño del bundle no la está aplicando
nadie.

---

## A8 · Documentación que ya no describe el código

| Dónde | Qué dice | Qué pasa |
|---|---|---|
| `README.md` | «Estado: planificación. Este repositorio contiene por ahora la documentación de arquitectura. El código llega con la fase F0» | F0–F11 están construidas |
| `README.md` | El diagrama y la estructura muestran `services/bridge/` | Se eliminó en F1 (`ESQUEMA §12`) |
| `docs/design-backlog.md` | «El estado actual funciona pero no usa el sistema de diseño de Twenty» | Cierto solo para `settings.front-component.tsx:79-86`. La bandeja migró en `503eedb` — **el mismo commit que escribió el backlog** |
| `chatwoot-request.logic-function.ts:25` | «la bandeja todavía la llama» | No la llama (A3) |
| `chatwoot-webhook.logic-function.ts:33` / `provision-workspace.logic-function.ts:29` | Dos literales independientes con la misma lista de eventos | Tienen que coincidir y nada lo comprueba |

Lo del `README` importa más de lo que parece: es lo primero que lee alguien que
llega al repo, y hoy le dice que no hay código.

---

## A9 · Decisiones: cuáles revisaría y cuáles no

**Revisaría:**

- **Sin servicio intermedio** — no por la decisión, sino porque su condición de
  revisión se cumplió (A1). El resultado puede perfectamente ser «seguimos sin
  él, con backfill».
- **La disponibilidad se declara, no se lee.** El motivo escrito es ahorrar una
  petición por carga (`inbox.front-component.tsx:500-510`). Pero al montar ya se
  hacen **cinco** peticiones en paralelo (`:979-985`): agentes, equipos,
  etiquetas, respuestas rápidas y macros. La sexta no cambia nada, y lo que se
  compra es que el selector deje de mentir.
- **La caída al token compartido** (`identity.ts:130`). Está bien razonada —dejar
  al agente sin poder responder es peor—, pero la señal que la hace visible
  existe y no se pinta (A4). Con `signedByMember` en la interfaz, la decisión es
  correcta; sin él, es una escalada de privilegios silenciosa.

**No tocaría** —y conviene decirlo, porque son las que sostienen todo lo demás:

- Submódulos pineados a tag en vez de fork. La aritmética del rebase semanal es
  correcta y sigue siéndolo.
- El latido por agregados. Es la mejor idea del repo: separa «¿cambió algo?» de
  «tráemelo», y por eso un poll puede ir a un segundo.
- El conjunto cerrado de operaciones en vez de una lista blanca de rutas.
- Un token de Chatwoot por miembro.
- Los tokens del tema como variables CSS en vez de `useTheme()`. Ese hallazgo
  —valores vacíos con la forma correcta— vale por sí solo lo que costó
  encontrarlo.
- Delegar la ficha del contacto al panel nativo de Twenty en vez de redibujar los
  acordeones de Chatwoot. Es la decisión que justifica el producto entero.

---

# Parte B · Lo que Chatwoot tiene y aquí no

Medido contra Chatwoot v4.17.1 CE. Se excluye a propósito todo lo enterprise
(Captain, Voice, SLA nativo, custom roles) y todo lo descartado por producto.

## B1 · My Inbox

En Chatwoot, *My Inbox* (`routes/dashboard/inbox/`) es un centro de
notificaciones con lista a la izquierda y **la conversación abierta al lado**
(`InboxView.vue`). Aquí es una vista de tabla sobre `chatNotification`.

| Chatwoot | Aquí | Veredicto |
|---|---|---|
| 8 tipos de aviso (mención, asignación, creación, mensaje nuevo en asignada, mensaje nuevo en participada, 3 de SLA) | 4 (`ASSIGNED`, `SLA_DUE_SOON`, `SLA_BREACHED`, `UNATTENDED`) | documentado y honesto: los que faltan solo viajan por ActionCable |
| Leer / no leer | campo booleano editable en la vista | equivalente |
| Marcar todo leído, borrar todo, borrar leídos | selección múltiple de la vista | equivalente |
| **Posponer un aviso** | — | **falta** |
| Orden: nuevo, viejo, **prioridad** | cualquier campo | falta el campo de prioridad en `chatNotification` |
| Mostrar/ocultar pospuestos, leídos, etiquetas, id de conversación | columnas de la vista | equivalente |
| **Anterior / siguiente entre avisos sin volver a la lista** (`PaginationButton.vue`) | — | **falta** |
| Contador de no leídos en la navegación | — | hueco conocido, issue redactado |
| **Abrir un aviso abre la conversación al lado** | abre la ficha del registro | **falta, y es el que más pesa** |

El último es el que convierte al módulo en un callejón. Un aviso dice «te
asignaron la conversación de Fulano»; al abrirlo aparece una ficha de
`chatConversation`, no la bandeja con ese hilo delante y el composer listo. Y no
hay forma de construirlo hoy con lo que hay: la bandeja **no acepta ninguna
conversación de entrada** — no lee `useRecordId`, ni parámetros de URL, ni nada
(`grep navigate\|searchParams\|useRecordId` sobre el fichero → una coincidencia,
y es un comentario).

Eso es también un pendiente pequeño con efecto grande: **la bandeja no recuerda
nada entre montajes**. Pestaña, estado, orden y conversación abierta vuelven al
valor por defecto cada vez que se entra. `localStorage` sí funciona dentro del
sandbox —lo midió ADR-0001— y no se usa.

## B2 · Conversations

### La lista

| Chatwoot | Aquí |
|---|---|
| Vista previa del último mensaje en cada fila | **rota** (A2) |
| Prefijo del remitente en la vista previa e iconos por tipo de adjunto | — |
| Agente asignado en la tarjeta | — |
| Chip de SLA en la tarjeta | — (el dato existe) |
| Estado de disponibilidad del contacto en el avatar | — |
| **Menú contextual (clic derecho)**: leído/no leído, posponer ×3, asignar agente / etiqueta / equipo, borrar, abrir en pestaña nueva, copiar enlace | — |
| Selección múltiple con casilla + acciones en bloque **dentro de la bandeja** | solo por ⌘K sobre vistas de tabla |
| 9 ordenaciones, incluida prioridad y «prioridad + creación» | 6, sin prioridad |
| Filtro por bandeja | construido, inalcanzable (A2) |
| Filtro por etiqueta | construido, inalcanzable (A2) |
| Filtros avanzados con AND/OR sobre 15 atributos, y guardarlos como *Folders* | las vistas de Twenty, fuera de la bandeja |
| Pestañas **Menciones** y **Sin atender** | — (`firstReplyAt IS NULL` ya está en el espejo) |
| Buscar dentro del **contenido de los mensajes** | solo nombre, asunto y número |
| «9+» en el contador de no leídos | número crudo |

### El hilo

| Chatwoot | Aquí |
|---|---|
| Anclado abajo al abrir | **no** (A5) |
| Separador «Mensajes sin leer» | — (`agentLastSeenAt` ya está en el espejo) |
| Responder a un mensaje concreto, con la cita | dato espejado (`inReplyToId`), no se pide ni se pinta |
| Menú contextual del mensaje: copiar, responder, **borrar**, guardar como respuesta rápida, traducir, copiar enlace | — |
| Marcar como leído al abrir (`update_last_seen`) | — → `unreadCount` no baja nunca desde Twenty |
| Galería/lightbox de adjuntos y descarga | imagen suelta, audio, vídeo, enlace |
| Cabecera de email: de/para/cc/asunto, plegar hilo citado | — |
| Etiqueta «Bot» en mensajes de agente-bot | `senderType` espejado, no pintado |
| Puntuación CSAT en el hilo | — |
| Avisos de mensaje no soportado por canal | — |
| Contexto de anuncio/publicación de Meta, respuestas a historias, ubicación, contacto compartido | — |
| **Indicador de «está escribiendo»** | — |

Lo de escribiendo merece una nota: `conversation_typing_on` y
`conversation_typing_off` **sí son eventos de webhook**
(`vendor/chatwoot/app/models/webhook.rb:34`), no solo de ActionCable. O sea que
es lo único de tiempo real que *podría* cruzar el puente sin WebSocket. El precio
es escribir estado efímero en la base en cada tecleo del cliente, que es caro
para lo que aporta. Lo dejo apuntado como opción medida, no como propuesta.

### El composer

| Chatwoot | Aquí |
|---|---|
| `/` respuestas rápidas | ✅ |
| `#` macros | ✅ (y con aviso de que una macro **actúa**, que Chatwoot no da) |
| Grabar audio | ✅ |
| ⌘/Ctrl+Enter enviar | implementado; el sandbox no entrega la combinación |
| Nota interna vs respuesta | ✅ |
| Aviso de ventana de canal cerrada | ✅ y mejor: aquí se explica por qué |
| Límite de caracteres por canal | ✅ |
| **Menciones `@` de agentes y equipos en notas internas** (y el aviso que generan) | — |
| **Vista previa de variables y aviso de variables sin valor** | — ¹ |
| Selector de emoji | — |
| Adjuntar fichero desde el composer / arrastrar y soltar | rodeo por el campo FILES; límite del sandbox, documentado |
| **Selector de plantillas de WhatsApp cuando la ventana está cerrada** | ✅ desde el 2026-09-11: el `/` del composer ofrece las plantillas de la bandeja, y con la ventana cerrada el texto libre no sale |
| CC / BCC / asunto en email | — |
| Firma del agente | — |
| Insertar «leer más» | — |

¹ **Ojo con esto, porque es fácil equivocarse en la dirección contraria.** Las
variables `{{contact.name}}` de una respuesta rápida **sí se resuelven**: Chatwoot
las procesa con Liquid en el servidor al crear el mensaje
(`app/models/concerns/liquidable.rb:5-7,26-41`), así que insertarlas en crudo
—que es lo que hace `ChatComposer.tsx:474-483`— funciona. Lo que falta es lo
otro: el agente no ve el valor resuelto antes de enviar, y no hay aviso de
variable sin valor (`getUndefinedVariablesInMessage` en Chatwoot). Con Liquid,
una variable vacía se renderiza como cadena vacía, así que el cliente recibe
«Hola , …» y el agente se entera después.

### El panel de la conversación

| Chatwoot | Aquí |
|---|---|
| Ficha del contacto, notas, atributos, conversaciones anteriores | **delegado al panel nativo de Twenty** — decisión correcta |
| Estado, prioridad, asignación, equipo, etiquetas | ✅ |
| **Atributos personalizados de la conversación** (crear y editar) | espejados como RAW_JSON, sin edición |
| **Participantes / observadores de la conversación** | — |
| **Adjuntos de la conversación, con «ir al mensaje»** | — |
| Lista de macros en el panel | `#` en el composer, discutiblemente mejor |
| **Silenciar la conversación** | — |
| **Enviar la transcripción por email** | — |
| **Posponer con fecha** (mañana / semana que viene / próxima respuesta / a medida) | la operación acepta `snoozedUntil` (`operations.ts:176-200`), la interfaz nunca lo manda → posponer siempre significa «hasta la próxima respuesta» |
| Copiar el id / el enlace de la conversación | — (`copyToClipboard` está en el SDK y no se usa) |
| Información de la conversación: navegador, sistema, IP, referente, campaña | `additionalAttributes` espejado, no pintado |

## B3 · Y lo que hay aquí y en Chatwoot no

Por justicia, y porque es lo que decide si el producto tiene sentido:

- La conversación enlazada a Person, Company y Opportunity, con la ficha real al
  lado y no un acordeón de segunda.
- Crear una oportunidad desde la conversación.
- El asistente de IA **del CRM**, con el mismo historial que fuera del chat.
- SLA en la edición comunitaria, que en Chatwoot es de pago.
- Artículos de conocimiento y generación de FAQ desde conversaciones resueltas.
- Workflows del workspace disparados por eventos de chat.
- Autoría real por agente en Chatwoot **sin darle a nadie el panel de Chatwoot**.
- Vistas, filtros, kanban y permisos de Twenty sobre las conversaciones.

---

# Parte C · Distribución de la información

Aquí no hay `fichero:línea` que valga: es criterio. Pero el criterio se apoya en
lo que se leyó de las dos interfaces.

## C1 · La fila de la lista responde la pregunta equivocada

Una fila de bandeja existe para contestar **«¿cuál abro ahora?»**, no «¿qué es
esto?». Hoy la fila da: nombre, hora, vista previa (vacía, A2), `#id · canal ·
bandeja`, prioridad, hasta dos etiquetas, «esperando hace N», y a veces «fuera
del filtro» — todo en una `MetaLine` que envuelve.

Está invertido. **El elemento de más señal es la vista previa, y es el único que
está en blanco.** El de menos señal es `#id · canal · bandeja`, y es el único que
sale siempre.

Y hay una regla de Chatwoot que vale la pena copiar tal cual: **no gastar una
línea en una dimensión que solo tiene un valor.** La tarjeta de Chatwoot esconde
el nombre de la bandeja salvo que haya más de una (`showInboxName`), y la
cabecera hace lo mismo (`hasMultipleInboxes`). Con una sola bandeja de Telegram,
poner «Telegram» en las 30 filas es tinta que no decide nada.

**Propuesta, tres líneas:**

```
[avatar]  Nombre (negrita si no leído)                      14:32
          Tú: perfecto, lo reviso y te digo                    (3)
          🔴 Urgente · SLA 12 min · esperando 2 h · #soporte
```

- Línea 2: la vista previa, con prefijo `Tú:` cuando el último es saliente
  (Chatwoot lo hace en `MessagePreview`), y el contador de no leídos al final.
- Línea 3: **solo lo excepcional**. Prioridad si la hay, SLA si está en riesgo,
  espera si es larga, asignado **solo en «Todas» y «Sin asignar»** (en «Mías»
  siempre soy yo), etiquetas máximo dos. El canal como icono, no como palabra. La
  bandeja solo si hay más de una.
- `#id` se va a la cabecera del hilo, que es donde alguien lo copia.

## C2 · La cabecera del hilo lleva instrumentación en vez de producto

Hoy: `nombre · #id · canal · Estado`, después `⌘/`, un `IconRefresh` y
`14:32:05 · 1s · 210ms`.

Ese sello es la sonda de ADR-0001 que se quedó puesta. Dice tres cosas útiles
para quien depura el latido y ninguna para quien atiende. Debajo de un umbral
—«sincronizado hace X»— no aporta; por encima, lo que hace falta no es un número,
es la franja roja que ya existe.

Lo que sí debería estar en la cabecera, porque es donde el ojo del agente vive:

- **Quién**, con acceso a la ficha del CRM ahí mismo, no en la tercera columna.
- **Desde cuándo espera** y **SLA**, que es lo que decide el orden de la
  respuesta.
- **Pospuesta hasta**, cuando lo esté.
- **El botón de resolver.**

Ese último es el problema de fondo: **la acción más repetida del día está a dos
columnas de distancia**, dentro de un `<select>` del panel derecho. En Chatwoot
es el botón primario de la cabecera, con su desplegable de posponer al lado. Aquí
resolver cuesta cruzar la pantalla, abrir un desplegable y elegir una opción de
cuatro.

## C3 · La tercera columna es un formulario, no un panel

> **Estado (2026-09-11):** la tercera columna ya no existe. A la derecha de la
> bandeja va la ficha nativa de la conversación: prioridad, agente, equipo y
> etiquetas se editan en sus propios campos y se llevan a Chatwoot; el estado y
> el asistente son comandos ⌘K (ADR-0001, quinta corrección). Los tres puntos
> quedan superados; el estado editable en la ficha espera a #72.

Cinco bloques apilados, cuatro de ellos `<select>`: Estado, Prioridad, Asignada
a, Equipo, Etiquetas; luego Adjuntar, Asistente y Ficha del CRM.

Tres problemas concretos:

**1 · Dos controles no pueden mostrar su propio valor.** «Asignada a» usa
`value=""` y mete el asignado actual dentro del texto de la opción vacía:
`{assigneeName ?? 'Sin asignar'} — cambiar…` (`ChatActions.tsx:233-244`). Lo
mismo en «Equipo», que además siempre dice «Elegir equipo…». Un desplegable que
no refleja su estado se lee como vacío, y el agente no sabe si la conversación
está asignada mirándolo: tiene que leer la opción cerrada.

**2 · El orden es el de implementación, no el de frecuencia.** «Adjuntar» —que es
un rodeo documentado, no una función— ocupa un bloque entero por encima de la
ficha del CRM. Y la ficha del CRM es **la razón de existir del producto**: a 260
píxeles de ancho y con tres bloques y dos separadores encima, queda por debajo
del pliegue.

**3 · El bloque de IA compite con el panel de IA.** Tres enlaces que abren el
asistente nativo con la pregunta escrita. La decisión es buena (F10); el sitio
es discutible, porque son acciones puntuales ocupando espacio permanente.

**Propuesta de reparto:**

| Dónde | Qué |
|---|---|
| Cabecera del hilo | contacto + enlace al CRM, espera, SLA, pospuesta hasta, **estado y prioridad como chips segmentados**, botón Resolver |
| Panel, arriba del todo | **la ficha del CRM**: persona, empresa, oportunidad abierta, última actividad comercial. Es lo que Twenty añade sobre Chatwoot y hoy está enterrado |
| Panel, después | asignación (mostrando el valor actual), equipo, etiquetas |
| Panel, al final | asistente, y adjuntar como icono en el composer |

## C4 · Lo que ya está bien y no tocaría

- **La nota interna en ámbar con borde punteado y etiqueta.** El razonamiento
  escrito —«si se confunden, alguien escribe para el equipo creyendo que es
  interno y lo lee el cliente»— es exactamente el criterio correcto, y la
  ejecución lo respeta hasta en la burbuja optimista.
- **Las tres marcas de entrega, y que `SENT` no lleve tic.** Es más honesto que
  Chatwoot.
- **El aviso de ventana cerrada explicando qué hacer**, en vez del texto seco de
  Chatwoot.
- **Agrupar por remitente y los separadores de día.**
- **Que las macros avisen de que actúan** antes de ejecutarlas.
- **El modal de atajos que lista los que no funcionan y por qué.** Es la decisión
  de producto más madura del repo: prefiere decir la verdad a fingir que no
  existen.

---

# Parte D · Orden de trabajo

Ordenado por «cuánto arregla ÷ cuánto cuesta», no por importancia abstracta.

| # | Qué | Por qué ahí |
|---|---|---|
| 1 | **A2 + A3**: los tres controles muertos y la función muerta | Medio día. Hoy la bandeja *parece rota* en lo primero que toca un agente |
| 2 | **A5**: anclar el hilo abajo | Medio día. Es el defecto que más se nota en diez minutos de uso |
| 3 | **A1 fase 1**: relleno de mensajes y conversaciones dentro del cron que ya corre | Un día. Es el único hallazgo con pérdida de datos |
| 4 | **C1 + C2**: la fila y la cabecera | Un día. Aquí es donde se paga el «diseño pensado en la UX del agente» |
| 5 | **A4**: pintar SLA, resumen y `signedByMember` | Medio día. Trabajo ya hecho que nadie ve |
| 6 | **A7**: `node --test` sobre las funciones puras + `oxlint` en CI | Una tarde. Cubre la familia de bugs más cara |
| 7 | **A8**: la documentación que miente | Una hora, y el `README` es la primera impresión |
| 8 | **B**: el backlog de funciones | En este orden: posponer con fecha, marcar leído/no leído, menú contextual en la fila, separador de no leídos, responder a un mensaje |

Lo que **no** metería todavía: menciones `@`, participantes, indicador de
escribiendo, transcripción por email. Son buenas y ninguna cambia el día de un
agente tanto como los siete primeros puntos de arriba.
