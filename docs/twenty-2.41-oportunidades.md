# Twenty 2.41: qué trae y qué podemos aprovechar — 2026-09-17

Subimos de `twenty/v2.39.1` a `twenty/v2.41.0` (#136). Este documento responde a dos
preguntas:

1. ¿Qué cambió en Twenty entre esas dos versiones?
2. ¿Dónde puede mejorar la plataforma gracias a esos cambios?

## Cómo leer esto

- **Qué se leyó:** los 389 PR del rango, que coinciden uno a uno con las notas de
  release de [v2.40.0](https://github.com/twentyhq/twenty/releases/tag/twenty%2Fv2.40.0)
  (201) y [v2.41.0](https://github.com/twentyhq/twenty/releases/tag/twenty%2Fv2.41.0)
  (188). Además, las diferencias de código entre los dos tags en `vendor/twenty`
  (SDK, tipos del manifiesto, servidor de apps, renderer de front components) y
  nuestras notas de limitaciones contra el código de 2.41.
- **Qué se midió:** en el Twenty local, lo que va marcado como *medido*.
- **Qué no se probó:** lo que es deducción va como **(inferencia)**. Las rutas
  `vendor/twenty/...` son del tag `twenty/v2.41.0`.

**Resumen.**

- Los agentes de IA habían pasado al modelo rápido; **ya se fijaron en `smart`** (§1.1).
- Hay **dos arreglos baratos con efecto visible**:
  - sacar del timeline los campos internos del espejo (§2.1);
  - quitar los avisos de layout deprecado (§1.4).
- La mejora más interesante a medio plazo son los **widgets en fichas ajenas** (§2.2).
- Lo más llamativo, los canales de mensajería para apps, **no nos sirve todavía** (§2.5).
- **Hay que corregir dos notas nuestras** (§3).

---

## 1. Lo que la subida ya cambió

### 1.1 Los agentes de IA ahora usan el modelo rápido — decidido: `smart`

**Qué cambió.** [#25721](https://github.com/twentyhq/twenty/pull/25721) sustituye los
modelos fijos por cinco niveles.

- Un agente de app sin `modelId` ya no usa `default-smart-model`: ahora usa
  `workspace-default-model`
  (`packages/twenty-server/.../application/utils/from-agent-manifest-to-universal-flat-agent.util.ts:26`).
- Ese valor sigue el nivel de agentes del workspace, que por defecto es `fast`.
- La migración de 2.40 ya cambió los agentes existentes.

**Medido en local.**

- Nuestros cuatro agentes (`chat-summarizer`, `chat-labeller`, `chat-faq-writer`,
  `chat-contact-enricher`) tienen `modelId = workspace-default-model`.
- El workspace tiene `aiAgentModelTier = fast` y `aiChatModelTier = fast`.
- Producción no se miró; lo esperable es lo mismo **(inferencia)**.

**Por qué importa.** Resumir, etiquetar, redactar FAQ y enriquecer contactos pasaron
a un modelo más barato y, en principio, menos capaz, sin que nadie lo decidiera.

**Qué se puede hacer.** Es una decisión de coste frente a calidad:

- fijar `modelId: 'default-smart-model'` en los cuatro `defineAgent`, o
- subir el nivel de agentes del workspace en los ajustes de IA, o
- dejarlo en `fast` después de comparar resultados con las mismas conversaciones.

**Decidido el 2026-09-17:** los cuatro agentes fijan `modelId: AGENT_MODEL_ID`
(`apps/chat-app/src/constants/agent-model.ts`, `default-smart-model`), y una prueba
falla si un agente nuevo llega sin fijarlo (#138).

### 1.2 Workflows: validación estricta, y un fallo de Twenty que rompe el Reinstall

**Qué cambió.** [#24964](https://github.com/twentyhq/twenty/pull/24964) valida cada
escritura de una versión (`MALFORMED_WORKFLOW_VERSION`) y cada activación
(`NON_ACTIVABLE_WORKFLOW_VERSION`, que ahora devuelve todos los problemas juntos).
Hay una mutación nueva, `validateWorkflowVersion`.

**Por qué importa.** Esa validación destapó un fallo de Twenty:

- `createWorkflowVersionStep` con un ITERATOR guarda primero el nodo vacío del
  bucle, que apunta al iterador, antes de que el iterador exista.
- La validación rechaza ese estado intermedio
  (`workflow-version-step-operations.workspace-service.ts:588`,
  `createEmptyNodeForIteratorStep`).
- Consecuencia: el Reinstall de Subscriptions no puede crear «Subscription expiring
  soon» ni «Trial ending» (medido en local el 2026-09-17).
- En producción esos dos siguen activos, porque se crearon con 2.39.

**Qué se puede hacer.**

- **No pulsar Reinstall en Railway** hasta subir a una versión con
  [`a64ade722`](https://github.com/twentyhq/twenty/commit/a64ade722), que ya está en
  `main` de Twenty (construye el nodo vacío sin guardarlo aparte).
- Cuando salga, reinstalar en local y comprobar los dos workflows.
- A futuro, llamar a `validateWorkflowVersion` antes de activar y mostrar sus
  problemas en el panel, en vez del error genérico.

### 1.3 Los permisos de rol cambian de identificador

**Qué cambió.** El SDK 2.41 calcula de otra forma el identificador de los permisos de
un rol (`twenty-sdk/src/cli/utilities/build/manifest/utils/from-role-config-to-role-manifest.ts:22`).

- Subscriptions borra y crea 29 permisos idénticos en el primer `apply`; ya está
  hecho en local y en Railway y anotado en `docs/runbooks/upgrade.md`.
- [#25966](https://github.com/twentyhq/twenty/pull/25966) permite ahora fijar un
  `universalIdentifier` propio en cada permiso.

**Qué se puede hacer.** Nada urgente. Si otra subida vuelve a cambiar la fórmula,
fijar identificadores propios evita el borrado y la recreación.

### 1.4 Avisos de layout deprecado en cada build

**Qué cambió.** [#25512](https://github.com/twentyhq/twenty/pull/25512) y
[#25513](https://github.com/twentyhq/twenty/pull/25513) marcan como obsoletos dos
recursos:

- las pestañas `CANVAS`;
- el bloque `position` de los widgets en listas verticales.

La alternativa es `VERTICAL_LIST` con `heightBehavior: 'TAB_VIEWPORT'` en el widget
que ocupa la altura: uno por pestaña y el último
(`packages/twenty-shared/src/application/normalizePageLayoutTabManifest.ts:188,205`).

**Medido.**

- Cada `plan` y cada `apply` imprimen avisos: «Page layout tab "Bandeja" uses
  deprecated CANVAS» y uno por widget con `position`.
- La bandeja (`inbox.page-layout.ts:22`) usa `CANVAS`, y hay unos 49 bloques
  `position` en 15 ficheros de `page-layouts/`.
- Son avisos, no errores: lo existente sigue funcionando y la migración de 2.40
  no convierte las pestañas de las apps.

**Qué se puede hacer.**

- Migrar la bandeja a `VERTICAL_LIST` + `TAB_VIEWPORT`.
- Ordenar los widgets de cada pestaña por su índice y quitar `position`.
- Hacer la revisión visual en tema oscuro, porque la altura de la bandeja es lo
  que está en juego.

### 1.5 Los eventos que reciben las apps se filtran por su rol

**Qué cambió.** [#26021](https://github.com/twentyhq/twenty/pull/26021)
(`.../call-database-event-trigger-jobs.job.ts:126-160`):

- Una app sin rol por defecto no recibe eventos.
- Se descartan los registros que su rol no puede leer.
- Un update que solo toca campos ocultos no dispara nada.

**Hoy no nos afecta:** los dos roles por defecto leen todo **(inferencia)**. Queda
como regla: si alguna vez se restringe `default-role.ts` de una app, sus
disparadores de base de datos dejan de ver esos registros.

### 1.6 `twenty-ui`: la versión fijada figura como AGPL-3.0 en npm

**Medido con `npm view`.** `twenty-ui@1.0.0-alpha.1`, la que fijan las dos apps,
declara `AGPL-3.0`; `twenty-ui@2.41.0` declara `MIT`
([#25738](https://github.com/twentyhq/twenty/pull/25738),
[#25758](https://github.com/twentyhq/twenty/pull/25758)).

**Coste de migrar.** 2.41 reorganiza los imports en `twenty-ui/primitives/*`
([#25948](https://github.com/twentyhq/twenty/pull/25948)).

- Tenemos 41 imports repartidos en 8 rutas: `data-display`, `feedback`, `icon`,
  `input`, `layout`, `navigation`, `surfaces` y `typography`.
- Con la misma versión que el host sobra `scripts/generate-twenty-ui-css.mjs`.
  **Comprobado el 2026-09-17**: las 449 clases con hash del paquete son
  exactamente las del bundle del host, y las tres pantallas no tienen ni un
  elemento sin regla con las apps ya sin hoja. Fuera el script, los dos módulos
  generados (117 415 B cada uno) y su prueba; en su lugar,
  `apps/*/tests/unit/twenty-ui-del-host.test.ts` falla si `twenty-ui` deja de ir
  a la par de Twenty.
- La galería del renderer
  (`packages/twenty-front-component-renderer/src/__stories__/twenty-ui-gallery/README.md`)
  lista los componentes que no funcionan en el sandbox. Popover, AlertDialog,
  Menu, Select, Switch y Tabs, entre otros, fallan por los portales.

**Qué se puede hacer.** Migrar a 2.41.0 por la licencia y por el alineado de estilos.
Es un cambio de front con revisión visual.

---

## 2. Oportunidades nuevas

### 2.1 Sacar del timeline los campos internos del espejo — barato y visible

**Qué hay.** `isAuditLogged: false` por campo en el manifiesto
([#25641](https://github.com/twentyhq/twenty/pull/25641),
[#25668](https://github.com/twentyhq/twenty/pull/25668);
`packages/twenty-server/src/modules/timeline/utils/build-non-audit-logged-field-names-by-object-metadata-id.util.ts:32`).
Si un campo no se audita, sus cambios no entran en el timeline.

**Medido en local.** Las conversaciones acumulan 353 entradas «registro actualizado».
Por campo:

| Campo | Entradas |
|---|---|
| `lastMessageAt` | 88 |
| `firstReplyAt` | 77 |
| `title` | 76 |
| `lastMessagePreview` | 54 |
| `priority` | 42 |
| `chatTeam` | 41 |
| `lastMessageChatwootId` | 36 |
| `status` | 24 |
| `slaState` | 20 |
| `agentLastSeenAt` | 16 |
| `statusChangedAt` | 16 |
| `snoozedUntil` | 15 |
| `slaDueAt` | 13 |
| `lastMessageIsOutgoing` | 9 |

Casi todo es ruido que escribe el espejo, no una acción de una persona.

**Qué se puede hacer.**

- Marcar `isAuditLogged: false` en los campos de sincronización:
  - de `chatConversation`: `lastMessageAt`, `lastMessagePreview`,
    `lastMessageChatwootId`, `lastMessageIsOutgoing`, `agentLastSeenAt`,
    `unreadCount`, `slaState`, `slaDueAt`, `lastSyncedAt`, `waitingSince`;
  - los equivalentes de `chatMessage` y `chatContact`.
- Dejar auditados los que cuentan una historia: estado, prioridad, asignado,
  equipo y etiquetas.
- Es un cambio de manifiesto: el `plan` debería salir solo con `isAuditLogged`.

### 2.2 Widgets en las fichas estándar sin pestaña propia

**Qué hay.** `definePageLayoutWidget` añade un widget a una pestaña que no es de la app
([#25651](https://github.com/twentyhq/twenty/pull/25651);
`packages/twenty-sdk/src/sdk/define/page-layouts/define-page-layout-widget.ts`).

- Twenty trae un ejemplo que mete un front component en la pestaña Home de Company
  (`packages/twenty-apps/fixtures/rich-app/src/page-layout-widgets/extra-widget.page-layout-widget.ts`).
- `getSystemRecordPageLayoutUniversalIdentifier` y
  `getSystemPageLayoutTabUniversalIdentifier` apuntan a la ficha de cualquier objeto.

**Qué habilita.**

- Un bloque «Conversaciones», con las últimas y un acceso a la bandeja, o
  «Suscripción activa», en la Home de Person, Company y Opportunity.
- Hoy eso vive en pestañas aparte (12, 14 y 15 en `docs/layout-y-roles.md`).
- No se probó en la interfaz. Ojo: un front component como widget de ficha
  pintaba «No Data» en 2.39 (§4) **(inferencia: puede seguir igual)**.

**Qué se puede hacer.** Una prueba en local con un widget pequeño en la Home de
Person, antes de decidir si sustituye a las pestañas.

**Probado el 2026-09-17 (#143).** Funciona, y con un widget de **campo**, no con
un front component: nada de sandbox y nada que ver con el «No Data» de 2.39. El
widget de conversaciones quedó en la Home de Person y **la pestaña se quitó**,
porque medido en tcs pintaba exactamente lo mismo —el mismo chip, 84 px de
alto— y solo cambiaba el ancho (332 px en la Home contra 871 px en la pestaña).
En una ficha ancha la Home es la columna izquierda, así que ahora las
conversaciones se ven desde cualquier pestaña. Company y Opportunity se quedan
con su pestaña por ahora.

Dos cosas que aprendimos y que el código deja anotadas:

- Los widgets de Twenty en esa Home ocupan los índices 0, 1, 2 y 4; el nuestro
  se metió en el hueco del 3. Twenty **no impide compartir índice**, así que si
  algún día lo ocupa, el orden entre los dos queda al azar sin un solo error:
  lo vigila una sonda de contrato.
- En un widget suelto, `heightBehavior` va **dentro de `position`**. A nivel
  raíz se pierde en silencio: el converter del servidor lo ignora y la
  normalización que lo movería solo corre sobre los widgets de una pestaña.

### 2.3 Disparadores de base de datos por lotes

**Qué hay.** Con `databaseEventTriggerSettings.batchMode: true`, la función recibe
`{ events: [...] }` en bloques de hasta 200
([#25726](https://github.com/twentyhq/twenty/pull/25726);
`.../database-event/utils/transform-event-batch-to-event-payloads.ts:36`).

- Twenty trae un ejemplo en `packages/twenty-apps/public/last-contact/`.
- La PR avisa de un tope de trabajos por minuto y por app.

**Qué habilita.** Las funciones `chat-push-*` y las de embudo reciben eventos uno a uno:

- un barrido que toca muchas filas lanza un trabajo por fila;
- con lotes, menos trabajos y menos riesgo de tocar ese tope.

**Medido el 2026-09-17 (#144), y la respuesta es que no nos sirve.** `batchMode` junta
los eventos **de un mismo lote de eventos de Twenty**
(`transform-event-batch-to-event-payloads.ts`), y un lote se arma por mutación. Nosotros
escribimos siempre de una en una —`updateChatConversation`; no hay un solo `updateMany` en
las dos apps—, así que cada lote trae un evento y no hay nada que juntar: `batchMode` solo
cambiaría la forma del payload, de `{record}` a `{events:[uno]}`.

Lo que sí quedó medido, y conviene saber:

- **El filtro `updatedFields` corre antes de encolar.** Comprobado en tcs con el registro
  del worker: cambiar `title` en una conversación no genera **ningún** trabajo, y cambiar
  `priority` genera **exactamente uno** (el de `chat-push-conversation-edit`, el único que
  escucha ese campo). Los escritos de rutina del espejo —`lastMessageAt`, `unreadCount`,
  la previa— no encolan nada.
- **Un cambio de `status` cuesta cinco trabajos**: lo escuchan cuatro agentes
  (`chat-summarize-conversation`, `chat-suggest-labels`, `chat-generate-faq`,
  `chat-enrich-contact`) más `chat-push-conversation-edit`.
- **El tope real** sale de la configuración de Twenty, no de la PR:
  `APPLICATION_JOB_ENQUEUE_RATE_LIMITING_LIMIT` = **500 por minuto y por app**, con
  ventana de 60 s, y 2000 por registración (`config-variables.ts:1728-1746`).
- **El pico que hemos tenido**: 63 cambios de `status` en un minuto (tcs, 2026-09-11),
  es decir ~315 trabajos, un 63 % del tope. En producción hoy no se acerca: cuatro
  conversaciones.
- **No se descartan en silencio.** Cuando el acelerador salta, el servidor escribe
  `Enqueue throttled for application … skipping N logic function trigger(s)`
  (`call-database-event-trigger-jobs.job.ts`). La nota anterior decía «sin registro» y era
  falsa.

**Qué se puede hacer, si algún día el volumen aprieta.** Por orden de coste: vigilar ese
aviso en el registro; juntar los cuatro agentes en una sola función disparada (5 trabajos
pasarían a 2, a costa de perder el reintento por agente); subir el límite por variable de
entorno, que en Railway controlamos nosotros. `batchMode` solo entraría en juego si los
barridos pasaran a escribir en bloque agrupando por valor.

### 2.4 Búsqueda de ⌘K en campos que no son el identificador

**Qué hay.** `isSearchable` por campo
([#25166](https://github.com/twentyhq/twenty/pull/25166);
`.../converters/from-field-manifest-to-universal-flat-field-metadata.util.ts:58`).

- Por defecto solo es buscable el campo que identifica el registro.
- Admiten búsqueda los tipos TEXT, FULL_NAME, EMAILS, ADDRESS, LINKS, PHONES,
  RICH_TEXT y UUID.

**Qué habilita.** Encontrar desde ⌘K:

- un contacto de canal por teléfono, email o identificador;
- una conversación por la vista previa de su último mensaje.

**Qué se puede hacer.** Marcar `isSearchable` en esos campos de `chatContact` y
`chatConversation`. Ojo: cada `apply` impone el valor del manifiesto, así que lo que
alguien active a mano en la interfaz se pierde.

### 2.5 Canales de mensajería para apps — no nos sirve todavía

**Qué hay.** [#25903](https://github.com/twentyhq/twenty/pull/25903),
[#25905](https://github.com/twentyhq/twenty/pull/25905) y
[#25906](https://github.com/twentyhq/twenty/pull/25906) añaden cinco funciones:
`createMessageChannel`, `listMessageChannels`, `updateMessageChannel`,
`deleteMessageChannel` e `ingestMessages`.

- Escriben en los mensajes e hilos nativos de Twenty.
- No duplican: deduplican por `externalId` y agrupan por `threadExternalId`.
- Hasta 100 mensajes por llamada.
- Con `personId`, el hilo sale en la ficha, en la búsqueda y en la IA.

**Por qué no encaja.**

- El canal cuelga de una conexión de la app, y las conexiones solo pueden ser
  OAuth (`packages/twenty-shared/src/application/connectionProviderManifestType.ts:8`).
  Chatwoot se conecta con token.
- Además es solo de entrada: enviar por un canal APP falla
  (`messaging-message-outbound.service.ts:52`).
- Guarda los mensajes sin adjuntos y no crea personas.

**Qué se puede hacer.**

- Aparcarlo.
- Si Twenty acepta conexiones por token, valdría para que las conversaciones de
  WhatsApp y Telegram aparezcan en la mensajería nativa de la persona, al lado
  del email, sin sustituir la bandeja.

### 2.6 Otras

- **`runAgent` con adjuntos** ([#25835](https://github.com/twentyhq/twenty/pull/25835)).
  Admite hasta 10 ficheros, solo en mensajes de rol `user` y solo de la carpeta
  `AgentChat`. Habilitaría resumir o etiquetar teniendo en cuenta imágenes; un
  fichero de un campo FILES no sirve tal cual **(inferencia)**.
- **Skills en el menú `/` del chat de IA**
  ([#25798](https://github.com/twentyhq/twenty/pull/25798)). Las nuestras
  (`chat-support`, `chat-knowledge`) deberían aparecer ahí **(inferencia)**; conviene
  mirarlo y ajustar su descripción.
- **Rutas HTTP con prioridad sobre los disparadores**
  ([#25701](https://github.com/twentyhq/twenty/pull/25701)) y **concurrencia de
  logic functions de 10 a 20**
  ([#25714](https://github.com/twentyhq/twenty/pull/25714)). El receptor
  `chatwoot-webhook` sale ganando sin tocar nada. Si #45 se reabre, medir antes.
- **Buzones compartidos para todos** ([#25916](https://github.com/twentyhq/twenty/pull/25916)).
  Twenty ya permite recibir en un buzón compartido y responder desde el alias.
  Hoy la regla es «buzones compartidos → Chatwoot» (`docs/runbooks/canales.md`).
  Es una decisión, no un cambio: se puede mantener.
- **Traducciones.** El extractor del SDK ya entra en los campos declarados dentro de
  los objetos (`packages/twenty-sdk/src/cli/utilities/translations/collect-translatable-strings.ts:74`),
  que era lo único que añadía `apps/subscriptions-app/scripts/translations-extract.mjs`.
  **Retirado el 2026-09-17 (#146)**, después de comprobarlo: el extractor del SDK, solo,
  saca los mismos 65 `fieldMetadata.label` y 33 `fieldMetadata.description`, sin perder ni
  vaciar una sola traducción, y dos corridas seguidas dejan los catálogos idénticos. De
  paso aparecieron ocho cadenas de la interfaz que se habían reescrito después de la
  última extracción y estaban sin traducir: ahora tienen español.
- **El sandbox tiene ahora `window.fetch`, `classList` y un sustituto de
  `requestAnimationFrame`** ([#24190](https://github.com/twentyhq/twenty/pull/24190),
  [#24191](https://github.com/twentyhq/twenty/pull/24191)). Funcionan más librerías
  externas; no cambia nada de lo que ya usamos.
- **Filtros de vista sobre un campo del objeto relacionado**
  (`relationTargetFieldMetadataUniversalIdentifier`). Útil para vistas como
  «conversaciones de personas con suscripción activa» **(inferencia: sin probar)**.

---

## 3. Correcciones a nuestra documentación

- **«Twenty no tiene tiempo real en ninguna capa: su esquema no expone raíz
  `Subscription`»** (`docs/pendientes.md:468`; también en
  `docs/tres-huecos-medidas-alternas.md` y en el ADR-0001) **es falso, y ya lo era
  en 2.37.0.**
  - Twenty sirve `onEventSubscription` por SSE en `/metadata`
    (`packages/twenty-server/src/engine/subscriptions/event-stream.resolver.ts:45-56`),
    y el front lo monta siempre (`SSEProvider` en `WorkspaceAppProviders.tsx`).
  - Lo que sigue siendo cierto es que **el sandbox de un front component no puede
    recibirlo**: iframe de origen opaco, y un puente que espera la respuesta
    entera.
  - El techo del polling sigue en pie, pero lo que habría que pedir a Twenty es
    más concreto: «que el stream SSE llegue a los front components». De paso,
    probar si la ficha nativa del panel ya se refresca sola.
- **«Un `apply` no mueve un view field de grupo ni oculta un grupo porque Twenty no
  compara `viewFieldGroupId` ni el `isVisible` de un grupo»**
  (`docs/layout-y-roles.md:188`).
  - Esa causa no es la real: el snapshot de 2.39.1 ya compara
    `viewFieldGroupUniversalIdentifier` y el `isVisible` del grupo
    (`all-universal-flat-entity-properties-to-compare-and-stringify.constant.spec.ts.snap:387-412`).
  - Lo observado puede seguir siendo cierto. La causa probable es que esos grupos
    y campos de Person son de `twenty-standard` y no de la app **(inferencia)**.
  - Corregir la nota antes de tocar el instalador.
- **El borrador `docs/upstream/twenty-contenido-de-ficheros.md` ya tiene issue en
  Twenty.** Es [twentyhq/twenty#23826](https://github.com/twentyhq/twenty/issues/23826),
  abierto desde el 2026-08-05 y sin PR. Mejor aportar ahí el caso del `Blob` de la
  grabadora y el parche que publicar un issue nuevo.

---

## 4. Lo que sigue igual en 2.41

Comprobado contra el código de 2.41.0. Siguen vigentes, con sus rodeos:

- El puente no pasa el contenido de los ficheros (`serializeFileList.ts:31-36`).
- El sandbox no recibe tiempo real, no tiene portales (`Modal`, tooltips) ni
  `focus()`, `ResizeObserver`, `IntersectionObserver` o `matchMedia`.
- `stopPropagation` no hace nada, y la geometría tiene un tope de 500 elementos.
- El almacenamiento de un front component va por app + usuario.
- Una `STANDALONE_PAGE` no recibe parámetros (#12).
- Un front component como widget de la ficha pinta «No Data»
  (`isWidgetConfigurationOfType.ts:166`).
- Los ítems de navegación no tienen contador y un `apply` no cambia su destino.
- No existe `defineWorkflow`, y el constructor de workflows exige una persona con
  sesión (`UserAuthGuard`).
- No se traducen las opciones de SELECT, las descripciones de funciones ni los
  nombres de workflows.
- Los flags de la app no se pueden usar en las condiciones de ⌘K.
- **Las mutaciones de comandos y de secciones de ficha siguen sin comprobar
  permisos** (`command-menu-item.resolver.ts:125-153`). El borrador de seguridad
  sigue vigente.
- El hook post-instalación no corre en apps LOCAL.
- Las rutas `/s/` legacy solo se cortan si se definen `PUBLIC_DOMAIN_URL` y
  `LOGIC_FUNCTION_LEGACY_ROUTE_CUTOFF`; en nuestra instalación no se cortan.
- El cliente de metadatos no filtra por `universalIdentifier`, y Search Records
  sigue con un tope de 200.

---

## 5. Orden propuesto

| # | Qué | Tamaño | Tipo | Issue |
|---|---|---|---|---|
| 1 | ~~Decidir el modelo de los agentes (§1.1)~~ hecho: `smart` | — | decisión de negocio | #138 |
| 2 | `isAuditLogged: false` en los campos del espejo (§2.1) | pequeño | manifiesto | #140 |
| 3 | Bandeja a `VERTICAL_LIST` + `TAB_VIEWPORT`, y fuera los `position` (§1.4) | pequeño-medio | manifiesto + revisión visual | #141 |
| 4 | Corregir las notas de §3 | pequeño | docs | #145 |
| 5 | Migrar a `twenty-ui@2.41.0` (§1.6) | medio | front + revisión visual | #142 |
| 6 | Prueba de `definePageLayoutWidget` en la Home de Person (§2.2) | pequeño | prueba | #143 |
| 7 | `isSearchable` en contacto y conversación (§2.4) | pequeño | manifiesto | #140 |
| 8 | Medir y, si compensa, `batchMode` en los disparadores (§2.3) | medio | logic functions | #144 |
| 9 | ~~Retirar `translations-extract.mjs`~~ hecho (§2.6) | pequeño | tooling | #146 |
| 10 | Aportar a twentyhq/twenty#23826 y reformular el pedido de tiempo real (§3) | pequeño | upstream | #145 |
| — | Canales de mensajería (§2.5), buzones compartidos (§2.6) | — | aparcado / decisión | — |

Y en cuanto Twenty publique una versión con `a64ade722`: subir y reinstalar en local
los dos workflows con iterador (§1.2, #139).
