# Esquema de contexto — Twenty × Chatwoot

> Archivo de contexto permanente. Fuente de verdad de la estructura del proyecto.
> Investigado el 2026-09-04 contra Twenty `v2.37.0` (rama `main`) y Chatwoot `v4.17.1` (rama `develop`).
> Los pines de hoy son Twenty `v2.42.6` y Chatwoot `v4.18.0`; lo que se revisó al subir
> el segundo está en #176.

## 1. Roles de cada sistema

| Sistema | Rol | Fuente de verdad de |
|---|---|---|
| **Twenty** | CRM y shell de la aplicación (UI, auth, workspaces, permisos, objetos, vistas, workflows) | Person, Company, Opportunity, Task, Note, WorkspaceMember, timeline comercial |
| **Chatwoot** | Motor omnicanal (conexión a canales, entrega, colas, bots, reportes de soporte) | Inbox, Conversation, Message, Contact-de-canal, Agent, Label de conversación |
| **App de Twenty** (nuestra) | Traductor y aprovisionador, dentro del propio Twenty | Mapeos `workspace ↔ account`, `person ↔ contact`, tokens |

Regla de oro: **Chatwoot nunca dibuja UI dentro de Twenty; solo entrega datos.** La UI del módulo Chat se construye con el sistema de diseño de Twenty.

## 2. Estructura del repositorio (monorepo con upstreams intactos)

```
twenty-chatwoot-suite/                 # repo público (MIT en nuestro código)
├─ README.md
├─ ESQUEMA.md                          # este archivo
├─ docs/
│  ├─ plan.html                        # plan maestro
│  ├─ pendientes.md                    # el registro vivo de lo que falta
│  ├─ adr/                             # decisiones de arquitectura (ADR-0001…)
│  └─ runbooks/                        # local, canales, upgrade, rollback
├─ vendor/                             # UPSTREAMS SIN MODIFICAR (git submodules)
│  ├─ twenty/                          # pin a tag twenty/v2.42.6 (shallow)
│  └─ chatwoot/                        # pin a tag v4.18.0 (shallow, imagen -ce)
├─ patches/                            # parches versionados, aplicados en build
│  └─ 000x-*.patch                     # plano: hoy solo hay uno, de Chatwoot
├─ apps/
│  └─ chat-app/                        # Twenty App (twenty-sdk) — el módulo Chat
│     ├─ src/application-config.ts
│     ├─ src/constants/                # identificadores estables y eventos suscritos
│     ├─ src/objects/                  # los objetos espejo (conversación, mensaje, bandeja…)
│     ├─ src/indexes/                  # índices únicos sobre las claves de Chatwoot
│     ├─ src/fields/                   # campos añadidos a Person / Company
│     ├─ src/front-components/         # los dos que Twenty monta: bandeja y ajustes
│     ├─ src/ui/                       # la bandeja por dentro: lista, hilo, composer, panel
│     ├─ src/logic-functions/          # webhook, operaciones, reconciliación, IA
│     ├─ src/agents/  src/skills/      # los agentes de IA y sus herramientas
│     ├─ src/page-layouts/  src/views/ # página "Chat" + vistas de los objetos
│     ├─ src/navigation-menu-items/    # entrada "Chat" en la sidebar
│     ├─ src/command-menu-items/       # acciones ⌘K sobre conversaciones
│     ├─ src/timeline-activity-types/  # cómo se lee el historial en la ficha
│     ├─ src/default-role.ts           # rol por defecto de la app
│     └─ tests/unit/                   # la lógica pura, con `node --test`
├─ infra/
│  ├─ docker-compose.yml               # stack completo local (nueve servicios)
│  ├─ chatwoot.Dockerfile              # imagen de Chatwoot con los parches aplicados
│  ├─ scripts/                         # generación de secretos y túnel
│  └─ env/.env.example
├─ .railway/railway.ts                 # el mismo stack en Railway, declarado
├─ .dockerignore                       # recorta el contexto del build de Chatwoot
├─ tests/contract/                     # sondas contra el stack: lo que damos por cierto del upstream
├─ scripts/                            # decide si un tag de upstream es pineable
└─ .github/workflows/
   ├─ upstream-watch.yml               # detecta releases nuevos → abre PR
   ├─ chatwoot-image.yml               # publica la imagen parcheada en GHCR, por digest
   └─ ci.yml                           # unidad (segundos) + stack completo (minutos)
```

> `deploy.yml` no existe todavía, y no es un olvido: no se puede escribir sin
> saber a dónde se despliega. Con `.railway/railway.ts` ya declarado, deja de
> estar bloqueado — ver [`docs/runbooks/railway.md`](docs/runbooks/railway.md).
>
> `chatwoot-image.yml` sí existe, y publica la imagen parcheada de Chatwoot en
> GHCR. No es parte del despliegue: existe porque el `FROM` del Dockerfile va por
> tag, no por digest, y Railway se ancla a un binario concreto.

**Por qué submodules y no fork:** los upstreams quedan byte-a-byte iguales al release oficial, así que actualizar es mover el pin del submódulo. Todo lo nuestro vive fuera y se comunica por APIs públicas.

## 3. Servicios en runtime

