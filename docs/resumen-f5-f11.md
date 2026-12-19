# Resumen — paridad de agente entre Chatwoot y Twenty (F5 → F11)

> Qué se pudo hacer, qué no, y qué queda pendiente.
> Cierre del plan el 2026-09-07. 13 commits, de `28b84d6` a `562da97`.

## El punto de partida y el objetivo

El repo ya tenía la tubería funcionando de punta a punta: canal real → webhook
firmado → espejo en Twenty → respuesta desde la bandeja → Chatwoot → canal. Lo
que **no** tenía era la superficie que hace de Chatwoot una herramienta de
soporte usable. Medido contra el código, no contra el recuerdo:

| Capa | Antes | Ahora |
|---|---|---|
| Objetos espejo | 2 (`chatConversation`, `chatMessage`) | **9** |
| Campos de la conversación | 9 | **32** |
| Operaciones contra Chatwoot | 5, dos de ellas sin un solo llamante | **21 logic functions `chat-*`**, cada una con su nombre y su esquema |
| Eventos de webhook tratados | 2 formas, el resto descartado | `switch` explícito por evento |
| Vistas · navegación · comandos ⌘K | 2 · 1 · 1 | **3 · 2 · 4** |
| IA | ninguna | 2 skills, 4 agentes, 13 herramientas |

El objetivo era cerrar el riesgo de «las dos puertas»: si el agente tiene que
abrir Chatwoot para trabajar, el CRM deja de ver las conversaciones. **El setup
de canales se queda en Chatwoot** por decisión explícita; lo que se trajo es lo
que un agente usa.

---

## 1 · Lo que se pudo hacer

### F5 — El espejo completo

Siete objetos nuevos: `chatInbox`, `chatLabel`, `chatTeam`, `chatContact`,
`chatAttachment`, y más tarde `chatKnowledgeArticle` y `chatNotification`. La
conversación pasó de 9 a 32 campos: `displayId`, prioridad, etiquetas, snooze, no
leídos, primera respuesta, ventana de respuesta, atributos personalizados, SLA, y
relaciones a bandeja, equipo, contacto, empresa y oportunidad.

El detalle que más rendimiento dio fue de una línea: **`isSearchable: true`**.
Mete los objetos en la búsqueda global de Twenty —que es el sustituto del
`advanced_search` premium de Chatwoot— y, sobre todo, los hace alcanzables por
las herramientas de base de datos que el asistente de Twenty ya tiene. Sin
escribir una sola herramienta, la IA sabe leer conversaciones.

### F6 — Receptor de webhooks por evento

El receptor pasó de distinguir dos formas a un `switch` explícito. El hallazgo
que lo hizo barato: **el webhook ya traía casi todo lo que faltaba y el receptor
lo tiraba**. Etiquetas, prioridad, snooze, no leídos, equipo y tiempo de primera
respuesta no eran integraciones nuevas — eran mapeo de campos sobre un payload
que ya estaba llegando.

Aquí apareció un problema que no estaba en el plan: **Twenty apunta en el
timeline cada campo presente en un `update`, haya cambiado o no.** Medidas 11
entradas espurias en 20 minutos. Se resolvió con `onlyChanged`, que compara antes
de escribir. Esa función acabó siendo la base del control de repetición de los
avisos en F11.

### F7 — Una función por operación, y un token por miembro

El proxy era un `switch` sobre un campo `operation` dentro de una sola función.
Eso sirve para el navegador y **no sirve para nada más**: una función opaca no se
le puede ofrecer ni a la IA ni a los workflows. Se partió en una logic function
por operación, cada una con nombre, descripción y esquema de entrada.

Y el cambio de fondo: **un token de Chatwoot por `WorkspaceMember`**. Antes todo
salía firmado por un único administrador, así que la autoría era falsa y
cualquier miembro veía y escribía en todo. Ahora cada miembro tiene su usuario en
Chatwoot, creado al primer uso. Verificado con mensajes reales: los mensajes 26–28
aparecen firmados «Agente Demo» y los 29–30 «Daniel Rojas».

