# Plan — los 23 issues abiertos, mirados contra el código

> **Por qué existe este documento.** Los issues se escribieron entre el
> 2026-09-08 y el 2026-09-11. Después se fusionaron los PRs #78–#98 —las
> plantillas de Twilio, el layout y los roles, y las cuatro fases del plan de
> front— y **ninguno de los 23 se volvió a mirar contra el código**. Varios
> describen ficheros que ya no existen. Empezar a trabajar por la lista sin
> revisarla es la forma más cara de rehacer trabajo hecho.

Revisado el 2026-09-12 sobre `8c4dd39`. Lo que va aquí es lo que **se leyó en el
código o se midió en la instancia local**; lo que es deducción va marcado.

## Estado, al 2026-09-16

| Tanda | Qué | Estado |
|---|---|---|
| 0 · Poner los issues al día | este documento y los comentarios en GitHub | **hecha**: comentarios en 12 issues, #16 y #11 cerrados |
| 1 · Fallos silenciosos | #84, #82, #34, #33 + #63, #76 | **hecha**: #101 (#84), #102 (#76), #103 (#82), #104 (#34), #105 (#33) y #114 (contactos de #63), fusionados y con los issues cerrados |
| 2 · CI, infra y runbooks | #38, #25, #24, #67 (+ decidir #26) | **hecha**: #106 (#38), #107 (#25), #108 (#67) y #109 (#24, con el antes y el después medidos en el issue). #26, decidido: CI aprovisiona con el script de producción |
| 3 · Que un fallo se vea, y las decisiones | #28, #45 + #11, #42 | **hecha**: #28 en #117. #45, decidido y cerrado: el receptor sigue síncrono. #42, decidido: se rechaza el workspace sin aprovisionar, y la URL por workspace y la salida de `/s/` se aplazan hasta que hagan falta |
| 4 · Huecos de la bandeja | #12, #13, #8 | **hecha**: #121 y #122 (#12), #124–#127 (#13) y #128 (#8, cerrado). #12 sigue abierto solo por el contador de no leídos, que depende de Twenty; #13 sigue como inventario de lo que se añadió después |
| 5 · `status` de TEXT a SELECT | #72 | **hecha** el 2026-09-16: nativo, sin conservar datos; ver [`migracion-estado.md`](migracion-estado.md) |
| En paralelo · Railway | #73, #76 (a mano), #64, y desplegar lo fusionado | **desplegado** el 2026-09-16: las dos apps desde `718d5ba` y los workflows reinstalados sin avisos. #76 ya no pide pasos a mano: lo resolvió #102. Quedan #73 y #64, tuyos |

Salieron dos nuevos al verificar en vivo, ya arreglados y cerrados: **#100** (los
pasos de aviso al cliente quedaban en verde aunque no enviaran nada; #112) y
**#111** (un barrido sin cambios reescribía bandejas, conversaciones y contactos;
#113). Y una regla nueva, en [`CLAUDE.md`](../CLAUDE.md) desde #115: ninguna prueba
lleva un número de teléfono.

**#77** también está cerrado. En Twilio Monitor se vio que ningún cliente recibió una
plantilla con los valores de ejemplo: solo les llegaron a personas de prueba.

Al desplegar en Railway salió **#132**: el semáforo de SLA de una conversación no se
limpiaba cuando se resolvía. Se arregló en #134, desplegado el 2026-09-17.

El orden no es por gusto: primero lo que **pierde datos o falla sin avisar**, que
es la clase de fallo que este proyecto ya pagó caro —
[`evaluacion-2026-09-08.md`](evaluacion-2026-09-08.md) §4: *«los tres fallos más
caros no daban error»*.

## El reparto, en tres números

De los 23 abiertos: **13 siguen enteros**, **8 están medio resueltos** —uno de
ellos, #38, es un fichero de una línea— y **2 se pueden cerrar hoy**.

### Siguen enteros

