# Pendientes

Auditoría del plan contra el código, hecha el 2026-09-05 revisando qué existe de
verdad en `apps/chat-app` y no qué recordábamos haber hecho. Cada punto dice
**dónde lo prometía el plan** y **por qué importa**, para que dentro de tres
meses se pueda decidir con criterio en vez de por inercia.

> **Repasado el 2026-09-08.** La evaluación está en
> [evaluacion-2026-09-08.md](evaluacion-2026-09-08.md): qué sigue en pie, qué
> desbloquea qué, y una cosa que estaba rota sin figurar aquí —Twilio lleva días
> sin recibir, apuntando a un túnel de hace dos generaciones—. Este fichero sigue
> siendo el registro; aquel es el juicio sobre él.

## Bloqueados por decisiones tuyas

Estos no dependen de escribir código.

### Railway · despliegue con dominio estable
> Plan §12 · desbloquea Meta y `deploy.yml` · **la decisión ya está tomada**

**Hecho.** La infraestructura de [`../.railway/railway.ts`](../.railway/railway.ts)
está aplicada, con dominios `*.up.railway.app` fijos. El 2026-09-16 se desplegaron
las dos apps desde `main` y se reinstalaron los workflows de Subscriptions sin
pasos de aviso. El orden de arranque, los pasos a mano y las trampas están en
[`runbooks/railway.md`](runbooks/railway.md), incluido cómo volver a arrancar
después de un stop sin que le llegue nada a nadie.