### F8 — La bandeja

Lista con buscador, filtros, pestañas y paginación; hilo con adjuntos,
agrupación, mensajes de actividad y borrados; composer con nota privada, `/` para
respuestas rápidas y `#` para macros; panel de acciones con estado, prioridad,
etiquetas, asignado y equipo.

El panel derecho es **híbrido** por decisión: las acciones de la conversación las
dibujamos nosotros porque son escrituras contra Chatwoot y el agente las usa cada
minuto; el contexto de CRM —ficha, notas, empresa, oportunidades— abre el panel
nativo de Twenty. En Chatwoot esos acordeones existen porque Chatwoot no tiene un
CRM detrás y tuvo que inventarse uno pequeño. Aquí redibujar una versión peor de
la ficha de `Person` habría sido trabajo para empeorar el resultado.

### F9 — Lo premium de Chatwoot, calculado aquí

**SLA propio**: `slaDueAt` y `slaState` con semáforo a tiempo / por vencer /
vencido, calculados con los datos que el webhook ya manda. En Chatwoot esto es de
pago.

**Reconciliación**: las bandejas no se pueden espejar por webhook —su evento
produce diecisiete claves de configuración y **ni `id` ni `name`**—, así que se
leen por REST cada quince minutos. De paso se usa el campo `medium`, que es lo
único que distingue un `Channel::TwilioSms` de SMS de uno de WhatsApp — en la
bandeja; la conversación lee el canal de su bandeja por relación (#31).

**Reportes híbridos**: la API de Chatwoot para lo operativo, dashboards de Twenty
para lo que cruza con el CRM. Un detalle de producto a favor: en Chatwoot un
agente normal **ni siquiera ve los reportes** —exigen `administrator` o un rol
personalizado, que es premium—. En Twenty los ve cualquiera con permiso de
lectura.

### F10 — Captain disuelto dentro de la IA de Twenty

La regla fue **no instalar una segunda IA**. Nada de copiloto propio ni modelo
aparte: lo que Captain hace se traduce a herramientas, skills y agentes de fondo
del asistente que Twenty ya trae, con su historial y sus permisos.

- 13 herramientas `chat-*` en el catálogo del asistente
- 2 skills que le enseñan este trabajo concreto
- 4 agentes de fondo: resumen al resolver, sugerencia de etiquetas, generación de
  FAQ y enriquecimiento del contacto
- Objeto `chatKnowledgeArticle` como base de conocimiento
- Un bloque en la bandeja que abre el asistente del CRM con el hilo ya escrito

Tres decisiones que no son adorno:

**El asistente no envía mensajes al cliente.** `chat-send-message` es la única
operación sin `toolTriggerSettings`, y la regla está además escrita en la skill.
Chatwoot llegó a lo mismo por el camino largo: tuvo que añadir un
`assistant_false_promise_service` para atajar las promesas que su bot hacía.

**Las etiquetas se proponen, no se aplican.** Van a `suggestedLabels` y no a
`labels`, porque ese campo lo sobrescribe el webhook en cada evento: una
sugerencia escrita ahí la borraría el siguiente mensaje sin dejar rastro.

**El contacto se enriquece con una nota, no rellenando campos.** Cuando el modelo
se equivoque, una nota no pisa un dato bueno metido a mano.

### F11 — El entorno del agente

Centro de avisos (`chatNotification` + vista + navegación), tres comandos de ⌘K,
disponibilidad online/ocupado/ausente, y la pestaña «Conversaciones» también en
`Company` y `Opportunity`.

Lo delicado fue **no repetir los avisos**: el barrido de SLA corre cada cinco
minutos sobre todo lo abierto, así que una conversación vencida el lunes
generaría 288 avisos al día y el módulo se convertiría en lo primero que la gente
aprende a ignorar. Dos barreras, las dos probadas contra datos ensuciados a mano.

---

## 2 · Lo que no se pudo hacer

Todo esto está **medido**, no supuesto. Las tres primeras se comprobaron con un
iframe idéntico creado a mano, para separar el límite de la plataforma de un
fallo nuestro.

| Qué | Por qué |
|---|---|
| **Tiempo real** (ActionCable, SSE) | El sandbox corre en un iframe `sandbox="allow-scripts"` **sin** `allow-same-origin`: origen opaco y sin salida de red directa. WebSocket cierra con 1006 contra cualquier host, EventSource falla, un fetch cruzado no sale. Chatwoot no es el problema: acepta `Origin: null` y devuelve 101. **El polling es el único mecanismo disponible**, y los ~5 s son el suelo, no un punto de partida |
| **Adjuntar un fichero desde el composer** | El puente entrega solo los metadatos del fichero (`name, size, type, lastModified`), nunca el contenido. `uploadFile` del SDK pide un `Blob` que el componente no puede obtener |
| **Atajos con modificador** | `Escape` y las teclas sueltas llegan al `onKeyDown` de un elemento; `⌘Enter`, `Alt+J`, `Alt+P` no llegan ni como acción ni como carácter. Un listener sobre `document` tampoco vale: ese `document` es virtual |
| **Badge de no leídos en la navegación** | Twenty no cuenta registros en un ítem de menú y no hay API para pedírselo. Es lo único del módulo *Inbox* de Chatwoot sin equivalente |
| **Base de conocimiento por similitud semántica** | Twenty **no tiene almacén vectorial**: `TS_VECTOR` es búsqueda de texto completo de Postgres, no embeddings, y no hay pgvector ni servicio de embedding en el servidor. Captain sí (`vector(1536)` + ivfflat). Consecuencia concreta: si el cliente dice «no me llega la factura» y el artículo dice «recepción de comprobantes», Captain lo encuentra y esto no |
| **Acotar la IA por filas** | `row-level-permission-predicate` lleva cabecera `@license Enterprise`. «Que la IA solo vea las conversaciones de quien pregunta» no se puede imponer en la edición comunitaria; se acota por objeto |
| **Hook post-instalación** | Una app registrada como `LOCAL` —que es como la sincroniza `yarn twenty apply`— nunca pasa por la ruta de instalación. El aprovisionamiento se hace perezoso, al primer uso |
| **Abrir el panel de IA desde la bandeja** | El botón escribe la pregunta pero no abre el panel: el hook de Twenty solo mueve estado, y la rama de `AskAI` del puente sale antes de llamar a `navigateSidePanel`. Se palía con un aviso |

Lo que compensa parte del hueco de la base de conocimiento es que el asistente
puede reformular y reintentar, cosa que una búsqueda vectorial de una pasada no
hace — y por eso la skill correspondiente insiste tanto en ese punto.

### Fuera de alcance por decisión, no por límite

El setup de canales, dar de alta agentes, crear equipos y bandejas, escribir
macros, Help Center y campañas: todo eso se queda en Chatwoot. Twenty
**consume** esos catálogos porque el agente los usa, pero no los administra.

> **Corregido el 2026-09-10.** Dos de los que estaban en esta lista salieron de
> ella con la app Subscriptions: las **respuestas rápidas** se crean y editan
> desde Twenty (`chatCannedResponse`) y viajan a Chatwoot, y las **plantillas de
> WhatsApp** se espejan en el CRM (`chatWhatsappTemplate`) para que un workflow
> pueda elegirlas. Aprobarlas sigue siendo cosa de Meta o Twilio; Twenty solo
> las sincroniza con un botón.

También fuera: el canal de voz, X/Twitter, el editor con formato enriquecido por
canal, el bot que contesta directamente al cliente, y la ingesta de documentos de
Captain por rastreo web y PDF.

---

## 3 · Cuatro cosas que dimos por ciertas y eran falsas

Esta sección es la más útil del resumen. Cada una costó tiempo y cada una estuvo
escrita como verdad en la documentación antes de comprobarse.

### «El cron de una logic function no ejecuta»

**Falso, y era nuestro.** El síntoma engañaba: los trabajos se encolaban, se
marcaban completados, no escribían nada y no dejaban un `console.log`. El mismo
handler por ruta HTTP funcionaba.

La causa: los disparadores de cron ejecutan en el **worker** y las rutas HTTP en
el **servidor**. Twenty le pasa `SERVER_URL` a cada función como `TWENTY_API_URL`,
y en local valía `http://localhost:3000`, que dentro del contenedor del worker no
es nadie. El cuerpo **sí corría** y moría en el primer `fetch`. Moría callado
porque `LogicFunctionTriggerJob` se traga los errores no reintentables sin
registrarlos.

Arreglado en `docker-compose.yml`: el worker comparte el namespace de red del
servidor. En un despliegue con dominio público esto sobra.

### «Un workflow hay que rehacerlo a mano en cada instalación»

**Verdad a medias, y la mitad falsa importa.** No hay vía declarativa: el
manifiesto no tiene clave `workflows`, el SDK no exporta `defineWorkflow`, y
`workflow` no está entre los 32 tipos de entidad de metadatos. Los workflows
«Quick Lead» y «Create company» del demo no vienen de ninguna app: los siembra el
servidor al activar el workspace.

Pero **sí se pueden montar desde la app, por código**, y el workflow resultante
corre solo. Comprobado de punta a punta. Dos condiciones: el rol necesita la flag
`WORKFLOWS`, y la tiene que disparar una persona —los resolvers están tras
`UserAuthGuard`, y el token de la app solo lleva identidad de usuario cuando hay
alguien detrás de la ejecución.

### «Hay tiempo real, a un WebSocket de distancia»

**Falso, y era el hallazgo del que más se presumió.** La sonda comprobaba
`typeof WebSocket !== 'undefined'`. El constructor existe; la conexión no se
establece. Existir y conectar no son lo mismo, y la sonda solo medía lo primero.

Corregido en ADR-0001. La decisión de fondo —seguir con la app de Twenty en vez
de forkear `twenty-front`— no cambia, pero se toma sabiendo lo que hay.

### «Hay que construir el despertar de snoozes»

**No hace falta.** Chatwoot ya lo hace: `TriggerScheduledItemsJob` corre cada
cinco minutos y lanza `ReopenSnoozedConversationsJob`, cuyo `open!` emite
`conversation_updated`, que el receptor ya espeja.

Queda un matiz que es hueco de Chatwoot y no nuestro: filtra por los últimos tres
días, así que un vencimiento más antiguo —porque su Sidekiq estuvo caído— no se
reabre nunca.

### Y un quinto, de método

En la misma línea: al construir la bandeja de verdad se descubrió que el criterio
de aceptación del teclado en ADR-0001 estaba **mejor valorado de lo que merecía**.
Decía «falla a medias»; la realidad es que no se cumple. Es el argumento más
fuerte a favor del fork que ha aparecido, y conviene revisarlo cuando haya
agentes usándola de verdad.

---

## 4 · Lo que queda pendiente

### Tuyo — no depende de escribir código

| Qué | Qué desbloquea |
|---|---|
| **Clave de un proveedor de IA** en los ajustes del workspace | Los cuatro agentes de fondo de F10. Están instalados y sus disparadores funcionan —resolver una conversación encola exactamente cuatro trabajos, comprobado— pero mueren en la llamada al modelo con «No AI models are available» |
| **Railway con dominio estable** (requiere suscripción) | Enseñárselo a un cliente sin que el dominio cambie en cada reinicio, y `deploy.yml`, que no se puede escribir sin saber a dónde se despliega |
| **App de Meta for Developers** | Facebook e Instagram. Las URLs de callback se registran al crear la app, así que hacerlo con un túnel que muta significa rehacer el trámite |

### Trabajo pendiente, con camino conocido

| Qué | Coste | Por qué importa |
|---|---|---|
| **Estado de entrega por REST** | bajo | `deliveryStatus` está vacío en el 100% de los mensajes: `status` no viaja en el webhook. Sí lo trae el endpoint REST, así que un pull al abrir el hilo lo cubre. Los fallos ya se ven por `externalError`; falta distinguir entregado de leído |
| **`status` de TEXT a SELECT** | medio, toca datos | Obliga a filtrar con `CONTAINS` en vez de `IS` e impide el kanban por estado. No se puede cambiar el tipo en sitio y **el `apply` sale en verde sin hacer nada**; la secuencia correcta está en `migracion-estado.md` |
| **Destinatario de los avisos** | medio | El espejo guarda el asignado como texto, no como relación a `WorkspaceMember`. La correlación existe —F7 la guarda en Chatwoot— pero el webhook no la trae. Consecuencia: la vista de avisos es del equipo, no de cada uno |
| **Leer la disponibilidad al cargar** | bajo | Hoy se declara pero no se lee: un «ausente» puesto desde el panel de Chatwoot no se ve en la bandeja |
| **Migrar los front components al sistema de diseño** | medio | Detallado en `design-backlog.md`, con las dos trampas ya documentadas |

### Construido y sin probar

Funciona en el código, nadie lo ha ejercitado: **canal de email** (nunca conectado
a un buzón), **LINE y TikTok** (sin credenciales), **SMS por Twilio** (inbox y
webhook puestos, pero un SMS internacional a un número de EE.UU. no se entrega;
haría falta un número local).

---

## 5 · El estándar de verificación

Vale la pena dejarlo escrito porque explica por qué las afirmaciones de este
documento se sostienen: **nada se dio por bueno contra un `ok: true`.** Todo lo
que dice «verificado» se probó contra datos deliberadamente incorrectos.

- El SLA se ensució a mano a `ON_TIME` sobre una conversación vencida; el barrido
  de las 22:50 lo devolvió a `BREACHED` solo.
- Una bandeja se renombró a «NOMBRE ROTO A PROPOSITO»; la reconciliación de las
  23:00 la devolvió a «Telegram» sola.
- La reconciliación se probó contra tres errores genuinos: una bandeja borrada
  upstream, una que faltaba, y una con nombre y canal equivocados.
- Los avisos se probaron por sus dos barreras por separado, no solo por la
  primera.
- El comando «Asignármela» se siguió por los cuatro saltos: comando → Chatwoot →
  webhook → espejo → aviso.
- La disponibilidad se comprobó en la base de Chatwoot, confirmando que cambió
  **solo** para ese usuario.
- El validador de definiciones se comprobó introduciendo un identificador
  duplicado a propósito, para saber que puede ponerse rojo.

Y tres fallos propios que estas pruebas destaparon, que no se habrían visto de
otra forma: una ruta HTTP que respondía `ok` sin hacer nada porque el cuerpo
llega envuelto de una forma distinta según la puerta; un `agentText` que se
tragaba el motivo del fallo; y un campo, `assigneeWorkspaceMemberId`, **que me
inventé** y que el typecheck dejó pasar porque el constructor de consultas de
genql no valida nombres desconocidos.

---

## Dónde está cada cosa

| Documento | Qué contiene |
|---|---|
| `docs/pendientes.md` | El registro vivo: bloqueados, resueltos, huecos y deuda |
| `docs/f10-una-sola-ia.md` | F10 en detalle, con lo que hay que configurar a mano |
| `docs/f11-entorno-del-agente.md` | F11 en detalle, con sus tres huecos |
| `docs/adr/0001-...md` | La decisión de app vs. fork, con sus dos correcciones |
| `docs/design-backlog.md` | La migración al sistema de diseño y sus dos trampas |
| `docs/migracion-estado.md` | Por qué `status` TEXT→SELECT necesita dos `apply` |
| `docs/runbooks/` | Local, canales, upgrade y rollback |
| `tests/contract/run.mjs` | 9 pruebas de las suposiciones sobre las APIs de los upstreams |