| # | Qué queda | Evidencia |
|---|---|---|
| **84** · pago creado en la lista | Todo, y **peor de lo que decía el issue**: cuando `apply-payment` falla pone `isTrial:false`, y el único filtro del aviso es `isTrial IS false`, así que el paso de notificar **sí corre**, con nombre, servicio e importe en blanco | `apps/subscriptions-app/src/logic-functions/handlers/automations/catalog.ts:361-364,383-385`; `handlers/apply-payment.ts:63-64,83,97,175-189` |
| **82** · respuestas rápidas | Todo, las dos mitades | `apps/chat-app/src/logic-functions/handlers/chatwoot/canned.ts:74-78,194,200,238-239` |
| **34** · vista previa del adjunto | Todo, con la causa ya localizada: la sonda nuestra manda `message_updated` sin `attachments` | `tests/contract/run.mjs:721-757`; `handlers/chatwoot-webhook/preview.ts:108`; `mirror-conversation.ts:324-336` |
| **33** · conversaciones fantasma | Todo. El patrón correcto ya existe para bandejas y falta copiarlo | `handlers/chatwoot/reconcile.ts:159-176` (apaga, no borra) frente a `backfill.ts:357-465` (solo repone) |
| **76** · inbox sin colaboradores | Todo, intacto | `chatwoot-manage-inbox.logic-function.ts:286-316` no toca `inbox_members`; `identity.ts:78-109` es el único sitio que lo hace, una vez por miembro |
| **73** · Telegram 401 | Todo. **Reproducido hoy**: en local, todo lo saliente de Telegram desde el 2026-09-10 11:29 UTC está en `status = 3`; el último intento es del 11/09 13:32 | `chatwoot_production.messages`, inbox 4 |
| **67** · desinstalar | Todo: el runbook sigue sin `-y` y sigue diciendo que Twenty borra los registros enlazados; el instalador no limpia dashboards huérfanos | `docs/runbooks/subscriptions.md:65,218-219`; `handlers/automations/dashboards.ts` (solo lee y crea) |
| **28** · nadie mira el chivato | Todo: nada lee los contadores del barrido | `backfill.ts:292-300` los devuelve; `notifyOnce` (`handlers/chatwoot/notify.ts:58`) solo lo llaman el SLA y `mirror-conversation` |
| **26** · cuenta de CI | Todo, y sigue sin haber ruta HTTP de aprovisionamiento | `.github/workflows/ci.yml:136-142`; `provision-workspace.logic-function.ts:153-160` es `definePostInstall…`, sin `httpRouteTriggerSettings` |
| **24** · CI sin caché | Todo: `ci.yml` no cachea nada; la caché `type=gha` solo está en `chatwoot-image.yml:109-110` | `ci.yml:48-50,93-95` (los dos `setup-node`, sin `cache`) |
| **8** · el componente grande | Todo, y **creció**: 2261 líneas, 35 `useState`, **cero** `memo` en toda la app y ningún hook extraído | `apps/chat-app/src/front-components/inbox.front-component.tsx` |
| **64** · backup de chatwoot-db | Todo; bloqueado por plan de Railway y ya documentado como paso manual | `.railway/railway.ts:250-271` (`backupSchedules` solo vive en comentarios); `docs/runbooks/railway.md:408-410` |
| **72** · `status` a SELECT | Todo. Aplazado a propósito: es el único que toca datos | `objects/chat-conversation.object.ts:109-121` sigue `FieldType.TEXT`; 23 ficheros de `apps/chat-app/src` comparan en minúsculas |

### Medio resueltos, o con la decisión ya cerrable