**Seis contenedores, ninguno propio.** No hay servicio intermedio: todo nuestro
código corre dentro de Twenty como logic functions de la app. Un servicio aparte
solo habría añadido una API key de Twenty que crear, rotar y custodiar. Ver §12.


| Servicio | Imagen / origen | Notas |
|---|---|---|
| `twenty-server` | `twentycrm/twenty:<tag>` | UI + GraphQL/REST y, en el mismo proceso de Node, el worker de colas (`--require ./dist/queue-worker/queue-worker`): crones, workflows, disparadores. `LOGIC_FUNCTION_TYPE=LOCAL` para ejecutar las funciones del app |
| `twenty-db` | `postgres:16` | Postgres ≥15 obligatorio desde v2.34 |
| `twenty-redis` | `redis` | `--maxmemory-policy noeviction` |
| `chatwoot-rails` | `chatwoot/chatwoot:<tag>-ce` | web y, dentro del mismo proceso, Sidekiq: jobs, envío de mensajes, webhooks (`infra/chatwoot-puma.rb`). La imagen `-ce` ya viene sin `enterprise/`; `DISABLE_ENTERPRISE=true` queda como red de seguridad |
| `chatwoot-prepare` | idem | job de un solo uso: corre las migraciones, limpia la bandera de onboarding, sube `WEBHOOK_TIMEOUT` a 30 s si sigue en el valor por defecto, y sale. Chatwoot no corre migraciones al arrancar, y con 5 s de timeout y sin reintento cualquier evento que pille a Twenty ocupado se pierde (#45) |
| `chatwoot-db` | `pgvector/pgvector:pg16` | |
| `chatwoot-redis` | `redis:alpine` | también ActionCable |

### Lo mismo en Railway

La topología no es la misma, y las diferencias no son de gusto. Están declaradas
en [`.railway/railway.ts`](.railway/railway.ts) y razonadas en
[`docs/runbooks/railway.md`](docs/runbooks/railway.md); en corto:

| Del compose | En Railway | Por qué |
|---|---|---|
| `twenty-storage` y `chatwoot-storage`, volúmenes compartidos | dos **buckets** S3 | en Railway un volumen pertenece a un solo servicio. Y para Twenty no es opcional: el **código** de las logic functions vive en el file storage, así que el worker lo baja en cada ejecución de cron |
| `chatwoot-prepare`, job de un solo uso | **pre-deploy** de `chatwoot-rails` | Railway no tiene `service_completed_successfully`, pero el pre-deploy bloquea el despliegue si falla, que es la semántica que hacía falta |
| `network_mode: service:twenty-server` | desaparece | con dominio público, `SERVER_URL` vale lo mismo en servidor y worker. Ya lo anticipaba el comentario del compose |
| `SAFE_FETCH_ALLOW_PRIVATE_NETWORK=true` | `false` | existía solo porque el webhook iba a un nombre de la red de Docker |
| imagen de Chatwoot construida en el `up` | publicada en GHCR, anclada por digest | son dos servicios y tienen que correr el mismo binario |
| `postgres:16` para Twenty | Postgres gestionado de Railway, **PG 18** | el motor del CLI no honra una imagen propia en `database()`: planifica `postgres:16` y pisaría la plantilla gestionada. Divergencia conocida con CI, que va por 16 |
| `pgvector/pgvector:pg16` | igual, pero como servicio con volumen explícito | el helper `database()` compila **sin punto de montaje** con imagen propia, y una base sin volumen pierde todo en el primer redespliegue sin dar un error |

## 4. Multi-tenancy: un Chatwoot por workspace

Una sola instancia de Chatwoot, **una `Account` de Chatwoot por cada `Workspace` de Twenty**.

```
Twenty Workspace  ──1:1──▶  Chatwoot Account
Twenty WorkspaceMember ──1:1──▶ Chatwoot User (+ AccountUser con rol)
```

Lo hace el **hook post-instalación de la app** (`provision-workspace`) cuando la
app se instala desde un paquete: crea su cuenta, su agente y el webhook de vuelta.
Mientras se sincronice con `yarn twenty apply` queda registrada como LOCAL y el
hook no corre (`docs/pendientes.md`); el alta la hace
`infra/scripts/provision-workspace.py`, con los mismos cinco pasos, y CI la
ejecuta en cada PR (#26). **Un workspace sin aprovisionar rechaza los webhooks**
(#42): no tiene cuenta con la que cruzar el evento.

> **La URL del webhook de vuelta es una sola para toda la instancia, y eso no
> cumple la promesa en multi-workspace.** `provision-workspace` registra en cada
> cuenta la URL de `CHATWOOT_WEBHOOK_URL`, que es una variable del registro de
> la app. Con un solo workspace da igual. Con `IS_MULTIWORKSPACE_ENABLED`,
> Twenty resuelve el workspace de una ruta sin autenticación **por el
> subdominio del host**, así que una URL única enviaría los eventos de todas
> las cuentas al workspace que case con ese host. El receptor rechaza los de
> una cuenta que no es la suya (comprueba `account.id` contra el
> `chatwoot.accountId` del workspace, #48), o sea que no se espeja nada ajeno;
> pero los eventos de los demás workspaces se pierden. La URL tiene que
> derivarse por workspace —subdominio + ruta— y el hook de instalación no
> recibe el subdominio (`InstallPayload` trae solo las versiones).
>
> **Decidido en #42: se aplaza hasta que haya multi-workspace de verdad.**
> Producción es de un solo workspace (`IS_MULTIWORKSPACE_ENABLED` apagado), y el
> cruce de cuenta ya impide espejar nada ajeno. Se retoma el día que se active ese
> modo.
>
> Las rutas `/s/…` son **legacy** en Twenty v2.39.1, pero el aviso que había
> aquí estaba sobredimensionado y conviene dejarlo en su tamaño:
> `LOGIC_FUNCTION_LEGACY_ROUTE_CUTOFF` es una variable **de nuestra instancia**,
> no un interruptor que upstream accione a distancia. Su propia descripción lo
> dice —*«Only enforced when `PUBLIC_DOMAIN_URL` is set; leave empty to keep
> serving every function on `/s/` (default for self-hosting)»*,
> `config-variables.ts:1541`— y el código coincide:
> `assertLegacyRouteIsServableOrThrow` sale sin hacer nada si está vacía o si no
> hay URL pública de función, y solo afecta a funciones creadas en o después de
> esa fecha.
>
> O sea: en self-hosted no nos toca. Es un riesgo de Twenty Cloud. La sonda de
> contrato sigue valiendo como aviso de que un release cambie ese default, que
> es el único escenario que nos alcanzaría. Salir de `/s/` se retoma entonces, o
> si algún día configuramos `PUBLIC_DOMAIN_URL` (#42).

> **Todavía no ha corrido nunca, y no puede.** Twenty salta la ruta de
> instalación —y con ella los hooks— cuando la app está registrada como `LOCAL`,
> que es como la sincroniza `yarn twenty apply`. Correrá cuando se instale desde
> npm o un tarball. El aprovisionamiento del workspace actual se hizo a mano con
> scripts. Detalle en [docs/pendientes.md](docs/pendientes.md).
>
> Probar dos workspaces en paralelo tampoco se puede en local: exige
> `IS_MULTIWORKSPACE_ENABLED`, y ese modo hace que Twenty resuelva el workspace
> por el subdominio, con lo que `localhost` y el túnel dejan de apuntar a
> ninguno. Hace falta un dominio estable con comodín.

API usada (Chatwoot Platform API, requiere `platform_app` + token creado en super admin):

| Acción | Endpoint |
|---|---|
| Crear cuenta del workspace | `POST /platform/api/v1/accounts` |
| Crear usuario agente | `POST /platform/api/v1/users` |
| Vincular usuario ↔ cuenta | `POST /platform/api/v1/accounts/{id}/account_users` |
| Login SSO sin contraseña | `GET /platform/api/v1/users/{id}/login` → devuelve URL mágica |
| Token de API del usuario | `POST /platform/api/v1/users/{id}/token` |

### Dónde vive cada credencial

| Qué | Dónde | Visible en la interfaz |
|---|---|---|
| `CHATWOOT_BASE_URL`, `CHATWOOT_PLATFORM_APP_TOKEN`, `CHATWOOT_WEBHOOK_URL`, `OPS_SHARED_SECRET` | variables del **registro de la aplicación** (Apps → Developer → Chat → Config). Instancia entera, cifradas en reposo con `ENCRYPTION_KEY` | sí, ofuscadas |
| `chatwoot.accountId`, `chatwoot.agentToken`, `chatwoot.account.<id>.webhookSecret` | **key-value store de la app**, scope workspace → tabla `core."keyValuePair"` de la base de Twenty, `type = APPLICATION_VARIABLE` | **no**, solo lo leen las logic functions |
| Copias para Docker | `infra/.env`, fuera de git | — |

## 5. Mapeo de datos

| Chatwoot | Twenty | Dirección | Clave de correlación |
|---|---|---|---|
| `Account` | `Workspace` | Twenty → CW (provisioning) | kv `chatwoot_account_id` |
| `User` / `AccountUser` | `WorkspaceMember` | Twenty → CW | `custom_attributes.twenty_member_id` |
| `Contact` | `Person` (y `Company` por dominio) | bidireccional | `contact.custom_attributes.twenty_person_id` + `ChatContactLink` |
| `Inbox` | objeto `ChatInbox` (espejo) | CW → Twenty | `inbox.id` |
| `Conversation` | objeto `ChatConversation` (espejo) | CW → Twenty | `conversation.id` |
| `Message` | objeto `ChatMessage` (espejo, últimos N) | CW → Twenty | `message.id` |
| `Label` | `ChatConversation.labels` | CW → Twenty | nombre |

**Las etiquetas de una conversación se ponen con el selector** (desde el 2026-09-24):
el menú «⋯» de la bandeja y el botón «Etiquetas» de la ficha, que solo ofrecen las del
catálogo (`chatLabel`, con su color, para qué son y lo que otra app hace con ellas), las
sugeridas por la IA primero. El campo `labels` de la ficha ya no se edita a mano: una
errata creaba una etiqueta nueva en Chatwoot.

**Dos campos del espejo no vienen de Chatwoot** (2026-09-24), y el barrido no los toca:
`chatInbox.brand`, la marca para la que atiende la bandeja, escrita a mano en Channels
(Subscriptions la lee para darle plataforma a un cliente nuevo), y `chatLabel.automation`,
lo que otra app hace con la etiqueta, escrito por esa app. Son texto y no relaciones:
ningún manifiesto depende del otro.

**Espejo parcial, no réplica total:** en Twenty viven la conversación y sus mensajes recientes (para timeline, vistas, filtros y reportes). El hilo completo y los adjuntos se piden a Chatwoot bajo demanda vía logic function. Los ficheros que el agente manda al cliente van al revés: se sueltan en la pestaña «Adjuntos» de la conversación, son `attachment` de Twenty con dos campos de la app (`chatDeliveryStatus`, `chatDeliveryError`), y `chat-send-attachments` los lleva a Chatwoot (2026-09-26).

**Las claves de correlación llevan índice único** (`src/indexes/`, desde el
2026-09-09). Todo el espejo es «buscar por id de Chatwoot y crear si no está», y
los webhooks llegan en paralelo: sin el índice, `conversation_created` y
`message_created` de una conversación nueva creaban dos filas (#44). Con él, la
segunda inserción falla y `mirror-*` la convierte en una relectura.

**Lo borrado en el CRM se respeta.** Twenty crea el índice de una app sin
cláusula `WHERE`, así que cubre también las filas borradas en suave; y el espejo
las busca incluyéndolas: si la fila está borrada, no se actualiza ni se recrea
(#29). Un mensaje o una conversación que alguien quitó a mano de Twenty no
vuelve aunque Chatwoot lo mande otra vez. Es una decisión, no un límite: la
alternativa —resucitar— habría hecho imposible borrar nada del espejo. Vale
también para los catálogos —bandeja, contacto, equipo, etiqueta—: una bandeja
borrada en el CRM no se recrea, y las conversaciones que lleguen por ella se
quedan sin enlace (la interfaz cae entonces al canal crudo). Y todos los
`create` del espejo, catálogos incluidos, releen si chocan con el índice único
porque otro evento se adelantó (#44); un `create` que no lo haga tumba el
webhook entero en la carrera que el índice existe para cerrar.

## 6. Camino de un mensaje entrante

```
WhatsApp/IG/FB/… → Chatwoot (canal) → webhook `message_created`
   → logic function de la app (ruta HTTP, firma HMAC verificada)
   → upsert ChatConversation + ChatMessage en el workspace correcto
   → match/creación de Person, enlace a Company/Opportunity
   → UI del módulo Chat lo ve en el siguiente poll (3–5 s)
```

Salida: composer → logic function `chatwoot-request` → `POST /api/v1/accounts/{id}/conversations/{id}/messages`
**con el token del agente del workspace** (no un token global), para que la
autoría en Chatwoot sea real.

El proxy expone **operaciones cerradas** (`listMessages`, `sendMessage`,
`toggleStatus`), no una lista blanca de rutas: una lista blanca deja que el
navegador componga peticiones que nunca previmos.

## 7. Estado de licencias (crítico)

| Elemento | Licencia | Consecuencia |
|---|---|---|
| Twenty (general) | AGPL-3.0 + excepción de aplicaciones | Una app hecha con `twenty-sdk` **no** queda contaminada por AGPL → nuestro módulo puede ser MIT |
| `twenty-ui`, `twenty-sdk`, `twenty-shared`, `twenty-client-sdk` | MIT | reutilizables libremente |
| Ficheros Twenty con `/* @license Enterprise */` | comercial | requieren enterprise key (SSO SAML/OIDC, proveedores de IA propios >25 usuarios) |
| Chatwoot fuera de `enterprise/` | MIT | esto es la Community Edition |
| Chatwoot `enterprise/**` | comercial | **Voice, Captain (IA), SLA, custom roles, audit logs, SAML** quedan fuera de CE |

## 8. Canales — estado real en CE

| Canal | Implementación | CE | Requisitos |
|---|---|---|---|
| WhatsApp | `Channel::Whatsapp` (`whatsapp_cloud` = Meta Cloud API, `default` = 360dialog) o `Channel::TwilioSms` con `medium: whatsapp` | ✅ | Meta Business verificado o cuenta Twilio/360dialog |
| Instagram | `Channel::Instagram` (Instagram Login API) | ✅ | App de Meta + cuenta profesional |
| Facebook | `Channel::FacebookPage` | ✅ | App de Meta + página |
| Email | `Channel::Email` (IMAP/SMTP, forwarding, OAuth Google/Microsoft) | ✅ | buzón compartido |
| Telegram | `Channel::Telegram` | ✅ | bot token |
| TikTok | `Channel::Tiktok` (feature `channel_tiktok` activa) | ✅ | TikTok Business |
| LINE | `Channel::Line` | ✅ | LINE Official Account |
| SMS | `Channel::TwilioSms` (`medium: sms`) o `Channel::Sms` (Bandwidth) | ✅ | Twilio o Bandwidth |
| Voz | `enterprise/app/services/voice/**` sobre Twilio Voice, flag `channel_voice` (premium) | ❌ **descartado** | decisión de producto cerrada; el código es enterprise, y además no se construye alternativa |
| Web widget | `Channel::WebWidget` | ✅ | — |
| API genérica | `Channel::Api` | ✅ | para canales propios |

## 9. Actualizaciones

- Ambos upstreams se siguen por **tags de release**, nunca por rama.
- **La versión del SDK no es la de la plataforma** (corregido el 2026-09-08; antes aquí
  había una "regla del triplete" que exigía `twenty-sdk@X.Y.Z` con el número exacto de la
  plataforma, y era falsa). Upstream no sube el SDK en cada patch: `twenty/v2.37.5` declara
  `twenty-sdk` 2.37.0, y en npm solo hay 2.37.0, 2.38.0 y 2.39.0. La versión del SDK es **la
  que el propio tag declara** en `packages/twenty-sdk/package.json`; un pin se bloquea solo
  si falta la imagen o si esa versión no está publicada. Lo aplica
  `scripts/contrato-upstream.mjs`, que además diffea las superficies de contrato, y
  `upstream-watch` llama al mismo script.
- **Corriendo hoy: plataforma v2.41.0 con el SDK en 2.41.0** (desde el 2026-09-17). Esta vez
  coinciden porque es un `.0`; en un patch vuelven a ser distintos, y es lo normal: el SDK se
  publica por línea de minor y los patches de plataforma reusan el mismo. Antes estuvieron
  v2.39.1 con SDK 2.39.0 y v2.37.5 con SDK 2.37.0, los dos probados.
- **Al cambiar de versión de SDK hay que regenerar el cliente** (`yarn twenty
  dev:generate-client`): `yarn install` pisa `twenty-client-sdk` con el paquete de npm, cuyo
  esquema generado es genérico, y el typecheck se cae con errores que parecen nuestros
  (`has no exported member 'ChatMessageDeliveryStatusEnum'`). El bueno lo genera el servidor
  contra nuestro workspace.
- **El gate real es `engines.twenty`**, un rango semver que la app declara (`>=2.37.0
  <2.38.0`) y que viaja al manifest como `requiredServerVersionRange`. El servidor lo
  contrasta contra su versión de upgrade completada y rechaza la sincronización si no
  encaja. Ampliarlo a un minor nuevo es manual a propósito: el manifest cruza el cable como
  JSON opaco, sin versión de formato ni validación, así que nada automático detecta un campo
  renombrado.
- Twenty soporta upgrades cross-version desde v1.23 y corre migraciones al arrancar.
- Chatwoot exige correr migraciones (`rails db:chatwoot_prepare`) al subir de versión.
- CI semanal (`.github/workflows/upstream-watch.yml`) compara el tag pineado con el último
  release y abre un PR moviendo el pin; si falta el SDK en npm, abre un issue en vez del PR.
- Contrato de integración testeado en CI contra el nuevo tag antes de mergear.

## 10. Decisiones tomadas (2026-09-04)

- **Voz: descartada definitivamente** (v1 y futuras). No se compra licencia enterprise de Chatwoot ni se construye alternativa propia. Si algún día entra, será una decisión nueva con su propio plan.
- **X (Twitter): eliminado del alcance.** El código existe en Chatwoot pero depende del acceso de pago a la Account Activity API de X. Si alguna vez hace falta, entra por `Channel::Api`.
- **El panel propio de Chatwoot queda accesible solo a administradores**, vía SSO (`GET /platform/api/v1/users/{id}/login`) y siempre con enlace directo a la pantalla de ajustes concreta, nunca a la bandeja de conversaciones. Se usa para: conectar canales, administrar el equipo de soporte, reportes de soporte, campañas y Help Center. Riesgo asociado: "las dos puertas" — si los agentes trabajan en la bandeja de Chatwoot, el CRM deja de ver las conversaciones.
- **UI: app de Twenty (twenty-sdk), con fork aditivo de `twenty-front` como plan B**, decidido por el spike medido de F0. Todo lo que no es UI se escribe igual en ambos escenarios.
- **Dos perfiles por igual: vendedor y agente de soporte.** Dos superficies sobre los mismos datos:
  - vendedor → pestaña "Conversaciones" en `Person` / `Company` (`definePageLayoutTab`)
  - agente → página "Bandeja" a pantalla completa desde la sidebar (`NavigationMenuItemType.PAGE_LAYOUT` + widget `FRONT_COMPONENT` con `heightBehavior: 'TAB_VIEWPORT'` en una pestaña `VERTICAL_LIST`; hasta Twenty 2.40 era `CANVAS`, deprecado en 2.41, #141)
  El listón técnico lo pone el agente de soporte: atajos de teclado, cambio rápido de conversación, no leídos en vivo. Por eso el riesgo del sandbox es **alto**, no medio.

### Veredicto del spike F0 (2026-09-05) — ver [ADR-0001](docs/adr/0001-plataforma-de-la-ui-del-modulo-chat.md)

**Se sigue con la app de Twenty.** Medido sobre v2.37.0:

- `WebSocket` y `EventSource` **sí existen** en el worker → hay tiempo real por ActionCable, no hace falta polling. El plan maestro decía polling; queda superado.
- `ResizeObserver` e `IntersectionObserver` no existen → paginación por evento `scroll`.
- `ref.focus()` lanza → el cursor no vuelve al composer al cambiar de conversación. Un clic por salto. Es el único fallo sin rodeo.
- Coste de render: **~4.5 ms por mensaje** (500 mensajes = 2252–2344 ms). Ventana de 50 ≈ 225 ms. **Los hilos se paginan siempre.**

### Criterios de aceptación del spike F0

1. Cambiar de conversación con teclado dejando el composer utilizable sin ratón.
2. Mensaje entrante visible en <5 s sin recargar.
3. 500 mensajes en el hilo con scroll fluido.
4. Adjuntar y enviar un archivo vía `uploadFile`.

Si falla (1) sin alternativa razonable → la UI se muda al fork.

## 11. Decisiones abiertas

- ~~Nombre del repositorio y cuenta de GitHub~~ → decidido: `DanielRojas-hub/omnichannel-crm-suite`, público.
- Si se preserva compatibilidad con Twenty Cloud (propuesta: sí, no cuesta nada hoy).

## 11b. Regla de configuración de canales

**Lo que es un formulario de credenciales se reconstruye en Twenty; lo que es un
handshake con un proveedor se enlaza al panel de Chatwoot.**

| En Twenty (Apps → Chat → Settings) | En Chatwoot (SSO) |
|---|---|
| Telegram, Twilio (SMS/WhatsApp), LINE | Instagram, Facebook, TikTok, Email, WhatsApp Cloud |

Los primeros son campos de texto. Los segundos son autorización OAuth,
verificación de dominio o prueba de conexión: reimplementarlos no aporta nada al
CRM.

## 12. Por qué no hay servicio intermedio

El plan original preveía un servicio `bridge` en Node para aprovisionar, recibir
webhooks y proxear hacia Chatwoot. Al construirlo resultó que **las tres cosas
se hacen mejor dentro de Twenty**, como logic functions de la app:

- Una logic function corre con el rol de la app: escribe registros sin necesitar
  una API key de Twenty. Un servicio externo habría necesitado una, con todo lo
  que arrastra: crearla, rotarla, custodiarla, y decidir qué pasa cuando expira.
- Las credenciales de Chatwoot ya viven cifradas en las variables de la app y en
  su key-value store. Un servicio aparte habría necesitado su propia copia.
- Un contenedor menos que desplegar, vigilar y actualizar.

Se eliminó en F1. Si alguna vez hace falta algo que Twenty no puede hospedar
—un proceso de larga duración, o recibir webhooks mientras Twenty está caído—
vuelve a tener sentido; hoy no.

## 13. Estado verificado (2026-09-05)

Funcionando de punta a punta en local, con Telegram real:

- Mensaje entrante: Telegram → túnel → Chatwoot → webhook firmado → logic
  function → `ChatConversation` + `ChatMessage` en el CRM, con canal, bandeja,
  estado y contacto.
- Mensaje saliente: bandeja en Twenty → proxy → Chatwoot → Telegram, entregado
  con estado `sent` y espejado de vuelta como mensaje del agente.
- Idempotencia en el reenvío, rechazo de firma inválida y ausente, y enlace
  automático a una `Person` existente por email.

**F1 cerrada.** Además de lo anterior, verificado en la interfaz real:

- **Enlace manual de contacto**: cuando la resolución es ambigua la conversación
  queda sin ficha y el agente la vincula buscando por nombre. El desplegable es
  un overlay inline, no un portal — dentro del sandbox `createPortal` no pinta
  nada (ADR-0001).
- **Notas internas**: `private: true` en Chatwoot, que no las entrega al canal.
  Se ven en ámbar con borde punteado y etiqueta, deliberadamente distintas de un
  mensaje enviado: si se confunden, alguien escribe para el equipo creyendo que
  es interno y lo lee el cliente.
- **Asignación**: se elige agente desde la bandeja, viaja a Chatwoot y vuelve
  espejada en `assigneeName`.

## 14. Estado verificado (2026-09-05, segunda tanda)

- **Permiso del panel de Chatwoot**: `ssoLink` exige el permiso *Aplicaciones*
  del llamante. Probado con sesión real en los dos sentidos —rol Member
  denegado, Admin autorizado— y con API key, que nunca pasa porque no es un
  miembro del workspace. Un flag propio de la app **no se puede hacer cumplir**
  en esta versión de Twenty; el porqué está en `docs/pendientes.md`.
- **Cruce de contacto por teléfono**: persona en Twenty solo con teléfono,
  contacto en Chatwoot con ese teléfono y sin email, webhook real firmado, y la
  conversación llegó al espejo ya enlazada. Compara los últimos 9 dígitos,
  porque Chatwoot guarda `+58412…` y Twenty guarda el número sin prefijo.

## 15. App Subscriptions (2026-09-10)

Segunda app del monorepo, `apps/subscriptions-app/`: plataformas de
entretenimiento (ENLINEA, MV PLAY…) con su lista de precios, los clientes (las
Person del workspace), las suscripciones que se alargan con cada pago, el
embudo sobre la persona y las comisiones que cada venta deja en la bolsa del
equipo. Runbook: `docs/runbooks/subscriptions.md`.

**Modelo.** `platform` → `service` → `servicePlan` → `pricePackage` (con
`priceTier` STANDARD/DISCOUNT —ENLINEA ofrece la lista cara primero y la barata
solo si el cliente se queja— y `duration` + `bonus` en una `durationUnit`
MINUTE/HOUR/DAY/MONTH: un paquete de prueba es «2 hours · Trial» a $0).
**Person es el cliente**: `customerStatus` es el embudo del cliente (LEAD,
QUOTED, TRIAL, ACTIVE, RENEWAL, INACTIVE, LOST, BLOCKED; `handlers/stages.ts`),
con `platform`, la cotización (`quotedPackage`, `quotedAmount`), `lostReason` y
`stageChangedAt`; más `priceTier`,
`customerSince` y los totales de dinero (`revenueTotal`, `commissionTotal`,
`businessTotal`, ocultos al Agent). `subscription` (persona, plataforma, servicio,
plan, `externalId`, `isTrial`) → `payment`, que lleva copiados la plataforma y el
cliente de su suscripción (`payment.person`, 2026-09-26): una ficha llega a dos
relaciones, y así la conversación y la persona listan los pagos del cliente
(`handlers/payment-net.ts`). El acceso a la app del proveedor
—usuario, contraseña y notas— va en `subscriptionAccess`, uno por suscripción y
fuera del historial: Twenty guardaba los campos de la suscripción en cada
ejecución de workflow que ella o un pago disparaban, y a este objeto no lo
escucha ninguno (#292). **Opportunity era el embudo** hasta el
2026-09-23 (plan de mejoras, PR7), cuando pasó a la persona; se conserva con sus datos
hasta que el admin la desactiva tras «Move the funnel to the customers»:
`funnelKind` ACQUISITION/RENEWAL, `funnelStage` (NEW, QUOTED, TRIAL, WON,
LOST · RENEWAL, AT_RISK, CHURNED), `source`, `lostReason`, `trialEndsAt` y
relaciones a plataforma, servicio, paquete y suscripción. `employee` (un
`workspaceMember`, opcional) en un `team`, y el equipo vende para una `platform`
(vacía: todas). Quien vende para dos plataformas tiene una fila por equipo
(índice único miembro + equipo, desde el 2026-09-24): cada plataforma es una bolsa.
`commission` una por pago (índice único, ninguna por una prueba) y `payout` uno por
empleado y lote.

**Decisiones.**

- Un solo objeto por concepto. `customer` se fundió en Person (el chat ya
  enlaza conversaciones a Person por teléfono; Person gana tres campos y la
  pestaña de suscripciones) y Company se **desactiva** desde Data model en vez
  de convertirla en plataforma: `isActive` es editable en objetos y campos
  estándar, desactivar no cascada ni rompe el GraphQL (sonda de contrato) y
  el `apply` de Chat sigue pasando. Chat conserva la relación
  `chatConversation.company` (borrarla eliminaría la columna sin vuelta) y
  gana `CHAT_DISABLE_COMPANY_LINK`.
- El embudo va en un **campo propio** sobre la Person, `customerStatus`, y no
  en un SELECT estándar: las opciones de un SELECT estándar se escriben directo
  sobre la fila de twenty-standard (sin capa de overrides), y el instalador
  dependería de valores tecleados por el admin. Con un campo propio, la app
  controla valores, ids, colores y traducciones. Hasta el 2026-09-23 el embudo
  iba en `funnelStage` sobre Opportunity, por la misma razón, y el `stage`
  estándar se desactivaba.
- Los objetos custom reciben timeline, notas, tareas y adjuntos solos; no se
  pierde nada de la ficha estándar.
- Las comisiones se acumulan **por equipo** y se reparten a partes iguales al
  pagar. Paga el dueño desde su Inicio, con el formulario «Pagar al equipo»:
  enseña lo pendiente, paga con un segundo clic y hace **un lote por moneda**
  (#227). La ruta solo deja pasar al rol Owner y al admin, por rol
  (`handlers/permissions.ts`): un flag propio de la app no se puede hacer
  cumplir (§14 y `docs/pendientes.md`), y «puede escribir `payout`» también lo
  pasa el rol Member por defecto (#216).
- Los flujos son **workflows de Twenty**, no código de la app: el SDK no puede
  empaquetarlos, así que un botón en los ajustes los crea con las mutaciones
  del constructor, que exigen una persona con sesión (por API key, `Forbidden`;
  hay sonda). Son **15 con Chat y una bandeja o una plantilla, 11 con Chat sin
  ellas y 7 sin Chat**: pago recibido, pago que mueve el embudo, vence pronto
  (+ renovación), vencida (+ por renovar + tarea), leads parados, bajas y
  comisiones a pagar; con Chat, lead desde el chat (dos disparadores: el enlace
  a la Person llega tarde) y etiquetas que mueven el embudo; y los cuatro que solo avisan
  —prueba iniciada, por terminar y terminada, y bienvenida—, que no se crean
  si no hay cómo avisar (#242). Los formularios ya no son workflows: son
  componentes de la app (`src/front-components/forms/`). Los triggers por
  evento llevan campos vigilados y filtro (`updatedFields`, `stepFilters`). Los
  crons van cada pocos minutos, o a una hora del día en `TIME_ZONE` (por
  defecto America/Caracas; Twenty los corre en UTC y el instalador convierte).
  **Reinstall** recrea todo conservando la bandeja y las plantillas elegidas,
  o solo las claves que se le pasen.
- Los valores de una plantilla de WhatsApp para la bandeja de Chat los da la ruta
  `template-values` (2026-09-26): por significado, con los sinónimos que usan los
  workflows (`handlers/template-values.ts`); solo lee.
- Las tareas las crea una función propia (`create-task`): el paso
  `CREATE_RECORD` sin código no lista `taskTarget` y el morph exige
  `targetPersonId` / `targetOpportunityId` / `targetSubscriptionId`.
  Idempotentes por título mientras estén abiertas; sin asignar: nadie es
  responsable de un cliente, sino el equipo de su plataforma, que las ve en
  «Tareas del equipo» de su Inicio (#312). Las que deja un movimiento automático
  llevan la fecha del movimiento, y un cambio de etapa cierra las que la app
  dejó sobre la etapa anterior y nadie empezó (#229).
- Las notas privadas de la bandeja **no** se espejan en Notes: quedan en el
  hilo (`chatMessage.isPrivate`). Decisión del dueño.
- La interfaz, en inglés con catálogo `es-ES`, y con tuteo. Los datos que
  escribe la app —títulos de tareas, nombres de paquetes— van en español
  (#237). Lo que el registro de traducción de Twenty no cubre se queda en
  inglés a propósito: opciones de SELECT, descripciones de funciones, etiquetas
  de acciones y de variables, y los nombres de los workflows tal como los
  guarda Twenty. En los Ajustes y en el Inicio, los workflows se nombran por su
  clave, traducidos (`src/ui/automation-names.ts`).

**Acoplamiento con Chat.** Desde el 2026-09-26, uno en el manifiesto y a
propósito. Desde el 2026-09-27 la app cuelga de la pestaña «Cliente» de la ficha
de la conversación de Chat, por índice, los datos del cliente (un componente, en
el 0), sus suscripciones (1) y sus pagos (2), encima de las conversaciones de
Chat (10). Así el agente tiene al cliente sin salir de ella. Cotizar, Seguimiento
y Nuevo servicio son comandos sobre la conversación; «Nuevo servicio», fijado.
Nombra tres ids de Chat: esa pestaña, la relación `person` y el objeto
`chatConversation`; así que **Chat se instala antes**: un apply sin Chat falla
con «Page layout tab not found». Lo fija `tests/unit/ficha-de-la-conversacion.test.ts`.
El seguimiento que se deja desde la conversación se enlaza también a ella, por la
columna de Chat `targetChatConversationId`. Hasta el 2026-09-27 la app tenía sus
propias pestañas «Subscriptions» (10) y «Payments» (12) en esa ficha, y una
tarjeta del cliente arriba de la primera. El resto sigue sin depender de Chat. Los objetos del chat se leen por GraphQL crudo desde
`handlers/funnel.ts` (el cliente tipado solo conoce el workspace contra el que
se generó), y los pasos de aviso y los tres workflows de chat solo se crean si
Chat está. Chat aporta `chatConversation.personId` / `assigneeMemberId` /
`labels` / `opportunityId` y la pestaña «Conversaciones» de la oportunidad;
para las notificaciones ganó `chatWhatsappTemplate` (espejo del catálogo
aprobado) y `chatCannedResponse` (respuestas rápidas creadas desde Twenty).

**Dashboards y layouts.** Los dos dashboards («Overview», «Sales &
commissions») son page layouts de tipo `DASHBOARD` del manifiesto más un
registro del objeto estándar `dashboard` que crea el instalador, idempotente
por `pageLayoutId`. El mismo botón recoloca los campos que Twenty deja al
final cuando se añaden a un objeto existente (los del embudo bajo «Deal»; la
unidad junto a la duración): un `defineViewField` sobre una vista que ya
tiene uno para ese campo se rechaza como duplicado. Las vistas se buscan por
objeto y tipo, no por `STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.*.views`: la
copia del SDK del ejecutor no es la de la app.

**Verificado en local (2026-09-10, claro y oscuro; embudo también por API).**
Un desconocido con conversación → tarjeta NEW enlazada; etiqueta `cotizado` →
QUOTED; «New subscription» con «1 day · Trial» → suscripción `isTrial` a +1 día,
sin comisión, tarjeta TRIAL con `trialEndsAt`, Person sigue LEAD; «Register
payment» de $40 → WON con monto, Person ACTIVE con `customerSince`, bienvenida
y comisión del 10 %; renovación abierta una sola vez con el monto del último
pago; vencimiento por barrido → AT_RISK y tarea «Win back»; baja → CHURNED y
Person INACTIVE; lead parado → tarea «Follow up», al doble LOST y tarea DONE;
día 1 → tarea «Pay commissions» por equipo; «Pay team commissions» reparte al
centavo. Reinstall conserva la bandeja y recoloca los campos. Sondas de
contrato 32/32.