**Lo que corre allí no es `main`.** Las apps se subieron por última vez el
2026-09-17 (Subscriptions) y el 2026-09-22 (Chat), con Chatwoot 4.18.0. Lo
fusionado después está solo en local: el plan de mejoras del cliente (#197–#214)
y los arreglos de los issues (#265 en adelante). Desplegarlo es un paso aparte
([runbook de Railway](runbooks/railway.md), «Desplegar», pasos 1 a 9). Trae cosas
a mano que el `apply` no hace: borrar cuatro workflows que sobran, reinstalar
otros cuatro por clave, pasar al español los datos antiguos, el rol por defecto
(#216) y `OWNER_EMAIL`. Están en el paso 9.

Lo que sigue abierto en producción va por issues: el token de Telegram (#73) y la
copia diaria de las bases (#64). El código de la copia está hecho y probado en local.
Falta publicar su imagen y activarla: runbook de Railway, «Copias de las bases». El
semáforo de SLA que no se limpiaba al resolver (#132) ya está arreglado.

Dos cosas que el despliegue **no** resuelve, para que no se confundan con él:

- **Multi-workspace** sigue necesitando dos cosas, no una: comodín de
  subdominios sobre dominio propio —los `*.up.railway.app` son un nombre fijo—
  **y** cerrar #42. Se eligió el dominio gratis a propósito: para un workspace
  basta y no cuesta nada.
- **`deploy.yml`** deja de estar bloqueado en cuanto exista el proyecto de
  Railway, pero no entraba en el alcance de esta tanda.

### Facebook e Instagram
> Plan §8 · pospuestos por acuerdo hasta tener dominio estable

Requiere crear la app en Meta for Developers con tu cuenta, y pasar su revisión
—que puede tardar semanas—. Las URLs de callback se registran al crear la app,
así que hacerlo con un túnel que muta significa rehacer el trámite.

Chatwoot necesita `FB_APP_ID`, `FB_APP_SECRET`, `FB_VERIFY_TOKEN` e
`IG_VERIFY_TOKEN`. Detalle en [runbooks/canales.md](runbooks/canales.md).

## Resuelto — los seis huecos que la auditoría encontró

Esta sección listaba lo que el plan prometía y no existía. **Los seis se
construyeron entre F5 y F11**, así que se deja el registro de qué eran y dónde
están, que es más útil que borrarlo.

| Lo que faltaba | Dónde está ahora |
|---|---|
| Objeto espejo `ChatInbox` (la bandeja era texto y un rename dejaba las conversaciones viejas mintiendo) | `objects/chat-inbox.object.ts`, con reconciliación periódica porque el webhook de bandejas no trae ni id ni nombre |
| Etiquetas de conversación | `chatLabel` como catálogo y el campo `labels` en la conversación, que es lo que Chatwoot manda en cada webhook |
| Tiempo de primera respuesta | `firstReplyAt`, **leído** de `first_reply_created_at` en vez de calculado: ya venía hecho en el payload |
| Macros, respuestas rápidas y etiquetas en el composer | `/` para respuestas rápidas y `#` para macros, con `chat-list-canned-responses`, `chat-list-macros` y `chat-execute-macro` |
| Enlace a `Company` por dominio del email | en el receptor de webhooks; es lo que hace posible la pestaña «Conversaciones» de la ficha de empresa |
| Workflows disparados por eventos de conversación | posible por construcción desde que el espejo tiene sus campos: `DATABASE_EVENT` sobre `chatConversation.*`. Recetas en [f11-entorno-del-agente.md](f11-entorno-del-agente.md) |

## Resuelto

### Permiso para abrir el panel de Chatwoot
> Plan §3 · cerrado el 2026-09-05

El enlace SSO ya no lo puede pedir cualquiera: `ssoLink` comprueba en el
servidor que el llamante tenga el permiso **Aplicaciones** de Twenty, el mismo
que gobierna Ajustes → Apps. Probado con sesión real en los dos sentidos —un rol
Member recibe la negativa, el Admin recibe el enlace— y una API key nunca pasa,
porque no es un miembro del workspace.

**No se pudo usar un flag propio de la app, y conviene saber por qué**: se
declaró `CHAT_MANAGE_CHATWOOT` con `definePermissionFlag` y resultó
inaplicable. Los flags que declara una app solo se leen por `Role.permissionFlags`
(consulta `getRoles`), que está protegida por el flag ROLES —que casi nadie
tiene—; y lo único que un llamante puede leer de sí mismo,
`currentUser.currentUserWorkspace.permissionFlags`, está tipado como un enum
cerrado de los 26 flags nativos, así que los de una app nunca aparecen ahí.

Dar ROLES al rol de la app tampoco arregla nada: esa consulta se autoriza contra
**el llamante**, no contra el rol con el que corre la logic function. Se
comprobó demotando al único miembro del workspace: la llamada dejó de funcionar
con «Entity performing the request does not have permission». Un flag propio se
podrá usar cuando Twenty lo exponga al portador; hasta entonces sería seguridad
de mentira y se quitó.

### Resolución de contacto por teléfono
> ESQUEMA §5 · probado el 2026-09-05

Probado de punta a punta por el lado que importa: se creó en Twenty una persona
**solo con teléfono** (sin email), y en Chatwoot un contacto
con ese mismo teléfono y `email: null`. Chatwoot emitió el webhook real —firmado
y entregado por la red privada al contenedor— y la conversación llegó al espejo
ya enlazada a esa persona. Con el email vacío en los dos lados, el único camino
posible era el filtro por teléfono.

El cruce compara los **últimos 9 dígitos**, que es lo que hace falta: Chatwoot
guarda `+58NUMERO` y Twenty guarda `NUMERO` con el prefijo en otro
campo. Los datos de prueba se borraron de los dos lados.

Queda sin ejercitar un detalle: Chatwoot **no deja crear mensajes entrantes por
API** salvo en bandejas de tipo Api («Incoming messages are only allowed in Api
inboxes»), así que el mensaje entrante de verdad sigue llegando solo por un
canal real.

## Construido pero sin probar

Funciona en el código; nadie lo ha ejercitado.

| Qué | Por qué importa |
|---|---|
| **Canal de email** | Soportado en el panel, nunca conectado a un buzón |
| **LINE y TikTok** | Soportados, sin credenciales |
| **SMS por Twilio** | Inbox creado y webhook puesto, pero ningún SMS llegó nunca: un SMS internacional a un número de EE.UU. no se entrega. Haría falta un número local. **Además** (2026-09-08) el número apunta en Twilio a un túnel muerto, así que hoy tampoco recibiría uno local — ver [evaluacion-2026-09-08.md §2](evaluacion-2026-09-08.md) |

## Bloqueados por cómo se despliega, no por código

Dos cosas que la auditoría listaba como «sin probar» resultaron ser
imposibles de probar aquí. Vale más saber por qué que volver a intentarlo.

### Aprovisionamiento con dos workspaces

Se intentó el 2026-09-05 y **no se puede probar en local**. Twenty solo permite
crear un segundo workspace con `IS_MULTIWORKSPACE_ENABLED`, y en cuanto ese
modo se activa el servidor deja de resolver el workspace por defecto y pasa a
resolverlo **por el subdominio del origen**
(`workspace-domains.service.ts`): `localhost:3000` redirige al concentrador de
login en `app.localhost:3000`, la sesión abierta se pierde y el dominio del
túnel deja de apuntar a ningún workspace, con lo que los webhooks de Chatwoot
se quedan sin destino.

Es el mismo bloqueo que Railway y Meta, con otro nombre: hace falta un dominio
estable **con comodín de subdominios**. Se probó, se revirtió y el demo quedó
como estaba; hay copia en `~/backups/2026-09-05/twenty-antes-multiworkspace.sql`.

Cuidado al repetirlo: con dos workspaces y el modo apagado otra vez, el
workspace por defecto pasa a ser **el más reciente** —salvo que exista el de la
semilla Apple, que no es el nuestro—, así que el segundo workspace hay que
borrarlo *antes* de apagar el modo o el demo queda secuestrado.

### Hook post-instalación

Tampoco es pendiente de escribir código: `application-install.service.ts` sale
antes de tiempo con «Skipping install for LOCAL app … (files synced by CLI
watcher in dev mode)». Una app registrada como **LOCAL** —que es como la
sincroniza `yarn twenty apply`— nunca pasa por la ruta de instalación, y los
hooks de pre/post-instalación viven en esa ruta. El `apply` va por
`ApplicationSyncService`, que actualiza la versión pero no dispara nada.

Correrá cuando la app se instale desde un paquete npm o un tarball. Mientras
tanto se dejó preparada para ese día: `shouldRunOnVersionUpgrade: true` para que
un aprovisionamiento fallido se recupere en la siguiente actualización, y
`shouldRunSynchronously: true` para que un fallo rompa la instalación en vez de
perderse en la cola y dejar la app instalada sin Chatwoot detrás.

Mientras tanto, el camino que sí se usa —`infra/scripts/provision-workspace.py`, el
mismo de Railway— lo ejecuta CI en cada PR desde #26, así que queda probado.

## En cola tras F5/F6

Dos huecos que la implementación destapó y siguen abiertos. El tercero
—reconciliar bandejas desde `GET /inboxes`— **se cerró en F9**: el webhook de
bandejas es inservible (`Inbox::EventDataPresenter#push_data` produce diecisiete
claves de configuración y ni `id` ni `name`), así que `chat-reconcile` las lee
por REST cada quince minutos y de paso usa el campo `medium`, que es lo único que
distingue un `Channel::TwilioSms` de SMS de uno de WhatsApp. Eso corrige **la
bandeja**; la conversación guarda el crudo y la interfaz lee el canal por la
relación `chatInbox` desde el 2026-09-09 (#31). Verificado contra
datos genuinamente incorrectos: una bandeja renombrada a mano volvió a su nombre
sola en el barrido siguiente.

### ~~Estado de entrega por REST~~ — resuelto el 2026-09-07
> descubierto al aplicar F6 · resuelto sin poll

`status` no está entre las trece claves de `Message#webhook_data`, pero **sí**
viaja por REST (`json.status message.status` en `_message.json.jbuilder`). Lo que
faltaba era saber *cuándo* preguntar, y la respuesta resultó estar delante:

**un cambio de estado sí genera un webhook.** `message.update!` dispara
`after_update_commit` → `MESSAGE_UPDATED`, y no hay excepciones por lote —el job
de «marcar como leído» recorre con `find_each` y llama a `StatusUpdateService`
mensaje a mensaje—. El listener descarta el `previous_changes` que llevaría el
valor, así que el aviso llega **sin decir qué cambió**. Pero llega.

De ahí la señal que se usa: un `message_updated` que **no cambia nada** de los
doce campos que el espejo guarda es, casi siempre, un cambio de estado. Solo
entonces se sale a Chatwoot, pidiendo **ese** mensaje con `after`/`before`. En
reposo, cero llamadas. `handlers/chatwoot/delivery.ts`.

`chat-reconcile` lleva el suelo: rellena lo que siga en null, con tope de 100 por
pasada. Cubre la historia anterior al código y los webhooks que no llegan, que no
es hipótesis —`latencia-espejo.mjs` midió 2 de 14 fuera de plazo.

**Qué canal reporta qué**, que es la parte que se presta a reportar un hueco que
no existe:

| Canal | Reporta |
|---|---|
| Twilio · WhatsApp · Facebook | ciclo completo: `sent` → `delivered` → `read` |
| Instagram · SMS Bandwidth | la mitad (uno de los dos) |
| **Telegram · Email** | **solo `failed`; nunca pasan de `sent`** |
| Slack | nada |

Por eso `SENT` se pinta `·` y no `✓`: es el default de todo mensaje al crearse y
significa «Chatwoot lo aceptó», no «llegó». Un hilo de Telegram entero en `·`
está funcionando bien. Verificado en pantalla: 11 puntos y ningún tic.

**Y el ciclo completo, con un WhatsApp real** (2026-09-07, con el túnel levantado
para que Twilio pudiera devolver los callbacks): `SENT` a los 3 s, `DELIVERED` a
los 6 s, `READ` a los 57 s cuando el destinatario lo abrió. El `✓✓` se ve en la
bandeja.

Ese intento destapó dos fallos que las sondas sintéticas **no veían**, los dos de
la misma familia: un valor que no da la vuelta igual que salió.

- Chatwoot manda `content_attributes: {}` en casi todo `message_updated` y el
  espejo lo guardaba como `null`, así que `onlyChanged` los veía distintos en
  cada evento, `changed` se quedaba en true para siempre y **la señal no
  disparaba nunca**: Twilio confirmaba `read` y el espejo seguía en `SENT`. La
  sonda salía verde porque su payload omitía ese campo; ahora manda el que
  Chatwoot manda de verdad.
- El primer `message_updated` tras un envío trae el `source_id` del proveedor, o
  sea que sí cambia algo, así que un mensaje recién enviado se quedaba sin marca
  hasta el barrido de los quince minutos. Ahora se escribe `SENT` al crear.

Dos cosas más que salieron de paso:

- **`externalError` se quedaba pegado para siempre.** `StatusUpdateService` lo
  **vacía** al salir de `failed` —un reintento con éxito— y el espejo solo lo
  escribía cuando venía, así que nunca lo borraba. Un mensaje reintentado con
  éxito seguía en rojo. Ahora se escribe el vacío explícito. Y el vacío es `''`,
  no `null`: un TEXT de Twenty guarda cadena vacía, y mandar `null` hacía que la
  comparación lo viera distinto en cada pasada y escribiera sin converger nunca.
- **`listMessages` mandaba `?limit=50` que Chatwoot ignora.** `MessageFinder` no
  acepta `limit`: los topes son fijos (20 sin cursores, 100 con `after`, 1000 con
  los dos). La herramienta le prometía a la IA una página que no recibía.

### ~~`status` de TEXT a SELECT~~ — resuelto el 2026-09-16 (#72)

Es un SELECT que se filtra con `IS`, se agrupa en kanban y se edita en la ficha.
Se borró el campo de texto y el SELECT nació en el mismo apply, sin conservar
datos. Cómo y por qué, en [migracion-estado.md](migracion-estado.md).

## Resuelto — el cron de una logic function sí ejecuta

> se dio por roto al construir F9 · causa encontrada y arreglada el 2026-09-06

Durante un tiempo esto figuró aquí como un hueco de la plataforma. **No lo era.**
Se deja escrito porque el síntoma es engañoso y el diagnóstico costó.

**El síntoma.** Una logic function con `cronTriggerSettings` se programaba y no
hacía nada: el `CronTriggerCronJob` encolaba puntualmente, los trabajos aparecían
**completados** y ninguno fallido, pero no se escribía nada en la base y ni un
`console.log` de la primera línea del handler llegaba a los logs. El mismo
handler, por su ruta HTTP, funcionaba perfectamente.

**La causa.** Los disparadores de cron ejecutan en el **worker**; las rutas HTTP,
en el **servidor**. Twenty le pasa `SERVER_URL` a cada función como
`TWENTY_API_URL`, que es contra quien hablan `CoreApiClient` y `RestApiClient`.
En nuestro `docker-compose.yml` los dos contenedores compartían el mismo
`SERVER_URL: http://localhost:3000` —correcto para el navegador— y dentro del
worker ese `localhost` no es nadie. El cuerpo **sí corría** y moría en el primer
`fetch`.

Que muriera en silencio es cosa de Twenty:
`LogicFunctionTriggerJob.handle` se traga los errores de ejecución no
reintentables con un `continue` sin registrar nada, así que el trabajo se marca
completado pase lo que pase
(`packages/twenty-server/src/engine/core-modules/logic-function/logic-function-trigger/jobs/logic-function-trigger.job.ts`).

**El arreglo.** El worker comparte ahora el namespace de red del servidor
(`network_mode: "service:twenty-server"` en `infra/docker-compose.yml`), así que
`localhost:3000` dentro del worker es el servidor y `SERVER_URL` sigue valiendo lo
mismo en los dos sitios — que es lo que hay que preservar, porque también
construye URLs de fichero, invitaciones y callbacks de SSO. En un despliegue con
dominio público esto sobra: allí el worker alcanza `SERVER_URL` igual que el
navegador.

**Cómo se comprobó**, sobre datos deliberadamente incorrectos y no sobre un
`ok: true`:

| Prueba | Antes | Después |
|---|---|---|
| Paso de workflow `chat-sla-sweep` | `{"error":"fetch failed","status":"FAILED"}` | `{"ok":true,"revisadas":3,"actualizadas":0}` |
| `slaState` puesto a mano en `ON_TIME` sobre una conversación vencida | seguía sucio | el barrido de las 22:50 lo devolvió a `BREACHED` solo |
| Worker → `http://localhost:3000/healthz` | `000` | `200` |

**Lo que queda de aquí.** Las dos funciones conservan su ruta HTTP —para
relanzarlas a mano cuando algo se ve raro— y ahora declaran además
`workflowActionTriggerSettings`, así que aparecen como paso en el constructor de
workflows. El cron sigue siendo el camino por defecto: viaja con la app y se
versiona, mientras que un workflow es metadato del workspace que hay que rehacer
en cada instalación (el SDK no tiene `defineWorkflow`).

## Resuelto — el despertar de snoozes no hace falta

> comprobado el 2026-09-06 · el pendiente estaba mal planteado

El plan daba por nuestro el reabrir las conversaciones pospuestas. **Chatwoot ya
lo hace.** `TriggerScheduledItemsJob` corre cada 5 minutos
(`vendor/chatwoot/config/schedule.yml`) y lanza
`Conversations::ReopenSnoozedConversationsJob`, que hace `open!` sobre lo
vencido; ese `open!` emite `conversation_updated` y el receptor ya espeja el
estado.

Queda un matiz que sí conviene conocer, porque es un hueco de Chatwoot y no
nuestro: el job filtra `snoozed_until: 3.days.ago..Time.current`, así que una
conversación cuyo vencimiento quedó **más de tres días atrás** —porque su Sidekiq
estuvo caído— no se reabre nunca. Si eso llega a pasar, se arregla desde la
reconciliación, no con un cron nuevo.

## Sí se pueden instalar workflows desde una app (con dos condiciones)

> comprobado el 2026-09-06 · corrige una afirmación mía anterior

Se dijo que «un workflow es metadato del workspace y hay que rehacerlo a mano en
cada instalación». **Es verdad a medias y la mitad falsa importa.**

**Lo que sí es cierto:** no hay forma *declarativa*. El `Manifest` tiene 19
claves y ninguna es `workflows`; el SDK no exporta `defineWorkflow`; y `workflow`
no figura entre los 32 tipos de entidad de metadatos, porque es un **registro del
workspace**, no metadato. Los workflows «Quick Lead» y «Create company when
adding a new person» que trae el demo **no vienen de ninguna app**: los siembra
el propio servidor en `prefillWorkflows`, llamado desde `workspace.service.ts` al
activar el workspace, insertando filas con TypeORM.

**Lo que es falso:** que no se puedan montar desde la app. Se puede, por código,
y el workflow resultante corre solo. Medido de punta a punta.

La secuencia, toda contra la API que la app ya usa:

| Paso | Mutación | Resultado |
|---|---|---|
| 1 | `createWorkflow` | crea el workflow **y** una versión en borrador (lo hace un hook post-creación) |
| 2 | `updateWorkflowVersionTrigger` | fija el disparador |
| 3 | `createWorkflowVersionStep` | añade el paso (nuestras funciones con `workflowActionTriggerSettings` salen aquí) |
| 4 | `activateWorkflowVersion` | lo pone a correr |

Y dos condiciones que no son negociables:

1. **El rol de la app necesita la flag `WORKFLOWS`**
   (`permissionFlagUniversalIdentifiers: ['6189e7bd-4051-5752-b6b1-5f31358fbaf1']`
   en `defineApplicationRole`). Sin ella, ni el paso 1 pasa.
2. **La tiene que disparar una persona.** Los cuatro resolvers están tras
   `UserAuthGuard`, que exige `request.user`. El token de la app lleva identidad
   de usuario **solo cuando alguien dispara la ejecución** —el ejecutor genera un
   token delegado si hay `hasTriggeringPerson`—, así que sirve una ruta HTTP
   pulsada desde la app, y **no** sirve un cron ni una API key. Comprobado: con
   API key los pasos 2–4 dan `Forbidden`; con la sesión del navegador los cuatro
   devuelven éxito y el workflow ejecutó solo en su siguiente minuto.

Un atajo que **no** existe: `updateWorkflowVersion` genérica rechaza `steps`,
`trigger` y `status` con un mensaje explícito que remite a los resolvers
dedicados. Y `workflowVersion.createOne` está bloqueada para todo el mundo sin
excepción.

**Qué significa para el plan.** Un botón «montar las automatizaciones
recomendadas» en los ajustes de la app es viable, y es la forma correcta de
entregar las recetas de F11 sin pedirle al usuario que las dibuje. No está
construido: cuando se construya, la flag `WORKFLOWS` entra en el rol con esa
justificación y no antes. Mientras tanto, el cron sigue siendo el camino por
defecto para lo nuestro, porque sí viaja en el manifiesto.

## Pendiente — clave del proveedor de IA y prueba de los agentes

> queda fuera del código: es configuración del workspace

Los cuatro agentes de fondo de F10 —resumen al resolver, sugerencia de etiquetas,
generación de FAQ y enriquecimiento del contacto— están instalados y **sus
disparadores funcionan**: resolver una conversación encola exactamente cuatro
trabajos, uno por agente, y se comprobó. Lo que falta es el último paso.

**Qué falta.** Ningún proveedor de IA configurado en el workspace, así que
`runAgent()` devuelve `No AI models are available. Configure at least one AI
provider` y los cuatro salen sin escribir nada. Se configura en los ajustes de IA
de Twenty con la clave del proveedor propio; no viaja con la app y no puede.

Lo que sí está resuelto y costó encontrarlo: el rol de la app declara la flag de
sistema `AI` (`1c7f09a7-367d-568b-a0e8-c274eccd6ee3`), que `runAgent` exige. Sin
ella el fallo era «Entity performing the request does not have permission», que
despista hacia otro sitio.

**Qué habría que probar el día que haya clave**, sobre una conversación real de
Telegram con seis o siete mensajes:

1. Resolverla y comprobar que `aiSummary` se rellena con algo legible, y que
   **no** cita la nota interna como si el cliente la hubiera visto.
2. Que `suggestedLabels` solo contiene etiquetas del catálogo — el filtro contra
   `titles` está escrito, pero nunca se ha visto rechazar una inventada.
3. Que `chat-generate-faq` responde `NADA` en una conversación sin pregunta
   reutilizable. Es su salida más importante: un generador que siempre genera
   llena la base de basura en una semana.
4. Que la nota de `chat-enrich-contact` aparece en la ficha de la `Person` y dice
   de dónde sale.
5. Y desde la bandeja: pulsar «Resumir el hilo», abrir el asistente y comprobar
   que es **el mismo panel y el mismo historial** que el resto del CRM, y que no
   tiene forma de enviar un mensaje al cliente.

Los tres primeros dependen del prompt tanto como del código, así que es probable
que la primera pasada pida ajustar los agentes. Están en `src/agents/` y cambiar
un prompt es un `apply`, sin migración.

## Huecos que dejó F11

Tres cosas del entorno del agente que no se pueden cerrar con más código del
mismo sitio. Ninguna bloquea; conviene tenerlas escritas.

**No hay badge de no leídos en la navegación.** Twenty no cuenta registros en un
ítem de menú y no hay API para pedírselo desde una app. El número de avisos sin
leer se ve entrando en la vista. Es lo único del módulo *Inbox* de Chatwoot sin
equivalente. Hay issue redactado para pedirlo:
[upstream/twenty-contador-en-navegacion.md](upstream/twenty-contador-en-navegacion.md)
— ya no bloqueado por la falta de destinatario (ver abajo, resuelto), solo por
que Twenty todavía no tiene esa API.

**Los avisos ya tienen destinatario. (Resuelto.)** `chatConversation` guardaba
el asignado como texto (`assigneeName`), sin relación a `WorkspaceMember`. Ahora
existe además `assigneeMember`, una relación real: al espejar la asignación se
resuelve el `WorkspaceMember` con una llamada a `/agents`, cruzando
`custom_attributes.twenty_member_id` (con email como respaldo) — ver
`handlers/chatwoot/assignee.ts`. `chatNotification.workspaceMember` se rellena
en ambas vías que generan avisos: la asignación (webhook) y el barrido de SLA.

**No hay push web.** Investigado y escrito en [push-web.md](push-web.md): se
puede, y hay dos caminos. El barato —colgarse del emisor de Chatwoot— deja un
producto incoherente, porque empuja por sus tipos de aviso y con su texto. El
coherente es tubería propia disparada por `chatNotification.created`, y cuesta
más. Ya no comparte el bloqueo del destinatario (resuelto arriba); lo que falta
es solo construirlo.

**La disponibilidad se declara, no se lee.** El selector arranca en «Disponible»
y a partir de ahí refleja lo elegido, así que un «ausente» puesto desde el panel
de Chatwoot no se ve aquí. Se decidió no gastar una petición por carga en un dato
que casi nunca cambia.

## Límites del sandbox, medidos

Tres cosas que el plan daba por posibles y no lo son. No es deuda: es el techo de
la plataforma, y conviene tenerlo escrito para no volver a intentarlas.

| Qué | Por qué no |
|---|---|
| **Tiempo real** (ActionCable, SSE) | El sandbox corre en un iframe `sandbox="allow-scripts"` sin `allow-same-origin`: origen opaco y sin salida de red directa. WebSocket cierra con 1006, EventSource falla, un fetch cruzado no sale. Chatwoot acepta `Origin: null` y devuelve 101 — el problema es el navegador. Ver ADR-0001 |
| **Adjuntar un fichero desde el composer** | El puente cruza solo los metadatos del fichero (`name, size, type, lastModified`), nunca el contenido. `uploadFile` del SDK pide un `Blob` que el componente no puede obtener. Rodeado con el widget de ficheros: el clip del composer abre la pestaña «Adjuntos» de la conversación, con el selector nativo, y soltar el fichero ahí lo envía. Comprobado otra vez sobre Twenty 2.39.1 (`serializeFileList` sigue quedándose con cuatro metadatos). Issue redactado en [upstream/twenty-contenido-de-ficheros.md](upstream/twenty-contenido-de-ficheros.md), que si se acepta hace sobrar el rodeo entero |
| **Atajos con modificador** | `Escape` y las teclas sueltas llegan al `onKeyDown` de un elemento; `⌘Enter`, `Alt+J`, `Alt+P` no llegan ni como acción ni como carácter. Un listener sobre `document` tampoco vale: ese `document` es virtual |
| **Un front component como widget de la ficha de un registro** | Pinta «No Data» en Twenty 2.39.1. El widget llega al renderer desde el almacén de metadatos como entidad plana, sin `__typename`, y `FrontComponentWidgetRenderer` decide el tipo por `__typename`. En una página independiente (la bandeja) sí funciona. En Twenty 2.42.6 el fallo queda en los cambios en vivo: la carga inicial trae el `__typename`, pero un apply que crea o cambia el widget llega por SSE sin él y se guarda así en IndexedDB. Quien tenga Twenty abierto lo ve «No Data» hasta borrar `twenty-front-metadata-store`. Con ese riesgo aceptado, la pestaña «Cliente» de la conversación lleva los datos del cliente como componente de Subscriptions (2026-09-27), y se despliega sin nadie conectado. Ver ADR-0001, cuarta, quinta, octava y décima corrección |
| **`stopPropagation`** | No hace nada. El puente no reproduce el burbujeo del DOM: serializa cada `onClick` y lo entrega por separado a los elementos del camino, así que detenerlo dentro del invitado no le dice nada al host. Medido con la etiqueta de una fila de la bandeja, que filtraba **y además** abría la conversación. Se rodea con un candado de un solo uso —el manejador interno lo levanta, el externo lo lee y se ignora una vez—, ver `ChatConversationList.tsx` |

Las tres primeras se comprobaron con un iframe idéntico creado a mano, para
separar el límite de la plataforma de un fallo nuestro. La cuarta salió al mirar
la pantalla, que es la única forma en que salen las de su clase: compilaba,
desplegaba y no daba ni una advertencia.

Lo que sí funciona en el teclado: `/` para respuestas rápidas, `#` para macros y
`Escape` para cerrar. Están anunciadas como tales en el modal de ayuda, junto con
las que no, para que nadie las pruebe y crea que están rotas.

## Deuda conocida

| Qué | Dónde |
|---|---|
| Los front components no usan el sistema de diseño de Twenty | [design-backlog.md](design-backlog.md) |
| Refresco por polling | **No es deuda: es el techo, pero solo dentro del sandbox** (corregido el 2026-09-17, #145). El `WebSocket` del worker existe pero **no conecta** —origen opaco, cierra con 1006—, y el SDK de front components no expone ninguna API de suscripción. Lo que decía esta nota de que «Twenty no tiene tiempo real en ninguna capa» era falso: el servidor sirve `onEventSubscription` por SSE en `/metadata` (`engine/subscriptions/event-stream.resolver.ts`) desde antes de la v2.37, el front lo monta siempre (`SSEProvider`), y **medido**: con la ficha de una conversación abierta, un cambio hecho por otro cliente apareció solo, sin recargar. Nuestro latido sigue siendo la única vía para la bandeja: ~1.3 s de punta a punta (tramo 2 p50 335 ms + latido de 1 s). Lo que hay que pedirle a Twenty ya no es «tiempo real», sino que ese stream llegue a los front components. Forzarlo por nuestra cuenta cuesta lo que dice [tres-huecos §1.7](tres-huecos-medidas-alternas.md) |
| `patches/` tiene un parche | Chatwoot solo normaliza el content type del Ogg en la ruta de WhatsApp Cloud, así que por Twilio una nota de voz falla con `63019`. Está parcheado y **aplicado en build**, con su issue redactado para poder quitarlo: [patches/README.md](../patches/README.md) |

## Lo que dejó la app Subscriptions (2026-09-10)

Construida y verificada de punta a punta en local (runbook:
[runbooks/subscriptions.md](runbooks/subscriptions.md)). La segunda vuelta del
mismo día fundió `customer` en Person, escondió Company, puso el embudo sobre
Opportunity —desde el 2026-09-23 va sobre la persona—, las tareas por workflow y
los paquetes de prueba. Lo que queda abierto no bloquea; conviene tenerlo
escrito.

**~~El instalador crea, no actualiza.~~** Resuelto: **Reinstall** borra los
workflows del prefijo y los recrea desde el catálogo, conservando la bandeja y
las plantillas elegidas. Lo que se pierde es el historial de ejecuciones y las
ediciones del dueño; el camino de «versión nueva»
(`createDraftFromWorkflowVersion`) que conservaría el historial sigue sin
valer lo que cuesta.

**Ventana de 24 h en texto libre.** La bandeja ya no deja responder con la
ventana cerrada. El composer la calcula también con el hilo, porque el espejo
no se entera de cuándo caduca (`ui/reply-window.ts`). El servidor le pregunta
`can_reply` a Chatwoot antes de cada respuesta (`sendMessage`). Y en WhatsApp lo
único que se puede mandar son las plantillas del `/` (`chat-send-template`).
Siguen sin freno tres cosas:
- el paso «Send chat message», cuyo fallo solo se ve después en el espejo
  (`deliveryStatus = FAILED`);
- las macros que mandan un mensaje;
- la pestaña «Adjuntar» del panel.

Un `ensureReplyWindow` común para las tres sería el siguiente paso.

**El formulario del paso no cambia según la plantilla.** Techo de la
plataforma (`WorkflowEditActionCodeFields.tsx` es estático). El rodeo son seis
variables que la app rellena por **nombre** (`customer_name`, `monto`,
`paid_until`…) y, si el nombre no dice nada, por posición; la ficha de la
plantilla muestra sus variables. Issue upstream redactable en `upstream/`.

**Alta del cliente desde la bandeja del chat — resuelto el 2026-09-24** (plan de
mejoras, PR12): la cabecera del hilo lleva un botón que abre, en el panel lateral,
el panel «Cliente» de Subscriptions con la persona de la conversación, o su «New
customer» con la conversación cuando no hay persona enlazada (empieza buscando, y la
persona se crea en People si no está). Al lado, un chip con la etapa del cliente.
Sin Subscriptions no sale nada. Lo que sigue es la historia:

«New customer» ya es un
formulario de la app (P3 del plan de layout y roles, `docs/layout-y-roles.md`)
y sale en el menú de comandos de la bandeja, pero ahí se abre sin persona: la
bandeja es una página propia y no le pasa a Twenty la conversación abierta, así
que el agente la busca. Abierto desde la ficha de la conversación, o «New
subscription» desde la Person, empieza con esa persona. En la prueba del
2026-09-11, ⌘K no abrió el menú dentro de la bandeja; el botón «⋯» de arriba sí.
Seguimiento: un botón en el panel de la bandeja que abra el formulario con la
persona de la conversación. Lo que sí llega solo desde la bandeja es el embudo:
la conversación abre el lead y las etiquetas `cotizado` / `prueba` / `perdido`
lo mueven.

**~~Toast «Invalid workflow operation» al enviar un formulario.~~** Ya no
aplica: los formularios son componentes de la app, no workflows con un paso
`FORM`. Era una carrera de Twenty: el front guardaba los valores del formulario
en el run cuando la acción ya había terminado, y el servidor lo rechazaba
(«Cannot update steps of a completed or failed workflow run»).

**Hook post-instalación.** Sigue sin correr en apps `LOCAL`, así que semillas e
instalador van por botón. El instalador lo seguiría exigiendo aunque corriera:
necesita una persona con sesión.

**Ajustes que siguen siendo a mano.** Desactivar Company y sus campos, y
Opportunity cuando el embudo ya está en la persona; desactivar el workflow
sembrado «Create company when adding a new person»; quitar de las fichas los
widgets «Company» y «Opportunities». El manifiesto no puede desactivar objetos
ni campos estándar ni tocar workflows sembrados; la lista está en el runbook
(§1).

**Los campos nuevos de un objeto existente caen al final.** Twenty les crea
solo su view field (grupo «System», última columna) y el `defineViewField`
del manifiesto se rechaza como duplicado. Install/Reinstall los recolocan por
la API de metadatos; si el dueño los reordena a mano, el siguiente Reinstall
los vuelve a poner. Un `apply` limpio no tiene el problema.

**Leads desde el chat sin dueño.** Resuelto de otra forma el 2026-09-26 (#312):
ningún cliente tiene responsable. El lead es del equipo de su plataforma, y sus
tareas salen sin asignar en «Tareas del equipo» del Inicio de cada agente de esa
plataforma, donde uno la toma. Se fueron el campo `customerOwner`, la vista
«Without an owner» y el workflow «Conversation owner becomes customer owner».

**Lo que no se traduce.** Opciones de SELECT (incluidas las etapas del
embudo), descripciones de logic functions, etiquetas de acciones de workflow,
etiquetas de variables y nombres de los workflows instalados no están en el
registro de traducción de Twenty (tampoco en 2.41). Se quedan en inglés a
propósito. El catálogo `es-ES` cubre todo lo demás: `yarn translations:extract`
saca los textos nuevos, y se rellenan antes de fusionar. En los Ajustes y en el
Inicio, los workflows se nombran por su clave y salen traducidos
(`src/ui/automation-names.ts`).

**~~Chat sigue en español, Subscriptions en inglés.~~** Resuelto: las dos
apps tienen el inglés como fuente y un catálogo `es-ES` con tuteo (#236, #237).
Los errores que ve un agente llegan con un código y la interfaz los dice en su
idioma (#194, #264). Los datos que escribe Subscriptions —títulos de tareas,
nombres de paquetes— van en español.

**Lo que el editor de workflows no sabe mostrar (2026-09-11).** Los 21
workflows corrían bien, pero abiertos en el editor enseñaban 21 chips «Not
Found», un filtro en blanco, cuatro valores de condición vacíos y nueve
«Select a Company». Casi todo era del instalador y está corregido (runbook,
«Trampas encontradas»). Quedan dos techos de Twenty 2.39.1, rodeados y
escritos:

- *Twenty se traga los `items` de un array declarado.*
  `input-schema-to-output-schema.ts` guarda «es un array» y nada más, así que
  un bucle sobre la lista de una acción no tiene campos. Primero se rodeó con
  una fila de muestra guardada en el paso (el servidor infiere el
  `currentItem` de ella, `infer-array-item-schema.ts`), pero el elemento
  quedaba rotulado con sus claves («subscriptionId»). Ahora los bucles
  recorren un *Search Records* nativo sobre los `subscriptionIds` que devuelve
  la acción: el editor conoce el objeto y el chip dice «Subscription». La
  muestra se retiró. Issue upstream redactable: que el conversor conserve
  `items`.
- *Un disparador de actualización no ofrece `before`.* El editor solo genera
  `properties.after.*`, así que la segunda condición de «Welcome new customer»
  (`before.customerStatus` = LEAD) se ve como «Select a field» aunque
  funciona. Se deja así a propósito: sustituirla por una condición visible
  cambiaba casos límite (un paso a mano de LEAD a ACTIVE ya no daba la
  bienvenida).

`validate:definitions` comprueba que cada variable del catálogo resuelve con
las reglas del editor; esa condición es su única excepción declarada.

**Subscriptions copia un UID de chat-app.** `CHAT_CONVERSATION_OBJECT`
(`apps/subscriptions-app/src/constants/universal-identifiers.ts`) repite el
`universalIdentifier` de `chatConversation` para que la entrada
`conversation` de `funnel-open-lead` y `funnel-sync-labels` se vea como
registro. Nada lo valida: si chat-app lo cambiara, según el código del editor
(`WorkflowEditActionCodeFieldLeaf.tsx`) la entrada volvería a pintarse como
texto, y la acción recibiría el mismo id.

Comparar las ejecuciones de antes y de después destapó además un fallo del
instalador que no era de vista: en los dos bucles solo el primer paso quedaba
dentro del bucle, y «Open the renewal opportunity» fallaba siempre con
«subscription is required». Corregido (`loopConnection`): desde entonces el
recordatorio sí abre la tarjeta de renovación (runbook, «Trampas
encontradas»).