| # | Ya está | Queda |
|---|---|---|
| **77** · plantillas de Twilio | El arreglo (#78) **y** una sonda de contrato que corre los dos procesadores de Chatwoot: `shared/whatsapp-template.ts:110-120`, `tests/contract/run.mjs:208-252` | Solo mirar en Twilio Monitor, por SID, qué recibieron los avisos ya enviados |
| **63** · borrados de Chatwoot | — | **La decisión ya se puede cerrar con datos**: Chatwoot 4.17.1 **no emite ningún evento de borrado** (`vendor/chatwoot/app/models/webhook.rb:32-34`, `ALLOWED_WEBHOOK_EVENTS`); `contact_deleted` y `conversation_deleted` existen solo para ActionCable. Así que «suscribir eventos» está descartado y queda marcar ausencias en el barrido, igual que #33 |
| **45** · timeout del webhook | `WEBHOOK_TIMEOUT` a 30 s (`infra/chatwoot-prepare.sh:51-65`, `.railway/railway.ts:219,369`) y el receptor mide y avisa por encima de 2 s (`chatwoot-webhook.logic-function.ts:293,324-328`) | Solo la decisión de fondo: receptor persist-first. Es la misma que #11.1 |
| **42** · webhook por workspace | El receptor **sí** cruza `payload.account.id` con la cuenta del workspace (`chatwoot-webhook.logic-function.ts:96-105`), y hay sonda de `LOGIC_FUNCTION_LEGACY_ROUTE_CUTOFF` | La URL por workspace (el hook de instalación no recibe el subdominio) y cuándo salir de `/s/`. Un workspace sin aprovisionar sigue saltándose el cruce (`:93-95`) |
| **38** · versión de Node | `engines` en las dos apps (`apps/chat-app/package.json:6-11`) y el runbook ya dice 24.5 (`docs/runbooks/local.md:10`) | **Un `.nvmrc` de una línea** |
| **25** · camino rápido en CI | El job `unidad` ya corre en paralelo con oxlint y los tests unitarios de las dos apps (`ci.yml:41-82`) | Meter `validate:definitions` ahí: no necesita servidor y hoy solo corre en el job largo (`ci.yml:295-297`) |
| **12** · My Inbox | La bandeja acepta una conversación de entrada y recuerda pestaña, estado, orden, filtros y última abierta (`ui/inbox-memory.ts`, clave `chat-bandeja-v1`) | Que **abrir un aviso abra la conversación** —el mecanismo existe, falta quien escriba el id y navegue—, y `priority` y posponer en `chatNotification`, que hoy tiene siete campos y ninguno de los dos |
| **13** · inventario | Vista previa, filtros, anclado, agente y SLA en la tarjeta, cita renderizada, marcar leído al abrir y el selector de plantillas (#79) | Menú contextual de la fila, separador de no leídos, pestaña «Sin atender» y búsqueda en el contenido. Del composer: menciones `@`, emoji y vista previa de variables de respuesta rápida. Y dos que el inventario no separaba: **componer** una respuesta citando (solo se pinta, `ChatThread.tsx:481-491`) y **posponer con fecha** (el servidor acepta `snoozedUntil`; la interfaz nunca lo manda) |

### Se pueden cerrar

| # | Por qué |
|---|---|
| **16** · el panel derecho | **El panel de acciones ya no existe**: `ui/ChatActions.tsx` se borró en `7a2734a`. La ficha del CRM es el panel nativo de Twenty (`inbox.front-component.tsx:250-257,2223-2228`), «Adjuntar» es un icono del composer (`ChatComposer.tsx:954-966`) y el estado es un chip de la cabecera (`:2030-2033`). Lo único que no salió como pedía el issue es prioridad, que se edita en el grupo «Atención» de la ficha (`views/conversation-record-fields.view.ts:59`) |
| **11** · tres decisiones | Dos de las tres están resueltas **en código**: la disponibilidad ya no se declara —se quitó el selector entero (`inbox.front-component.tsx:1845-1848`)— y `signedByMember` se pinta (`:1823`). La tercera es la decisión de #45, y vive mejor allí |

## Las tandas, con detalle

### Tanda 1 · Los fallos silenciosos

Cinco PRs. El de Subscriptions va por su cuenta; los cuatro de chat se apilan en
este orden, y el orden **no** es estético:

| Orden | Rama | Cierra | Por qué ahí |
|---|---|---|---|
| aparte | `fix/pago-creado-a-mano` | #84 | Otra app, ningún fichero compartido |
| 1 | `fix/inbox-sin-colaboradores` | #76 | La pasada inversa de #33 concluye «ya no está» con el token compartido, y en Chatwoot lo que ve ese token depende de su rol y de su pertenencia a la bandeja. #76 es el PR que convierte la pertenencia en un invariante mantenido |
| 2 | `fix/respuestas-rapidas-alta-fallida` | #82 | Independiente; va antes por orden de ficheros |
| 3 | `fix/vista-previa-sin-contenido` | #34 | Toca `mirror-conversation.ts:324-336`, justo donde #33 añade lo suyo |
| 4 | `fix/conversaciones-que-ya-no-estan` | #33 (y detrás, #63) | Añade un campo al objeto, así que todo lo apilado encima necesitaría un `apply` antes de que el typecheck pase. Arriba del todo |

**1.1 · #84, el pago creado desde la lista.** Cuatro cosas, y la primera es la que
manda por la regla de no escribir a clientes:

- **El filtro del aviso.** Hoy `apply-payment` devuelve `isTrial:false` también
  cuando falla (`handlers/apply-payment.ts:71-83`) y el único gate del aviso es
  ese campo (`catalog.ts:383`): un fallo **atraviesa** el filtro y el paso de
  notificar corre con todo en blanco. El gate pasa a mirar `applied IS true`, que
  ya existe en el resultado y en el `outputSchema` y es `false` en todos los
  caminos que no son el feliz.
- **El disparador.** La duda del issue está resuelta leyendo el upstream:
  `payment.upserted` **existe y se emite en altas y en ediciones**
  (`workspace-repository.ts:82-90,1157-1188`), el listener de workflows lo
  escucha (`workflow-database-event-trigger.listener.ts:139-152`) y trata los
  `fields` vigilados igual que en `updated` (`:404-427`); Twenty mismo siembra un
  workflow sobre `person.upserted`. Así que el disparador de `payment-received`
  pasa a `payment.upserted` con los cuatro campos vigilados y cuatro condiciones
  de disparo. Dos trampas que hay que dejar escritas: el manejador de `UPSERTED`
  es el único que **no** enriquece las relaciones, así que un filtro sobre
  `after.subscription.algo` leería vacío; y en un alta los `fields` vigilados no
  frenan nada —la fila vacía también los «cambia»—, así que **quien para la fila
  vacía es el filtro, no los campos**.
- **Candado en `apply-payment`.** Reclamar primero: un `update` condicionado a
  `appliedAt IS NULL` que diga si afectó a la fila, y solo entonces extender la
  suscripción. Es lo mismo que `accrue-commission` ya hace con su índice único.
- **Que el fallo se vea.** El motor marca un paso como fallido solo si el
  ejecutor lanza; `{ok:false}` es SUCCESS. Lanzar en el envoltorio
  (`apply-payment.logic-function.ts`), no en el handler, para que la función pura
  siga probándose igual. El `skipped` legítimo sigue saliendo en verde.

> **Una sospecha que la medida descarta.** Al diseñar esto salió la duda de si
> los filtros `appliedAt IS_NOT_EMPTY` declarados como `TEXT` en
> `trial-started` y `payment-applied` llegan a dispararse alguna vez. En la
> instancia local **sí se disparan**: «Trial started» tiene 5 ejecuciones y
> «Payment moves the funnel» otras 5, las últimas del 2026-09-11 16:49, justo
> detrás de un pago. No hay issue que abrir. Para el filtro nuevo se usa
> `DATE_TIME` de todos modos, que es el tipo con la semántica correcta.

**1.2 · #82, las respuestas rápidas.** `pushCannedCreated` sale con `skipped` sin
escribir `syncError` cuando falta el texto; `reconcileCannedResponses` gana una
pasada que sube las filas vivas sin id de Chatwoot, **después** del bucle de
borrado y nunca antes: lo recién subido tiene id y no está en el listado de esta
vuelta, así que el orden contrario lo borraría. Si Chatwoot rechaza el atajo por
duplicado, adoptar el id que ya tiene en vez de dejar un error para siempre.

**1.3 · #34, la vista previa.** `previewOf` marca su caída como relleno en vez de
devolver un texto más, y `mirror-conversation` deja que el relleno **estrene** la
vista previa de un mensaje más nuevo pero no **pise** la del mismo mensaje. Y la
sonda incluye los adjuntos de verdad, que es lo que corta la corrupción de hoy.

**1.4 · #33 y #63, lo que Chatwoot ya no tiene.** El barrido gana una pasada
inversa con cuatro cautelas:

- **Guardia primero**: si el token compartido no es administrador de la cuenta,
  no hacer nada. Lo que ese token ve está filtrado por rol
  (`vendor/chatwoot/app/services/conversations/permission_filter_service.rb:11-14`),
  y sin esa comprobación la pasada podría marcar como muertas conversaciones vivas.
- **Solo un 404 marca.** Un 403, un 429, un 500 o un corte dejan la fila como
  estaba y suman al contador de fallos.
- **Confirmar de a pocas, con cursor.** El barrido hacia delante solo ve unas cien
  conversaciones; el resto se confirma por turnos, con un cursor guardado en el
  key-value, sin escribir nada en las filas que están bien.
- **Marcar, no borrar**: un campo `isLive` con su `defaultValue: true`, que la
  bandeja usa por la misma puerta que la ventana de 24 h —`reply-window.ts` con un
  motivo nuevo— para dejar el hilo legible y el composer cerrado, incluso para
  notas internas, que también irían a un 404.

**1.5 · #76, los colaboradores del inbox.** `createInbox` añade a los agentes de
la cuenta al inbox nuevo en un solo POST, sin que un fallo ahí tumbe la creación;
`reconcileInboxes` lo comprueba como red de seguridad —que es lo que cubre los
canales conectados desde el panel de Chatwoot, que nunca pasan por `createInbox`—
y el runbook de canales recoge el paso manual mientras tanto.

### Tanda 2 · Lo barato, que desatasca

| PR | Qué |
|---|---|
| `.nvmrc` | `24.5.0` en la raíz. `engines` y el runbook ya están (#38) |
| Camino rápido | `validate:definitions` al job `unidad` (#25) |
| Cachés | `cache: yarn` en los dos `setup-node` y `type=gha` para la imagen parcheada. **Medir antes y después y escribir el número en el issue** (#24) |
| Runbook de desinstalar | `app:uninstall -y`, corregir la frase de los registros enlazados y el paso provisional de borrar los dashboards huérfanos con `deleteDashboard`, que es GraphQL: el DELETE de REST da 400 (#67) |
| Dashboards huérfanos | Que *Install* y *Reinstall* hagan soft delete de los que ya no apuntan a un layout de la app (#67) |

**#26 se decide, no se hace todavía.** `chatwoot-register-account`
(`chatwoot-register-account.logic-function.ts:112-114`) **adopta** una cuenta que
ya existe, no la crea, así que no cierra el issue por sí solo. Quedan dos
salidas: nombrar la cuenta con `ci-${GITHUB_RUN_ID}` y reutilizarla, o darle ruta
HTTP al aprovisionamiento. La segunda arregla la causa y hace verificable algo
que hoy no se puede probar, y encaja mejor cuando se toque #42.

### Tanda 3 · Que un fallo se vea, y cerrar las decisiones

1. **#28**: unir lo que ya existe —los contadores del barrido y `notifyOnce`— con
   un umbral decidido con datos, no a ojo; y la otra mitad, la que la evaluación
   pedía: una bandeja activa cuyo último entrante es más viejo que X.
2. **#45 + #11**: es una sola decisión escrita en dos issues. Lo que falta no es
   código, es la medida del receptor al lado del coste de `chatWebhookEvent` + un
   disparador.
3. **#42**: el cruce de cuenta ya está. Lo que queda —URL por workspace— está
   bloqueado por el SDK, no por tiempo. Dos pasos posibles sin esperar a upstream:
   aceptar una plantilla de URL y cerrar el hueco del workspace sin aprovisionar.

### Tanda 4 · Los huecos de la bandeja

Por lo que cambia el día de un agente, y **hecha** el 2026-09-16, probada en `tcs`:

| PR | Qué |
|---|---|
| #121 | Abrir un aviso abre su conversación en la bandeja (#12) |
| #122 | Posponer avisos, y «Siguiente aviso» en la bandeja (#12) |
| #124 | Posponer conversaciones con fecha, con la aritmética exacta de Chatwoot (#13) |
| #125 | Marcar como no leída, y el separador de «sin leer» en el hilo (#13) |
| #126 | Menú «⋯» en cada fila, con lo del menú contextual de Chatwoot (#13) |
| #127 | «Sin atender» en el selector de estado, y buscar dentro de los mensajes (#13) |
| #128 | #8: medido —una tecla cuesta ~7 ms en el worker, no hace falta `memo`— y extraídos el latido, los pendientes y los *holds* |

Lo que salió distinto de lo previsto, y por qué:

- **`priority` en los avisos se quitó de #12.** My Inbox de Chatwoot 4.17.1 solo ordena por
  más nuevos o más viejos; no había nada que igualar.
- **El menú de la fila se abre con un botón, no con el clic derecho.** El sandbox reenvía
  `contextmenu` sin `preventDefault`, y saldría también el menú del navegador.
- **«Sin atender» no es una pestaña.** Con la ficha abierta no caben cuatro; en el selector
  de estado, además, se combina con «Mías».
- **Lo aprendido del sandbox** (medir elementos, `position: fixed` dentro del contenedor)
  está en [`front-sonda-componentes.md`](front-sonda-componentes.md) §7.

### Tanda 5 · #72

**Hecha** el 2026-09-16. Como no había datos que conservar, ni en local ni en
Railway, no se siguió la secuencia de dos applies: el campo de texto se borró y
el SELECT nació en el mismo apply, con los valores en MAYÚSCULAS, que es lo que
Twenty exige. Detalle y despliegue en [`migracion-estado.md`](migracion-estado.md).

### En paralelo · Railway

| Qué | Lo que hace falta |
|---|---|
| #73 · Telegram | Validar el token del bot con `getMe`, poner el vigente en el canal y volver a registrar el webhook. Después, repetir la nota de voz de punta a punta |
| #76 · Colaboradores | Hasta que salga el arreglo, paso obligatorio tras conectar un canal: Settings → Inboxes → *Collaborators* |
| #64 · Backup | Decidir entre subir de plan o un `pg_dump` por Cron a uno de los buckets, que no depende del plan y da un dump lógico de verdad |
| Despliegue | Todo lo fusionado desde la fase 1 del plan de front solo está aplicado en `tcs` |

## Cómo se verifica cada PR

1. `yarn lint && yarn test` en la app que toque.
2. `yarn twenty -r tcs apply`. **Los worktrees comparten `tcs`**: un apply desde
   otra rama pisa lo aplicado.
3. Las sondas de contrato con `TWENTY_API_KEY`; sin la clave se saltan en
   silencio las que la necesitan.
4. Lo que toca la interfaz, mirado en el navegador, en tema oscuro.
5. Lo que toca workflows, por la interfaz **y** por las ejecuciones: la línea base
   antes de *Reinstall*, los nodos y los runs después. En producción, reinstalar
   con la bandeja y las dos plantillas en «none», y comprobar que no queda ningún
   paso `chat-notify-*`.

### Dos medidas de hoy que sirven de antes/después

- **#33**: el espejo tiene `displayId 1` y Chatwoot no (tiene 2, 4, 5, 6 y 7).
  Después del arreglo esa fila debe quedar marcada, y la bandeja abrirla sin
  composer.
- **#34**: la conversación 2 tiene ahora mismo `lastMessagePreview = 'Sin
  contenido'`, y su último mensaje real es el 73, que solo lleva un adjunto de
  audio. Después del arreglo, ni la suite de sondas completa debe volver a
  degradarla.
