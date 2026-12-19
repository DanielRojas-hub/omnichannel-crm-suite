# Runbook — app Subscriptions

Instalar, configurar, sembrar y probar la app de suscripciones: plataformas de
entretenimiento (ENLINEA, MV PLAY…), sus listas de precios, los clientes (que
son las **Person** del workspace), las suscripciones que se alargan con cada
pago, el embudo sobre el propio cliente (la **Person**), las tareas que dejan los
workflows y las comisiones que cada venta deja en la bolsa del equipo hasta que
el dueño las paga.

Todo lo que hace la app está en inglés (objetos, campos, vistas, acciones) y
viene con catálogo `es-ES`; los flujos de negocio son **workflows de Twenty**,
visibles y editables en *Workflows*, no código escondido en la app.

## Requisitos

- El stack local levantado y el CLI conectado: [local.md](local.md).
- La app **Chat** instalada **antes** (obligatorio desde el 2026-09-26): esta app
  cuelga los datos del cliente, sus suscripciones y sus pagos de la pestaña
  «Cliente» de la conversación de Chat, y un apply sin Chat falla con «Page layout
  tab not found».
  Lo demás que da Chat sigue siendo opcional por dentro: los pasos de aviso y los
  tres workflows de chat solo se crean si encuentran lo suyo.

## 1 · Instalar

```bash
cd apps/subscriptions-app && nvm use 24.5.0 && yarn install
```

```bash
yarn twenty -r tcs apply
```

> **Siempre con `-r`.** El remote por defecto de `~/.twenty/config.json` puede
> ser `railway`, que es producción. Un `apply` sin remote va allí.

Después, las cuatro comprobaciones que corre CI:

```bash
yarn typecheck && yarn validate:definitions && yarn test && yarn lint
```

`typecheck` necesita la app desplegada: el cliente tipado (`twenty-client-sdk`)
lo regenera el propio `apply` contra el esquema del workspace. Si se añaden
objetos o campos nuevos, el orden es `apply` primero y `typecheck` después,
nunca al revés. Cuando el esquema cambia y el `apply` se niega a compilar con
el cliente viejo, se restaura el genérico y se fuerza:

```bash
rm -rf node_modules/twenty-client-sdk && yarn install && yarn twenty -r tcs apply --force && yarn typecheck
```

`--force` hace falta para cualquier cambio destructivo (un campo o una vista
que desaparece del manifiesto se **borra**; renombrar el `name` de un campo
propio renombra la columna y conserva los datos).

**Tras un `apply` que añade campos u objetos, la caché del cliente de la app puede quedar
vieja.** Cada contenedor guarda su copia en `/tmp/logic-function-executor-tmpdir/sdk`, y
Twenty solo refresca la del primero que ejecuta una función; el otro sigue con la vieja y
falla al *seleccionar* un campo nuevo: `type … does not have a field …`
([docs/upstream/twenty-capa-sdk-obsoleta.md](../upstream/twenty-capa-sdk-obsoleta.md)).
Desde 2026-10 el worker corre dentro del proceso del servidor, así que hay un solo
contenedor y una sola copia: lo esperable es que el fallo no vuelva (**inferencia**, sin
reproducir). Si vuelve, `docker compose restart` no basta, porque conserva `/tmp`:

```bash
docker exec twenty-chatwoot-suite-twenty-server-1 rm -rf /tmp/logic-function-executor-tmpdir/sdk
```

**Si Twenty estaba abierto durante un `apply` que tocó widgets de una ficha, recargar dos
veces antes de mirar.** Vale también para el navegador integrado.

- Las tablas de relación que el cambio tocó (un cambio de orden cuenta) salen solo con el
  título al navegar y en la primera recarga. Son las tablas de las fichas, como
  Subscriptions en la persona o Payments en la suscripción.
- La segunda recarga ya las pinta.
- Es un fallo de Twenty 2.41, no de la vista ni del widget:
  [docs/upstream/twenty-tabla-vacia-tras-evento-en-vivo.md](../upstream/twenty-tabla-vacia-tras-evento-en-vivo.md).
- Para una revisión visual, lo más limpio es cerrar la pestaña de Twenty antes del
  `apply`.

### Desinstalar y volver a instalar desde cero

Borra **todo** lo de la app en el workspace: los diez objetos con sus
registros (suscripciones, pagos, comisiones, payouts…), los campos que la app
puso en People y Opportunities (con sus valores), las vistas, los dashboards y
las funciones. Las Person, las oportunidades y las tareas sobreviven sin esos
campos. Los ajustes a mano del apartado siguiente (Company, `stage`, el
workflow sembrado) son del workspace y **no** se pierden.

```bash
cd apps/subscriptions-app && yarn twenty -r tcs app:uninstall -y
```

**El orden, desde el 2026-09-26:** Subscriptions se desinstala antes que Chat y se
vuelve a instalar después. Desinstalar Chat se lleva en cascada lo que esta app
cuelga de la pestaña «Cliente» de la conversación, y su siguiente apply fallaría
sin esa pestaña (inferido del código de Twenty, no probado).

`-y` va siempre. Sin él, el comando pregunta «Are you sure…? (y/N)», y lanzado
sin terminal interactivo —un script, otra sesión— todo indica que desinstaló
igual: el intento siguiente respondió «Application … not found» (#67, inferencia:
no se reprodujo a propósito). Con el flag, el comportamiento es el que se quiere
en los dos casos.

**Los registros de Dashboards sobreviven a la desinstalación.** `app:uninstall`
destruye los page layouts de la app, pero los registros del objeto `dashboard`
que creó el instalador se quedan apuntando a un `pageLayoutId` que ya no existe.
Desde este cambio, *Install* y *Reinstall* los retiran solos antes de crear los
nuevos. Si hay que quitarlos a mano: desde la interfaz, o con la mutación
`deleteDashboard(id: …)` de GraphQL, que los manda a la papelera. **No** con
`DELETE /rest/dashboards/:id`, que intenta destruir también el layout, no lo
encuentra y responde 400 `PAGE_LAYOUT_NOT_FOUND`.

```bash
rm -rf node_modules/twenty-client-sdk && yarn install && yarn twenty -r tcs apply --force && yarn typecheck
```

Después, en Settings → Apps → Subscriptions → **Settings** (con el permiso
*Applications*, o sea como admin): **Load sample price lists** (si querés las
semillas), bandeja y plantillas, y **Reinstall**,
no *Install*: los workflows creados antes siguen en *Workflows* (no son de la
app) pero apuntan a funciones que ya no existen; *Install* los vería por su
nombre y los dejaría rotos. Con Twenty 2.41 eso no alcanzaba a los dos
workflows con bucle (#139); desde 2.42.6 Reinstall los rehace también (medido
en local el 2026-09-26). Reinstall los borra y los recrea, crea los
dashboards (el de «Atención» si Chat está instalado) y recoloca los campos en
las fichas. Diez minutos en total.

Lo que deja instalado:

| Qué | Dónde se ve |
|---|---|
| 10 objetos propios: `platform`, `service`, `servicePlan`, `pricePackage`, `subscription`, `payment`, `employee`, `team`, `commission`, `payout` | tres carpetas en la barra lateral: **Customers** (Customers · Leads · Subscriptions · Payments), **Business** (Commissions · Payouts · Employees · Teams) y **Catalog** (Price list · Platforms · Services · Plans). Cada rol ve lo que puede leer: al Agent, Business solo le muestra Employees |
| **Person es el cliente, y el embudo**: `customerStatus` es la etapa (Lead, Cotizado, En prueba, Activo, Por renovar, Inactivo, Perdido, Bloqueado), con `platform`, la cotización (`quotedPackage`, `quotedAmount`), `lostReason`, `stageChangedAt`, `priceTier` y `customerSince`. Nadie es responsable de un cliente: el cliente es del equipo de su plataforma (#312). Vistas «Customers» (Activo, Por renovar, Inactivo), «Leads» (Lead, Cotizado, En prueba), «Blocked», «Lost leads» y el kanban «Customer funnel» | People; **Customer funnel**, arriba en la barra lateral, y los ítems **Customers** y **Leads** de la carpeta Customers |
| **Opportunity**, el embudo de antes (tarjetas de venta y de renovación): se conserva con sus datos y sus vistas hasta que el admin la desactiva tras «Move the funnel to the customers» (§4, El embudo) | el selector de vistas de Opportunities, mientras esté activa |
| **Las tareas de cada uno**: vistas «My tasks» (las abiertas de quien mira, por vencimiento) y «Unassigned» sobre el objeto estándar Task; el tablero del equipo es el «By Status» de Twenty | **My tasks**, arriba en la barra lateral |
| Suscripciones: vistas «Active subscriptions», «Expiring in 7 days», «Expired», «Pipeline», «Trials» y «Pending» (sin primer pago, la más antigua primero) | el ítem **Subscriptions** de la carpeta Customers |
| Fichas por secciones con tablas de relaciones; pestaña **Subscriptions** en la ficha de Person (la tabla, sin clic intermedio) | cada registro |
| Dos dashboards, «Overview» y «Sales & commissions», como registros de la sección **Dashboards** (los crea el botón de instalación, §3) | Dashboards |
| 23 logic functions (acciones de workflow y rutas HTTP, un cron, tres disparadores por evento) | Settings → Apps → Subscriptions → Content |
| Roles **Agent** y **Owner**, construidos desde `src/constants/role-matrix.ts`; quién ve qué, en [layout-y-roles.md](../layout-y-roles.md) | Settings → Members → Roles |

### Ajustes a mano, una vez por workspace

Lo que la app no puede hacer desde el manifiesto y sí desde *Settings*:

| Ajuste | Dónde | Por qué |
|---|---|---|
| Desactivar **Company** | Data model → Companies → *Deactivate* | El workspace solo gestiona suscripciones; la empresa es la plataforma. `isActive` es editable en objetos estándar; desactivar no rompe relaciones ni el GraphQL (hay sonda) |
| Desactivar los campos `company` de **People** y de **Opportunities** y el campo `stage` de **Opportunities** | Data model → objeto → campo → *Deactivate* | El embudo vive en `funnelStage`, con valores, colores y traducciones de la app |
| Desactivar el workflow «Create company when adding a new person» | Workflows | Lo siembra Twenty; crearía empresas con cada Person nueva |
| En la app Chat, variable `CHAT_DISABLE_COMPANY_LINK = true` | Settings → Apps → Developer → Chat → **Config** (es variable del servidor, no está en la ficha de la app; se guarda al escribir) | Ahorra una consulta por webhook (a veces dos) en cada conversación sin empresa: el espejo deja de buscarla. **No esconde nada** — lo de «Ver empresa» que decía esta línea no existe en el código (#155); el campo «Empresa» de la ficha de la conversación se esconde solo desde el 2026-09-17, en el manifiesto |
| Quitar el widget «Opportunities» de la ficha de Person, tras desactivar Opportunity (§4, «El embudo») | Data model → People → *Layout* → **Customize**, como el de Company | Desactivar el objeto no lo quita de la ficha: seguiría mostrando las tarjetas viejas. Desactivar el campo tampoco sirve: deja el widget vacío y borra los view fields de la relación |
| Quitar el widget vacío «Company» de las fichas de Person y Opportunity | Data model → objeto → *Layout* → **Customize**, que abre en modo edición la ficha del primer registro; o `destroyPageLayoutWidget` por `/metadata` con una clave de administrador | La ficha estándar lo trae aunque el campo esté desactivado, y pinta «No field configured»: 241 px de nada. **Con el objeto vacío el botón está desactivado**: hace falta al menos un registro. **El botón «Arrange pages» de la app no puede hacerlo** (#155): las mutaciones de widgets están tras `SettingsPermissionGuard(PermissionFlagType.LAYOUTS)` —las consultas no—, y el token delegado de la app no lleva ese permiso; se intentó y la ruta devolvió «Entity performing the request does not have permission». Por eso sigue siendo a mano. Hecho en local el 2026-09-17 (Person y Opportunity) |
| Etiquetas «Customers / Customer» e icono `IconUserDollar` (el del ítem Customers) para People; desactivar `jobTitle` y `linkedinLink` | Data model → People → *Settings* (etiquetas e icono) y cada campo → *Deactivate* | Opcional; el label estándar es sobreescribible y la API sigue siendo `people`. En v2.39.1 People ya no trae `xLink` ni `city` (comprobado en producción el 2026-09-11) |
| Rol por defecto **Agent**; el dueño en **Owner**; comprobar que ninguna API key use «Member» y borrar **Member** | Settings → Members → Roles | Quien entra por invitación es agente; «Member» tiene todos los permisos de datos, destruir incluido. Detalle en [layout-y-roles.md](../layout-y-roles.md) |
| La **marca de cada bandeja**, con el código de su plataforma (ENLINEA, STREAMBOX) | Chat → Channels → *Brand* | Da la plataforma a quien escribe por ella por primera vez (§4, «El embudo»). Vacía, la dan las etiquetas o el primer pago. El barrido no la toca |
| Un **Employee** por agente y equipo, y a cada **equipo su plataforma** | Business → Employees; Business → Teams → *Platform* | Sin Employee, sus ventas no generan comisión. Quien vende para dos plataformas va en un equipo de cada una, con una fila por equipo (§4, «Comisión»). Un equipo sin plataforma vende para todas. En «All Teams» la columna *Platform* sale al final: es la vista automática de Twenty, y se arrastra a mano |

## 2 · Variables de la app

| Variable | Valor inicial | Qué hace |
|---|---|---|
| `DEFAULT_COMMISSION_RATE` | 10 | Porcentaje de cada pago confirmado que se convierte en comisión. Una plataforma lo sobreescribe con su campo `commissionRate`; con 0, esa plataforma no comisiona |
| `COMMISSION_METHODS` | `CARD,PAYPAL` | Métodos de pago que generan comisión; los demás (Zelle, efectivo, transferencia, otro) no. Una plataforma lo sobreescribe con su campo «Methods that earn a commission», que el dueño edita en la ficha |
| `EXPIRY_REMINDER_DAYS` | 3 | Cuántos días antes del vencimiento avisa el recordatorio diario (paquetes pagados) |
| `TRIAL_REMINDER_MINUTES` | 30 | Cuántos minutos antes de que termine una prueba gratuita se avisa (barrido cada cinco minutos) |
| `LEAD_STALE_DAYS` | 3 | Días sin movimiento tras los que un lead recibe una tarea de seguimiento; al doble se cierra como perdido |
| `GRACE_DAYS` | 7 | Días tras el vencimiento en los que una renovación «en riesgo» pasa a baja (CHURNED) |
| `CURRENCY_CODE` | USD | Moneda de todo lo que crea la app (semillas y acciones) |
| `OWNER_EMAIL` | *(vacía)* | Email de acceso del dueño. Recibe la tarea mensual «Pagar comisiones» y las de «Crear empleado para»; vacía, quedan sin asignar |
| `TIME_ZONE` | `America/Caracas` | Zona del negocio (IANA). Los workflows programados corren a su hora en esta zona y su disparador lo dice («Every day at 08:00 (America/Caracas)»): Twenty programa en UTC, y las 08:00 UTC eran las 04:00 en Caracas (#242). Una zona que no existe vale como la inicial. Cambiarla pide reinstalar esos workflows; en una zona con horario de verano, la hora se corre una durante medio año hasta la siguiente reinstalación |

Llegan a las funciones como variables de entorno con ese mismo nombre
(`logic-function-executor.service.ts` las mezcla en el `env`), y un NUMBER llega
como texto: `handlers/settings.ts` las parsea con los mismos valores por defecto
del manifiesto por si alguien vació una.

## 3 · Sembrar y crear las automatizaciones

Settings → Apps → **Subscriptions** → pestaña **Settings**.

### Sample price lists

**Load sample price lists** carga dos plataformas: MV PLAY (un servicio, planes
por dispositivos, meses de regalo en los paquetes largos y una prueba de un
día) y ENLINEA (un plan de 3 dispositivos con **dos listas**: *Standard*, que
se ofrece primero, y *Discount*, que se ofrece solo si el cliente se queja, más
una prueba de dos horas). Es idempotente: busca la plataforma por `code`, el
servicio por nombre dentro de la plataforma, el plan por nombre dentro del
servicio y el paquete por plan + duración + unidad + lista.

### Automations

1. Elige la **bandeja para avisos de texto** (Telegram, o WhatsApp dentro de la
   ventana de 24 h). Sin bandeja, los pasos de texto libre no se crean, y el
   workflow «Welcome new customer», que solo tiene ese paso, tampoco.
2. Elige la **plantilla de WhatsApp** para «pago recibido» y para «recordatorio
   de vencimiento». El selector lista el catálogo espejado por la app Chat
   (Plantillas de WhatsApp en la barra lateral); si está vacío, Chat → Settings →
   **Sincronizar plantillas**. Sin plantilla se usa un mensaje de texto editable.
3. **Install automations.** Crea los workflows y los activa: 15 con Chat y una
   bandeja o una plantilla, 11 con Chat sin ellas y 7 sin Chat.
   - **Los que solo avisan no se crean si no pueden avisar** (#242): *Trial
     ending*, *Trial started*, *Trial ended* y *Welcome new customer* piden Chat y
     una bandeja o una plantilla. Sin ellas corrían en vacío: *Trial ending*, cada
     cinco minutos. Los demás hacen su trabajo igual, y su descripción en Ajustes
     solo promete el aviso cuando lo hay.

| Workflow | Disparador | Qué hace |
|---|---|---|
| Payment received | `payment.upserted` (al crearse o al completarse: una fila creada desde la tabla nace vacía y se llena después, #84), con filtro: confirmado, sin aplicar, con suscripción, paquete e importe | Aplica el pago a la suscripción → registra la comisión → avisa al cliente (solo si no es una prueba). Un pago sobre una suscripción **Cancelada** o de un cliente **Bloqueado** se salta: ni alarga, ni reactiva, ni comisiona; un pago que no se aplicó no genera comisión (#224) |
| Trial started | `payment.updated` (`appliedAt`, solo con Chat), y solo con un pago de 0 | Si la suscripción es una prueba: «tu prueba está activa, te quedan 2 h; escríbenos para contratar». El importe se filtra en el disparador: antes corría con cada pago (#242) |
| Payment moves the funnel | `payment.updated` (`appliedAt`) | Monto 0 → el lead pasa a *En prueba*; monto > 0 → *Activo* (ya lo hizo «Payment received»: este paso cubre un pago aplicado de otra forma) |
| Welcome new customer | `person.updated` (`customerSince` se escribe por primera vez) | Bienvenida con la primera venta real, no con cada Person. Las instalaciones anteriores al 2026-09-23 lo tienen sobre `customerStatus` LEAD → ACTIVE |
| Subscription expiring soon | cada día a las 09:00 de `TIME_ZONE` | Las que vencen en `EXPIRY_REMINDER_DAYS` (sin pruebas) → avisa, marca `reminderSentAt` y pasa al cliente a **Por renovar** |
| Subscription expired | `subscription.updated` (`status` = EXPIRED) | Si es pagada: avisa, deja al cliente en *Por renovar* y la tarea «Recuperar» para el equipo de su plataforma, con la fecha del vencimiento (#290, #312) |
| Trial ending | cron cada 5 min (solo con Chat) | Las pruebas que terminan en `TRIAL_REMINDER_MINUTES` → avisa una vez |
| Trial ended | `subscription.updated` (EXPIRED, `isTrial`) | Ofrece un paquete. La tarea «Terminó la prueba» no es suya: la deja el barrido de suscripciones, con o sin este workflow (#229) |
| Lead from chat (×2) | `chatConversation.updated` (`personId`) y `.created` | Un desconocido escribe → la persona pasa a *Lead*, con la plataforma que dice el chat si no tenía; la segunda variante cubre el enlace tardío. Asignar la conversación no toca el embudo (#312) |
| Chat labels move the funnel | `chatConversation.updated` (`labels`) | `cotizado` → Cotizado, `prueba` → En prueba, `perdido` → Perdido; nunca mueve a un cliente que compra |
| Stale leads | cada día a las 08:00 de `TIME_ZONE` | Leads (Lead, Cotizado, En prueba) sin moverse en `LEAD_STALE_DAYS` → tarea «Seguimiento» para el equipo de su plataforma; al doble → Perdido (no response) y tarea «Perdido, sin respuesta» de ese día (#229, #312) |
| Churn | cada día a las 08:30 de `TIME_ZONE` | Clientes sin nada activo `GRACE_DAYS` después de su último vencimiento → Inactivo, y tarea «Ahora inactivo» de ese día para el equipo de su plataforma (#229, #312) |
| Commissions to pay | el día 1 a las 08:00 de `TIME_ZONE` | Una tarea «Pagar comisiones: equipo» por equipo con pendientes |

Los seis formularios del agente (New customer, New subscription, Register
payment, Quote sent, Mark lost, Follow-up task) ya no son workflows: son
formularios de la app, en §4. Reinstall borra los que dejó un catálogo
anterior.

Lo que hay que saber del instalador:

- **Lo pulsa una persona.** Los workflows se crean con las mutaciones del
  constructor (`createWorkflow`, `createWorkflowVersionStep`,
  `activateWorkflowVersion`), que exigen un usuario con sesión: con API key
  responden `Forbidden` (hay sonda de contrato que lo comprueba). Por eso es un
  botón y no un hook de instalación. El porqué largo está en
  [pendientes.md](../pendientes.md), «Sí se pueden instalar workflows desde una
  app».
- **Install crea lo que falta y no toca lo que existe**, edite lo que edite el
  dueño. **Reinstall** borra todos los workflows con el prefijo
  `Subscriptions · ` (también los de un catálogo anterior) y los recrea desde
  el catálogo actual: se pierden las ediciones y el historial de ejecuciones.
  Pide confirmación. Después de actualizar la app casi nunca hace falta: un
  cambio dentro de una función llega solo (el paso la ejecuta por id), un
  workflow nuevo lo crea Install y la colocación de campos, Arrange pages.
  Reinstall es para cuando cambió un disparador o un paso.
- **Los workflows con bucle se rehacen desde Twenty 2.42.6** (#139).
  - Con 2.41, «Subscription expiring soon» y «Trial ending» salían como *Kept*
    en Reinstall, e Install no los creaba si faltaban: 2.41 no sabía construir un
    iterador y los dejaba sin su bucle.
  - 2.42.6 trae el arreglo (a64ade722), pero además valida cada escritura, y el
    instalador nombraba el primer paso del bucle antes de crearlo. Ahora deja que
    lo enlace el servidor, y comprueba al final que el bucle empieza donde debe.
  - Medido en local el 2026-09-26: «Subscription expiring soon» reinstalado por
    clave, ACTIVE, con sus cinco pasos y el bucle cerrado.
  - La protección sigue en `CAN_REBUILD_LOOPS`
    (`handlers/automations/install.ts`), encendida. Si un Twenty posterior
    vuelve a romper los bucles, apagarla hace que el instalador los conserve.
- **Rehacer un solo workflow**: la ruta acepta `keys` y entonces no barre nada
  más. Desde la consola de la página de ajustes, con la sesión del admin:
  `fetch('/s/subscriptions/automations', {method: 'POST', credentials: 'include',
  headers: {'content-type': 'application/json'}, body: JSON.stringify({action:
  'reinstall', keys: ['payment-received']})})`.
- **Recuerda la bandeja y las plantillas.** El panel las preselecciona con lo
  que usan los workflows instalados, así que reinstalar sin tocar los
  selectores conserva los mensajes; elegir «none» los quita a propósito.
- **Coloca los campos de la app en las fichas estándar.** Twenty deja un campo
  nuevo de un objeto que ya existe en el último grupo de la ficha («System») y
  como última columna de las listas, y el manifiesto no puede decir otra cosa
  (un `defineViewField` sobre una vista que ya tiene uno para ese campo se
  rechaza como duplicado, y un `apply` no cambia un campo de grupo ni oculta
  un grupo). Install y Reinstall hacen cuatro cosas:
  - ponen el dueño y los nueve campos del embudo bajo «Deal»;
  - en Person, ponen primero en «General» el estado de cliente, el nivel de
    precio y la fecha de alta;
  - ocultan los grupos de Person que solo muestran campos de empresa («Work» y
    «Social»);
  - dejan la columna *Unit* junto a *Duration*.

  Si el dueño los reordena a mano, el siguiente Install los vuelve a poner.
- **Arrange pages** hace eso y dos cosas más, sin tocar los workflows. Es el botón para
  después de actualizar la app cuando el catálogo no cambió: Install se queda
  desactivado si no falta ningún workflow, y Reinstall rehace todos.
  - **Notas en las etiquetas del chat** (columna *Automation* de Chat → Available): lo
    que hace la app con cada una, «Etapa · Stage → Cotizado · Quoted (leads)» o
    «Plataforma · Platform → ENLINEA». Solo reescribe o borra sus propias notas.
  - **Una lista y un embudo de clientes por plataforma** («Clientes · ENLINEA»,
    «Embudo de clientes · ENLINEA»), copias de las vistas de la app con un filtro de
    plataforma. Es orden, no seguridad: cualquiera las abre o quita el filtro.
    - Se crean una vez, con un id fijo por vista y plataforma: pulsar otra vez no las
      duplica. Después son de quien las tiene, y una que se borre no vuelve.
    - **En español, pulse quien pulse** (#240): Twenty no traduce una vista creada en
      marcha, y salían en el idioma de quien pulsaba. Las que conservan el nombre
      inglés que les dio la app («Customers · ENLINEA») pasan al español; un nombre
      cambiado a mano se queda.
    - El dueño también las crea, desde su Inicio (ver «Equipo y plataformas»).
    - Pertenecen a la app «Custom» del workspace, no a Subscriptions: ningún `apply` las
      toca (medido: `plan` dice «No changes» con ellas creadas).
- **Refresh** relee el estado (ACTIVE / DRAFT / NOT INSTALLED) sin crear nada.
- **El mismo botón crea los dashboards**: los dos de la app y, si Chat está
  instalado, el de «Chat · Atención», cuyo layout trae Chat. Sin Chat, el
  panel lo marca *Needs Chat* y no cuenta como pendiente. La sección *Dashboards* lista
  registros del objeto estándar `dashboard`, y un registro solo apunta a un
  page layout: el manifiesto trae los layouts (tipo `DASHBOARD`) pero no puede
  traer registros. El instalador crea uno por layout, idempotente por
  `pageLayoutId`; renombrarlo es del dueño, y si lo borra, el siguiente
  *Install* lo recrea. Desinstalar la app destruye los layouts **pero no los
  registros**, que se quedan apuntando a un layout que ya no existe; *Install* y
  *Reinstall* retiran a la papelera los que llevan un título del catálogo y un
  `pageLayoutId` que no es de ningún layout del workspace, así que reinstalar
  no deja cada dashboard dos veces.
  - **Overview**: activas, vencen en 7 días, ingresos del mes, comisiones
    pendientes, clientes activos, clientes nuevos del mes, pagos del mes,
    vencidas; pagos por mes, suscripciones por servicio, vencimientos por
    semana (30 días), suscripciones por estado, clientes por estado y por lista
    de precios, suscripciones activas por plataforma.
  - **Sales & commissions**: ingresos del mes, del mes pasado y del año, pagos
    del mes, comisiones generadas en el mes, pendientes, pagado este mes y
    este año; ingresos por mes, pagos por método, ingresos por paquete,
    comisiones por empleado y por mes, payouts por mes, comisiones pendientes
    por equipo, payouts por empleado.
- Los pasos de aviso y los del embudo llevan `continueOnFailure`: un WhatsApp
  que no sale no deja un pago sin aplicar ni una tarjeta sin mover.

## 4 · Cómo trabaja el agente

Todo son formularios de la app, en el panel lateral: se abren con un botón de
la ficha o desde ⌘K y no piden el permiso de Workflows, que el rol Agent no
tiene y que lanzar un workflow manual sí exige. Llaman a las mismas rutas que
antes llamaban los workflows (`onboard-customer`, `register-payment`,
`funnel-move`, `create-task`), con el rol de quien envía.

| Formulario | Dónde | Qué hace |
|---|---|---|
| New customer | ⌘K, desde cualquier sitio, e Inicio | Persona, servicio, plan, paquete, monto, método… → suscripción y primer pago |
| New subscription | **«Nuevo servicio»**, el botón fijado en el pie de la conversación, junto al corazón; y ⌘K en una **Person** (no en un Bloqueado) | Lo mismo con la persona ya puesta; dos veces = segunda suscripción |
| Register payment | botón en **Subscription** (no en una Cancelada); «Pago» en el Inicio | Renovación o cualquier otro pago; «Payment received» hace el resto |
| Quote sent | «Cotizar al cliente» en «⋯» de la conversación, y ⌘K en una **Person** o en la conversación (no en un Bloqueado) | Paquete y monto → un lead pasa a *Cotizado*; la cotización queda en el cliente aunque no se mueva |
| Mark lost | ⌘K en una **Person**, solo en un lead | Motivo → *Perdido* |
| Follow-up task | «Seguimiento del cliente» en «⋯» de la conversación, y ⌘K en una **Person** o en la conversación (no en un Bloqueado) | Título, fecha (mañana, si no se cambia) y detalle → tarea para quien lo pulsa; desde la conversación, enlazada también a ella |
| Pay the team (Owner y Admin, #227) | botón fijado en **Team**; «Pagar» en «Comisiones por pagar» del Inicio del dueño | El bote por moneda, el reparto entre los empleados activos y las comisiones de un pago no confirmado → segundo clic → paga solo lo enseñado y dice qué cobró cada uno |

**La pestaña «Cliente» de la conversación** (desde el 2026-09-27), la que la bandeja
abre en el panel lateral. Lleva todo lo del cliente, de arriba abajo:

1. **Sus datos**, una lista ordenada de solo lectura con el aspecto de los campos de
   Twenty: el icono de cada campo, su nombre en gris y el valor al lado; si falta, el
   nombre del campo en gris más claro. Siempre las mismas filas y en el mismo orden:
   - el nombre, un chip que abre la persona;
   - la etapa (etiqueta) y desde cuándo, el teléfono y el correo;
   - la plataforma (un chip que abre la plataforma), el nivel de precio (etiqueta) y desde
     cuándo es cliente;
   - lo cotizado;
   - la suscripción que importa ahora: la prueba viva de quien está probando; si no, la
     que vence antes o la que caducó la última;
   - el motivo si está perdido;
   - debajo, el **siguiente paso** de su etapa.
2. **Sus suscripciones** y **sus pagos**: tablas de solo lectura que saltan conversación
   → persona → suscripciones / pagos. Una fila abre el registro encima, y «Atrás»
   vuelve. Los pagos salen por `payment.person`, el cliente que la app copia en cada
   pago desde su suscripción: una ficha no llega a tres relaciones.
3. **Sus conversaciones**, de Chat.

Más cosas de la pestaña:

- **Sin persona enlazada**, solo sale un aviso de Chat que dice cómo enlazarla, desde
  «Conversación» → Persona.
- **Las acciones van en el pie del panel, con las demás:**
  - **«Nuevo servicio»**, fijado junto al corazón;
  - **Cotizar al cliente** y **Seguimiento del cliente**, en «⋯» y en ⌘K;
  - a página completa, «Nuevo servicio» va en la cabecera y los otros dos, en ⌘K.
  - Cada una abre su formulario sobre la conversación. El formulario encuentra a la
    persona, y al terminar o cancelar **vuelve a la conversación** en vez de cerrar el
    panel. El seguimiento enlaza la tarea también a la conversación, que la enseña en
    su pestaña Tareas.
  - Un comando no ve la etapa de la persona, así que «Nuevo servicio» sale también con
    un Bloqueado: el formulario y la ruta lo rechazan.
- **Los datos leen con el permiso de quien mira** y nunca los totales, que el Agent no
  lee.
- **Es de dos apps.** La pestaña es de Chat. Esta app cuelga ahí sus tres widgets por
  índice (0, 1 y 2), y Chat los suyos en el 10 y el 11. Los datos son un componente:
  **quien tenga Twenty abierto durante un despliegue que los cree o los cambie los ve
  «No Data», y recargar no lo arregla.** El cambio llega sin el `__typename` con el que
  Twenty decide cómo pintarlo y se queda así en el navegador.
  - Hay que borrar la base IndexedDB `twenty-front-metadata-store` (DevTools →
    Application → IndexedDB) o esperar a que Twenty la vacíe.
  - Se despliega sin nadie conectado (runbook de Railway).
- **Lo que sustituye:**
  - la **tarjeta del cliente** de arriba de la Ficha (2026-09-26), con sus botones;
  - las pestañas sueltas **Suscripciones** (10) y **Pagos** (12), de esta app;
  - la de **Conversaciones**, de Chat.
  - Antes aún, el panel «Cliente» del botón fijado de la persona (2026-09-24 a
    2026-09-26). Con él se fue «Mover a…», que ponía la etapa a mano: queda el tablero
    del embudo.
- **También desde la Bandeja** (Chat, desde el 2026-09-24): la cabecera del hilo lleva
  un chip con la etapa del cliente. Sin Subscriptions no sale. Hasta el 2026-09-26
  llevaba además el botón **Cliente** o **Nuevo cliente** (el alta con la
  conversación): el dueño los quitó. El alta sigue en ⌘K «New customer», también
  desde la ficha de la conversación.
- *Quote sent*, *Mark lost* y *New subscription* dejaron de estar fijados en la
  cabecera de la persona (2026-09-24): siguen en ⌘K. Cuatro botones apilados arriba de
  la ficha eran de lo que despistaba a los empleados.
- **La pestaña «Customer»** de la persona (antes «Subscriptions») lleva arriba una nota
  **Siguiente paso** según la etapa (Lead, Cotizado, En prueba, Por renovar, Inactivo,
  Bloqueado), con `conditionalDisplay` sobre `customerStatus` (S5, medido). La nota va
  en español, el idioma del negocio: un texto enriquecido no se traduce (#237). Desde
  el 2026-09-26 no nombra el botón «Cliente», que ya no existe, y desde el 2026-09-27
  la de Lead manda a «Cotizar al cliente» de su conversación.

- **Cómo se rellenan**: servicio → plan → paquete, encadenados, con la lista de
  precios del cliente primero; la otra sigue ahí, marcada. Monto vacío = precio
  del paquete. *Register payment* empieza en el paquete del último pago;
  *Quote sent*, *New customer* y *New subscription*, en la última cotización del
  cliente (servicio, plan, paquete y, si se pactó otro, el monto). *New customer*
  abierto sobre una persona, una suscripción o una conversación empieza con esa
  persona; en otro sitio se busca por nombre, email o teléfono.
- **Al guardar** sale un aviso y el panel se cierra; tras el alta se abre la
  suscripción nueva. Si la ruta rechaza el envío, el motivo queda en el
  formulario.
- **Bloqueado y Cancelada** (desde el 2026-09-25, #224): a un cliente Bloqueado no
  se le vende, ni se le cotiza, ni se le cobra, y un pago no reactiva una suscripción
  Cancelada. Los formularios lo dicen en cuanto cargan («Cliente bloqueado»,
  «Suscripción cancelada») y no ofrecen guardar; las rutas lo rechazan igual
  (`CUSTOMER_BLOCKED`, `SUBSCRIPTION_CANCELLED`), y «Payment received» salta el pago
  que entre por otro lado (la tabla de pagos, la API): queda sin aplicar y sin
  comisión, y entra si se edita cuando la suscripción o el cliente lo admitan. Para
  volver a venderle a quien canceló, una suscripción nueva.
- **Cliente nuevo**: la plataforma es la del servicio. Sale la suscripción y el
  pago; «Payment received» aplica, comisiona y avisa; con un pago > 0 la
  Person pasa a **Activo** (desde cualquier etapa salvo Bloqueado), con
  `customerSince` la primera vez, y sale la bienvenida. Quien lo registró es el
  vendedor del pago (su comisión), no el responsable del cliente: no hay (#312). Sin
  paquete, la suscripción queda PENDING hasta su primer pago. Si ya hay una
  suscripción PENDING de esa persona en ese servicio se reutiliza (doble
  envío); si hay una ACTIVE se crea una segunda, con aviso.
- **Credenciales del cliente**: usuario, contraseña y notas de acceso viven en
  su propio registro, **Acceso** (`subscriptionAccess`), uno por suscripción:
  la tabla «Access» de la ficha, editable ahí mismo (#292). La contraseña es
  **texto en claro** —Twenty no tiene campos enmascarados— y la ve todo rol que
  lea Acceso (Agent, Owner y Admin). Sus cambios **no** van al Timeline, y
  **ningún workflow la copia**: antes vivía en la suscripción, y Twenty guardaba
  los campos de la suscripción en cada ejecución que disparaba ella o un pago.
  Los campos viejos siguen en la suscripción, ocultos y vacíos, hasta que
  producción mueva sus valores con «Mover los accesos a su propio objeto»
  (Ajustes → Mantenimiento); después se quitan.
- **Renovar**: desde la suscripción, **Register payment** con el paquete.
- **Regla de renovación**: si la suscripción sigue vigente, la duración se suma
  desde el vencimiento; si ya venció, empieza hoy. `duration + bonus` del
  paquete, en su `durationUnit` (MINUTE / HOUR / DAY / MONTH; los meses
  conservan el día del mes).
- **Paquetes de prueba**: precio 0 y la duración que el dueño quiera («2 hours ·
  Trial», «1 day · Trial»). Un pago de 0 marca la suscripción `isTrial`, no deja
  comisión y no convierte a la Person en cliente: un lead pasa a *En prueba*. El cliente recibe «Trial started» (cuánto le
  queda y cómo comprar) en vez de «pago recibido de $0»; «Trial ending» le
  avisa `TRIAL_REMINDER_MINUTES` antes; el barrido de cada cinco minutos la
  vence a tiempo y «Trial ended» ofrece un paquete.
- **Nivel de precio**: la Person tiene `priceTier` (Standard por defecto). Si
  se le cobra un paquete de otro nivel la acción **avisa** en su salida y no
  bloquea: el agente manda.
- **Comisión**: `platform.commissionRate ?? DEFAULT_COMMISSION_RATE` sobre el
  pago, a nombre del empleado que lo registró (o del miembro que disparó) y de
  su equipo. Una por pago (índice único); ninguna por una prueba.
- **Una bolsa por plataforma** (desde el 2026-09-24). Cada equipo vende para una
  plataforma (`team.platform`; vacío, para todas), y quien vende para dos está en un
  equipo de cada una, con **una fila Employee por equipo** (índice único miembro +
  equipo).
  - **A qué fila va la venta:** el «Registered by» del pago; si no hay, entre las
    filas del miembro, la del equipo de la plataforma de la suscripción; si no, la de
    un equipo sin plataforma; si no, la única que tenga. Las filas inactivas cuentan
    solo si no hay otra.
  - **Dos equipos y ninguno de esta plataforma:** el paso «Register commission» falla
    y pide poner «Registered by» en el pago o darle la plataforma a uno de los
    equipos. No adivina, y no deja tarea al dueño.
  - **Los formularios del agente** ponen «Registered by» solo si el agente tiene una
    sola fila activa; con varias, lo decide la comisión por la plataforma.
  - **Un Agent no puede leer Team** (medido: pedir `employees { team }` le devuelve
    FORBIDDEN, la consulta entera). Nada de lo que corre con su sesión lo pide
    (`records-selection.test.ts`).
  - Una fila borrada en blando sigue ocupando el índice: para volver a poner a
    alguien en un equipo, se restaura su fila en vez de crear otra.
- **Una venta sin comisión se ve** (desde el 2026-09-24, #226). Si «Register
  commission» no puede registrarla, su paso sale en rojo pero la ejecución sigue en
  verde. Por eso el pago guarda el motivo en «Commission issue»:
  - **No employee:** no hay a quién dársela. El pago no tiene «Registered by», y ni
    quien lo disparó ni quien lo creó tienen fila Employee (el dueño, un miembro
    recién llegado, una API key).
  - **Several teams:** quien vendió está en varios equipos y ninguno es de la
    plataforma.
  - **No team:** la comisión existe, pero su empleado no tenía equipo y ningún
    «Pagar al equipo» la incluirá.

  El dueño las ve en **Payments → Sales without commission** y, en Inicio, en la
  línea «Ventas sin comisión por revisar» de «Este mes».
  - **Se arregla poniendo «Registered by»** en el pago (antes, si hace falta, se crea
    la fila Employee). `commission-follow-method` registra entonces la comisión a
    nombre de ese empleado, nunca a nombre de quien edita el pago.
  - «No team» se va sola al darle el equipo a la comisión.
  - **Vaciar el campo** es decir «esta venta no comisiona». Pasa, por ejemplo, con
    las ventas del propio dueño.
  - El Agent lo lee y no lo cambia.
  - `accrue-commission` ya no tiene ruta: relanzada a mano, se daba la venta a quien
    la relanzaba.
- **Un reembolso** (desde el 2026-09-24, #195). Al pasar un pago a Refunded,
  `settle-refund`:
  - **anula la comisión si estaba PENDING**, así que ya no entra en el siguiente
    «Pagar al equipo»;
  - **no toca una comisión PAID**, porque el dinero ya salió;
  - **no retira el tiempo** que ese pago alargó.

  Si queda algo que decidir (una comisión ya pagada, o tiempo añadido), deja una tarea
  «Reembolso: …» con fecha de hoy. La tarea dice hasta cuándo alargó el pago la
  suscripción y cuándo vence ahora.
  - **Es para quien reembolsa**, si maneja dinero (Owner o Admin). Si no, va al miembro
    de `OWNER_EMAIL` (#229).
  - Volver el pago a Confirmed no restaura la comisión: una anulada se restaura a mano,
    como siempre.
- **Solo comisionan algunos métodos** (desde el 2026-09-23): los de
  `platform.commissionMethods`, o si la plataforma no dice nada, los de
  `COMMISSION_METHODS` (tarjeta y PayPal).
  - Un pago de otro método, o sin método todavía, no deja comisión. El paso
    «Register commission» sale en verde, con el motivo en su salida.
  - Si el método cambia después, `commission-follow-method` decide otra vez:
    - sin comisión y ahora comisiona → la crea;
    - PENDING que deja de comisionar → VOID;
    - una PAID o una VOID no se tocan;
    - si se borra el método, no cambia nada.
  - También decide otra vez cuando cambia «Registered by» (#226): así se recupera
    una venta sin comisión. Una comisión ya registrada no cambia de vendedor.
  - Es la función que cubre la tabla de Pagos rellenada celda a celda, donde el
    método llega después de aplicarse el pago.
  - Corre como la app (`runAs: 'application'`): el agente que cambia el método no
    lee comisiones.
  - **El agente no ve la regla.** Tasa y métodos están ocultos a su rol (salen como
    filas vacías), y los formularios no la mencionan.
  - **La regla es desde ahora.** Las comisiones PENDING anteriores de otros métodos
    siguen pendientes. El dueño las revisa en Commissions → **Pending by method**
    (una columna por método, con su total) y las anula a mano con estado VOID.
  - Las nacidas antes no traen su método: **Mantenimiento → «Copy the payment
    method to older commissions»** (ajustes, solo admin) se lo copia de su pago y no
    cambia ningún estado.
- **Lo que se queda el negocio** (desde el 2026-09-23):
  - **En cada pago:** `commissionAmount` (su comisión PENDING o PAID; una VOID cuenta
    0) y `businessAmount` (el monto menos esa comisión, solo si el pago está
    CONFIRMED), más la plataforma de su suscripción.
  - **Por qué se guardan:** un widget del dashboard suma un solo campo, y Twenty no tiene
    campos calculados.
  - **Quién los mantiene:** las tres corren como la app, y cada una escribe solo si algo
    cambió:
    - `sync-payment-net`: el pago cambia de monto, estado o suscripción, o se aplica;
    - `sync-payment-net-from-commission`: `commission.*`;
    - `sync-payment-net-on-create`: el pago nace (#230). Un pago que llega ya aplicado,
      como una fila importada, no recibe ninguna actualización que las otras miren, y se
      quedaba sin neto.
  - **Quién los ve:** están ocultos al Agent y sin auditoría, para que no salgan en el
    timeline. Aparecen en la pestaña **Commission** del pago, encima de la comisión.
  - **Dashboard «Sales & commissions»:** tercera fila de tarjetas (neto del mes, del mes
    pasado y del año; comisiones del año) y tres paneles al final (neto por mes, neto por
    plataforma y comisiones por plataforma).
  - **Pagos antiguos:** **Mantenimiento → «Fill in older payments and customer totals»**
    los rellena (también su cliente, `payment.person`, desde el 2026-09-26), pone la
    plataforma a las comisiones y calcula los totales de cada cliente. Llega a 1.000
    pagos por pulsación y vuelve a empezar por el primero: con más, hay que contar antes.
  - **Nunca se suman monedas distintas** (desde el 2026-09-24, #230). Nada se convierte:
    - **Inicio**, en «Este mes», da un total por moneda: «377 USD · 14 EUR».
    - **Las tarjetas de los tableros** cuentan solo la moneda del negocio y la dicen
      («287 USD»). Es `CARD_CURRENCY` en `src/constants/money-widgets.ts`: un layout no
      puede leer `CURRENCY_CODE`, y un negocio en otra moneda cambia esa línea.
    - **Los gráficos** parten cada barra por moneda, con la leyenda. Ahí aparece otra
      moneda en los tableros. `money-widgets.test.ts` falla si un widget de dinero nuevo
      suma sin separar.
    - **Los totales del cliente** son de una sola moneda: la del negocio si pagó en ella;
      si no, la de su primer pago.
  - **Ojo, funciones por evento:** una función con `objeto.upserted` **nunca corre**. Ese
    evento solo lo oyen los workflows; el oyente de las funciones atiende `created`,
    `updated`, `deleted`, `restored` y `destroyed`
    (`entity-events-to-db.listener.ts`). Medido. Hay que usar `objeto.*` o la acción
    concreta.
  - **Ojo, vaciar un importe:** un pago que deja de estar CONFIRMED vacía su
    `businessAmount`. Se escribe `{ amountMicros: null, currencyCode }`, porque Twenty
    **ignora un `null` a secas** en un campo de moneda y deja el importe viejo
    (`formatCompositeField`, medido). Lo hace `moneyWrite` (`handlers/money.ts`).
- **Totales del cliente** (desde el 2026-09-23): la persona tiene `revenueTotal` (lo
  que pagó), `commissionTotal` (lo que dejó de comisión) y `businessTotal` (neto).
  - **Qué suman:** los pagos CONFIRMED de todas sus suscripciones, con los importes
    que ya lleva cada pago. Un cliente sin pagos confirmados los tiene **vacíos, no
    en $0**.
  - **Quién los mantiene:** `sync-person-totals` (`payment.*`), como la app.
    - **Recalcula** cuando un pago nace, cambia de monto, estado, comisión, neto o
      suscripción (los dos clientes, si pasa de uno a otro), se borra o se restaura.
    - **No recalcula** si cambia otra cosa (nombre, notas, método).
    - **Ojo:** un borrado y una restauración también traen `updatedFields`
      (`deletedAt`). El filtro por campos solo se aplica a un `updated`
      (`eventMovesTotals`).
  - **Dónde se ven:**
    - un bloque **Totals** arriba de la pestaña **Subscriptions** de la persona;
    - tres columnas al final de **All People**.
  - **Quién los ve:** dueño y admin. Para el Agent son campos ocultos: Twenty le quita
    las columnas. El bloque lleva `conditionalDisplay` sobre
    `selectedRecords.0.revenueTotal.amountMicros`: al Agent ese valor no le llega, y
    el bloque no se pinta. Por lo mismo, tampoco se pinta para un cliente sin pagos.
  - **En la ficha:** **Arrange pages** oculta las tres filas que Twenty añade al
    grupo System de la ficha. Allí serían etiquetas vacías para el Agent.
  - **Historial:** los totales no salen en el timeline (sin auditoría). Cada
    recálculo deja, como toda escritura de la app, un «Actualizado por →
    Subscriptions», que Twenty agrupa.
  - **Clientes con pagos de antes:** el mismo botón **Mantenimiento → «Fill in older
    payments and customer totals»**.
- **Pagar al equipo** (dueño): desde la ficha del equipo, **Pay team
  commissions** → método, referencia, notas. Suma las PENDING del equipo, las
  reparte a partes iguales entre sus empleados activos (los centavos sobrantes
  al primero), crea un `payout` por empleado con el mismo `payoutBatch`
  (`PAY-AAAAMMDD-<equipo>`) y marca las comisiones PAID. Segunda pulsación: cero
  pendientes, nada creado. Lo pueden hacer los roles **Owner** y **Admin**: la
  función exige que quien dispara pueda escribir `payout` (por API key,
  denegado; un flag propio de la app no se puede hacer cumplir en esta
  versión). El día 1 de cada mes una tarea por equipo recuerda que hay
  pendientes. Quien está en dos equipos cobra su parte de cada bolsa, por su
  fila en cada uno.

### Inicio

**La página donde empieza el día** (desde el 2026-09-24): el primer ítem de la barra
(posición −2, delante de la Bandeja), y por eso la página de entrada de todos. Medido
en local para el Admin y para un Agent: la raíz del workspace abre Inicio.

- **Qué muestra**, cada bloque con hasta cinco filas y su total. Si un bloque enseña
  menos filas de las que cuenta, su enlace dice «Ver los N» (#231):
  - **Chats que te esperan:** conversaciones abiertas asignadas a quien mira, con el
    cliente esperando respuesta (`waitingSince`), la espera más larga primero. Solo
    con Chat instalado: sin él, el bloque no está.
  - **Tus tareas:** abiertas, vencidas («vencida») o de hoy, y al final las que no
    tienen fecha («sin fecha»), como las «Recuperar» (#231). Las demás que deja la app
    llevan la fecha del día en que las deja (#229).
  - **Tareas del equipo** (#312): tareas abiertas sin asignar, vencidas, de hoy o sin
    fecha, sobre un cliente de sus plataformas o sin plataforma. Una tarea de una
    suscripción cuenta por la plataforma de esa suscripción: un cliente que compra en
    dos tiene una en su persona, y su renovación de la otra es de la otra. Son las del embudo
    (Seguimiento, Perdido sin respuesta, Terminó la prueba, Recuperar, Ahora inactivo)
    y las que una persona dejó sin asignar; no las del dueño (reembolsos, pagar al
    equipo). **Me la quedo** la asigna a quien mira, solo si nadie la tomó antes: si
    otro se adelantó, lo dice. «Ver todas» abre la vista de tareas sin asignar.
  - **Chats sin asignar:** las conversaciones abiertas sin miembro, la espera más larga
    primero, de todas las bandejas. Solo con Chat.
  - **Leads por seguir:** los de sus plataformas y los que no tienen plataforma, en
    Lead, Cotizado o En prueba, hable con quien hable (#312); el que lleva más tiempo
    quieto primero, con **Cotizar**, **Seguimiento** y **Perdido**. Los tres son
    botones de solo icono, con título, para que no se corten los nombres.
  - **Vencen hoy o mañana** (#231): suscripciones activas de sus plataformas, con **Pago**.
  - **Pruebas que terminan en un día:** las de sus plataformas, con **Cotizar**.
  - **Clientes por renovar:** los de sus plataformas en Por renovar, con **Pago** sobre
    la suscripción que toca: la activa que vence antes, o si no, la última vencida.
  - **De qué plataformas:** las de sus equipos (miembro → Employee → Team →
    `team.platform`). Sin equipo, o con un equipo sin plataforma, todas. Un cliente
    sin plataforma sale a todos hasta que el chat, una etiqueta, una cotización o un
    pago le pone una. Una suscripción, y una tarea sobre ella, cuentan por la
    plataforma de la suscripción. Un cliente en la papelera no sale: Twenty oculta el
    enlace de su tarea.
  - **Buscar un cliente** por nombre, teléfono o email, con **Pago**.
  - **Este mes**, solo para Owner y Admin (quien puede pagar a un equipo): lo que
    entró, las comisiones y lo que queda al negocio, de los pagos confirmados del mes,
    por moneda (#230), y las ventas sin comisión por revisar (#226).
  - **Comisiones por pagar**, solo para Owner y Admin (#231): lo pendiente de cada
    equipo, por moneda. Cada fila abre el equipo.
  - **Automatizaciones**, solo para Owner y Admin (#242): los workflows de la app,
    con su nombre en el idioma de quien mira. Primero lo que hay que mirar: la
    última ejecución falló, uno programado va con retraso (sin correr en más de
    periodo y medio), uno está apagado, o uno ya no se usa. El resto se pliega en
    «Ver los N», con cuándo corrió cada uno y su último fallo de la semana. El Owner
    no puede abrir un workflow (#279): esta es su ventana. Se lee con el token de
    la app, y si falla solo cae el bloque.
  - **Equipo y plataformas**, solo para Owner y Admin (#240): poner en marcha a un
    miembro o una plataforma, sin depender del Admin. Primero lo pendiente, cada paso
    con su botón (ruta `setup`):
    - un miembro sin Employee, que vende sin comisión → **Crear empleado**, con su
      nombre, activo y sin equipo; abre la ficha para elegir el equipo;
    - un empleado activo sin equipo → abre su ficha;
    - empleados con un nombre distinto al de su miembro → **Corregir los nombres**;
    - una plataforma sin su lista y su embudo, o con los nombres en inglés →
      **Crear las vistas** o **Ponerles el nombre en español**;
    - las etiquetas que faltan en Chatwoot (cotizado, prueba, perdido y el código de
      cada plataforma en minúsculas y sin espacios, que es lo que Chatwoot acepta:
      `streambox`, no «mv play»), con lo que hace cada una. **Crear las etiquetas** solo
      le sale al Admin (#282, permiso de Aplicaciones, mirado en el servidor por la
      ruta `chat-create-labels` de Chat). Crea solo las que faltan, con su descripción,
      y escribe la nota de cada una en el espejo. El Owner ve la lista y que se lo pida
      al Admin.

    Debajo, **siempre**, cada plataforma con la comisión que aplica de verdad: su tasa
    y sus métodos, o los de la app, «(por defecto)». Antes se usaban en silencio, y
    solo el Admin veía las variables.
  - Arriba, **Nuevo cliente**, **Embudo de clientes** y **Bandeja**. Abajo, plegados,
    «¿Cómo hago…?» y el glosario de etapas. Para Owner y Admin, la ayuda explica
    también la baja de un miembro (ver «Cuando se va alguien»).
- **El orden depende de quién mira** (#231). El dueño ve primero el dinero: Este mes,
  Comisiones por pagar, Automatizaciones, Tareas del equipo, Chats sin asignar y
  después el día. Un Agent empieza por sus chats y sus tareas, y después lo del equipo
  que no tiene nadie.
- **El primer día**, con todos los bloques a cero, un aviso explica qué saldrá ahí y
  cómo empezar.
- **Chips de plataforma:** «Todas» y las de los equipos de quien mira, si son más de
  una. Filtran leads, pruebas, vencimientos, renovaciones, tareas del equipo y el mes.
- **Los botones abren el formulario o la ficha en el panel lateral**, sin salir de la
  página (`openSidePanelPage` con el componente y el registro; medido: el formulario
  de pago se abre sobre su suscripción).
- **«Hoy» y «este mes» son los de quien mira:** la página manda el principio y el fin
  de su día, y el del mes; el servidor está en UTC.
- **Con qué permisos lee:** la ruta `home-summary` lee con el token de quien mira, así
  que cada rol ve lo suyo. Como la app lee solo dos cosas: los equipos de quien mira
  (el Agent no puede leer Team) y el dinero del mes, y el dinero solo si quien mira es
  Owner o Admin (`resolveCaller`).
- **Ligera a propósito:** el sandbox tarda unos 4,5 ms por nodo. Cinco filas por
  bloque, la ayuda solo se pinta al abrirla, y nada se refresca solo: **Actualizar**.
- **Suplantando a alguien**, el nombre del ítem puede salir en el idioma de quien
  suplanta («Home»). El servidor lo traduce bien («Inicio» en es-ES, medido): es la
  caché del navegador, como en la línea base del PR1.

### El embudo

**Uno solo, sobre el cliente** (desde el 2026-09-23). Antes eran dos, de tarjetas de
Opportunity (ventas y renovaciones); ahora la etapa vive en la persona, en
`customerStatus`: Lead → Cotizado → En prueba → Activo → Por renovar → Inactivo, más
**Perdido** (un lead que no llegó a nada) y **Bloqueado** (no venderle más).

| Evento | Desde | A |
|---|---|---|
| Conversación nueva o enlazada | sin etapa, Lead; Perdido, solo si la conversación empezó después de perderlo | Lead |
| Etiqueta `cotizado` / `prueba`, o «Quote sent» | sin etapa, Lead, Cotizado, En prueba, Inactivo, Perdido | Cotizado / En prueba; la cotización se guarda siempre |
| Etiqueta `perdido`, «Mark lost», o lead parado el doble de `LEAD_STALE_DAYS` | Lead, Cotizado, En prueba | Perdido, con motivo; si lo decide el barrido, tarea «Perdido, sin respuesta» para el equipo |
| Pago de 0 | los mismos que una cotización | En prueba |
| Pago > 0 | todo salvo Bloqueado | Activo; Por renovar sigue ahí si otra suscripción pagada suya está por vencer |
| Vence pronto (recordatorio) | Activo | Por renovar |
| Vencida | Activo, Por renovar | Por renovar, y tarea «Recuperar» para el equipo |
| `GRACE_DAYS` sin nada activo | Activo, Por renovar | Inactivo, y tarea «Ahora inactivo» para el equipo |
| Una prueba termina sin compra | En prueba | se queda en En prueba, y tarea «Terminó la prueba» para el equipo |
| A mano (kanban o ficha) | cualquiera | cualquiera; **Bloqueado, solo así** |

- **Reglas:** las etiquetas nunca tocan Activo, Por renovar ni Bloqueado. Salir de Perdido
  borra el motivo (el timeline lo conserva). A un Bloqueado no se le cotiza ni se le
  cobra: las rutas lo rechazan y «Payment received» salta su pago (#224).
- **Dónde vive:** la tabla, en `handlers/stages.ts` (`nextStage`), probada entera; la
  aplica `handlers/funnel.ts`.
  - Son las mismas funciones `funnel-*` que llaman los workflows: se cambió su cuerpo,
    no los workflows (un paso ejecuta su función por id). **No hizo falta Reinstall.**
  - En los workflows ya instalados, algunos pasos conservan su nombre viejo («Open the
    renewal opportunity», «Mark the renewal at risk», «Move the card»). Es cosmético.
- **Sin responsable** (desde el 2026-09-26, #312): el equipo trabaja por turnos, así que
  el cliente es del equipo de su plataforma y cualquier agente de ella lo atiende. El
  campo `customerOwner` se borró. Quien tiene la conversación es quien habla ahora con
  el cliente, y quien registra un pago es el vendedor de ese pago (su comisión); ninguno
  de los dos «se queda» el cliente. Las tareas que deja el embudo salen sin asignar, en
  «Tareas del equipo».
- **Plataforma:** solo si la persona no tiene, la primera que se sepa (desde el
  2026-09-24):
  - **del chat**: una etiqueta con el código o el nombre de una plataforma («enlinea»,
    «mv-play»), y si no, la marca de la bandeja por la que escribió. Se comparan sin
    mayúsculas, acentos ni signos; un texto que casa con dos plataformas no dice nada;
  - si no, la de la suscripción, o la del paquete cotizado.
- **Fecha de etapa** (`stageChangedAt`): la escribe el embudo con la etapa.
  - Un cambio a mano lo fecha `sync-person-stage`, con el token de quien lo hizo: el
    timeline guarda una sola entrada, la suya (medido).
  - Cada cambio de etapa, a mano o del embudo, cierra también las tareas de la app
    sobre la etapa que el cliente dejó (ver *Tareas y notas*).
  - Por API key no hay usuario, y firma la app.
- **Vistas en People:**
  - **Customer funnel**: kanban que cuenta personas; Perdido y Bloqueado son columnas
    ocultas. Está arriba en la barra lateral, donde estuvo «Mi embudo» hasta #312.
  - **Lost leads**, con el motivo.
  - **Leads** = Lead, Cotizado y En prueba; **Customers** = Activo, Por renovar e
    Inactivo; **Blocked**.
  - **Clientes · CODE** y **Embudo de clientes · CODE**, una pareja por plataforma: las
    crea Arrange pages, o el dueño desde su Inicio.
- **Ficha:** Arrange pages pone primero en General la etapa, la plataforma, la fecha,
  la cotización y el motivo.

**Pasar de las tarjetas a los clientes** (una vez por workspace, el admin):

1. Aplicar la versión con el embudo en la persona.
2. **Mantenimiento → «Move the funnel to the customers»**. Cada persona toma de sus
   tarjetas:
   - un Activo con una tarjeta de renovación abierta → Por renovar;
   - un Lead → la etapa de su tarjeta de venta abierta más nueva; sin ninguna abierta
     y la última perdida → Perdido, con su motivo;
   - solo si están vacíos: plataforma, cotización y fecha. El dueño de la tarjeta no
     pasa: nadie es responsable de un cliente (#312).
   - **No toca** Inactivo ni Bloqueado, ni un Activo salvo para pasarlo a Por renovar.
   - Es idempotente: la segunda pulsación no escribe nada.
   - Informa de los que conviene mirar a mano, como un Activo con una tarjeta de venta
     abierta.
3. Revisar los números del informe.
4. **Desactivar Opportunities**: Data model → Opportunities → Settings → *Deactivate*.
5. **Quitar el widget «Opportunities» de la ficha de People**: Data model → People →
   Layout → **Customize**, seleccionar el widget, la papelera y **Save**.
6. **Install** y **Arrange pages**.

**Qué hace desactivar Opportunity en 2.41** (prueba S9, medida en local el 2026-09-24):

- **Pantallas:** la saca de la barra lateral y de las pantallas.
- **API:** **no** la saca. Las consultas que la nombran siguen funcionando, así que
  nada se rompe; el botón de migrar también corre después (y no escribe nada: es
  idempotente).
- **`plan`:** el de las dos apps sigue diciendo «No changes». Twenty guarda la
  desactivación como `overrides` del objeto, no en `isActive`.
- **Ficha de la persona:** conserva la sección «Opportunities», con las tarjetas viejas,
  que se abren y se editan en el panel lateral. Por eso el paso 5.
  - **No sirve desactivar el campo «Opportunities» de People.** La sección queda como
    un «No field configured» vacío.
  - Además, desactivar una relación **borra los view fields que la usan, en los dos
    lados**, y reactivarla no los devuelve: el siguiente `apply` tuvo que recrear los
    seis `pointOfContact` de las vistas de Opportunity.
- **Save del editor de fichas:** reescribe la configuración de los widgets de la app en
  esa ficha (les añade `__typename`). El `conditionalDisplay` se conserva: el bloque
  de totales sigue oculto al Agent. El siguiente `apply` la deja como dice el manifiesto.

Mientras Opportunity esté activa conserva sus datos y sus vistas. «My pipeline» salió
de la barra lateral, y se retiró el comando de chat «Crear oportunidad».

### Tareas y notas

La app deja tareas de Twenty con sus destinos (persona y suscripción), **sin asignar**:
son del equipo de la plataforma del cliente y salen en «Tareas del equipo» del Inicio de
cada agente de esa plataforma, donde uno las toma con **Me la quedo** (#312). Cada
movimiento automático del embudo deja la suya, con la fecha del día, para que el cliente
no salga del Inicio y del embudo en silencio (#229):

| Tarea | La deja | Sigue en pie mientras el cliente esté en |
|---|---|---|
| «Seguimiento: …» | *Stale leads*, lead parado `LEAD_STALE_DAYS` (vence al día siguiente) | ninguna: cualquier cambio de etapa la cierra |
| «Perdido, sin respuesta: …» | *Stale leads*, al doble, al darlo por perdido | Perdido |
| «Terminó la prueba: …» | el barrido de suscripciones, si una prueba termina y sigue En prueba | En prueba |
| «Recuperar: …» | *Subscription expired*, sin fecha | Por renovar |
| «Ahora inactivo: …» | *Churn*, al pasarlo a Inactivo; dice también que se le intente recuperar | Inactivo |

- **Se cierran solas.** Un cambio de etapa, a mano o del embudo, cierra
  (`sync-person-stage`) las que ya no siguen en pie: el lead cotizado ya no tiene el
  «Seguimiento» automático al lado del que escribió el agente, y el cliente que paga no
  deja su «Recuperar» abierto.
- **Con dos límites:** solo las que dejó la app —Twenty guarda quién escribió cada
  tarea, y la del agente sigue siendo suya aunque diga lo mismo— y solo las que nadie
  empezó: una tarea en curso la cierra quien la lleva.
- **Siempre con la persona como destino:** es lo que las pone en el Inicio de su
  plataforma, y en Twenty 2.43 lo que las deja a la vista por herencia (#307).
- **Del dueño:** «Pagar comisiones: …» (día 1) y «Crear empleado para …» (una venta de
  alguien sin Employee, que no generó comisión), con la fecha del día. Se asignan al
  miembro de la variable `OWNER_EMAIL`, y sin ella quedan sin asignar: una función sin
  nadie detrás no puede preguntar quién tiene el rol Owner.
- Son idempotentes por título mientras la tarea siga abierta. El agente deja las suyas
  con **Follow-up task** desde el cliente, y son de quien lo pulsa.

### El nombre de un empleado

Un empleado con miembro se llama como su miembro (#240): lo mantiene
`sync-employee-name`, que escucha `employee.*` y le pone el nombre del miembro al
nacer, al enlazarlo o si alguien lo cambia a mano. Antes se escribía a mano y se
desviaba («Agente AUD» dos veces, un «Agente QA» que era otra persona). Un miembro
sin nombre no cambia nada: un email no es un nombre que copiar.

Las **notas privadas** de la bandeja de Chatwoot no se espejan en *Notes*:
llegan como mensajes con `isPrivate` y se ven en amarillo dentro del hilo de la
conversación, fuera de las transcripciones. No las busques en Notes.

### Cuando se va alguien

**Antes de quitarle en Configuración → Miembros** (#228), el dueño abre ⌘K → **Dar de
baja a un miembro**. Lo ven Owner y Admin, y la ruta `offboard-member` vuelve a
comprobar el rol.

1. **Quién se va.** Al elegirle se ve lo que deja (sus clientes no: son de su
   plataforma, #312):
   - sus tareas abiertas;
   - sus conversaciones abiertas, pendientes o pospuestas (solo con Chat);
   - sus equipos;
   - lo pendiente de comisiones en esos equipos.
2. **Si debe cobrar su parte, primero se paga al equipo.** «Pagar comisiones del equipo»
   reparte lo pendiente entre los empleados **activos** en ese momento. Una vez
   desactivada su fila, su parte va a los demás. El formulario lo avisa; decide el dueño.
3. **A quién se lo pasa.** A otro miembro, o a nadie: entonces sus tareas salen en
   «Tareas del equipo» y sus conversaciones en «Chats sin asignar», en el Inicio. Se
   confirma con un segundo clic, y se hace esto:
   - **sus tareas abiertas** cambian de asignado; las hechas no se tocan;
   - **sus conversaciones abiertas**, pendientes o pospuestas cambian de agente, hasta
     200 de una vez. Se escriben con el token del dueño, así que Chat lleva el cambio a
     Chatwoot firmado por él. Si la otra persona nunca abrió la Bandeja, no tiene agente
     en Chatwoot: Chat devuelve la conversación a quien se va, y queda sin asignar al
     quitarle;
   - **sus filas de empleado** se desactivan, no se borran: sus comisiones apuntan a
     ellas.
4. **Quitarle en Configuración → Miembros**, que no se puede deshacer y es del dueño.
   Después, `chat-member-removed`:
   - lo saca de la cuenta de Chatwoot, y con eso de las bandejas y los equipos, y
     desasigna lo que tuviera allí;
   - vacía su nombre en las conversaciones del espejo;
   - olvida su token.

   Su usuario de Chatwoot se conserva, así que sus mensajes siguen firmados. A un
   administrador de Chatwoot no se le quita solo.
5. **Lo que queda.** Sus avisos sin leer pasan a «Avisos del equipo» (Twenty vacía el
   destinatario). Sus comisiones y liquidaciones siguen en su fila desactivada.

### Cómo se rellenan las plantillas

El formulario del paso no puede cambiar según la plantilla elegida (techo de
la plataforma), así que la app rellena hasta seis variables sola:

- **Con nombre** (`{{customer_name}}`, `{{monto}}`, `{{paid_until}}`…): por
  significado, en inglés o español, con o sin guiones bajos. Los sinónimos
  están en `handlers/automations/catalog.ts` (`SYNONYMS`).
- **Numeradas** (`{{1}}`, `{{2}}`) o con un nombre que no se entiende: por
  posición. Pago recibido: cliente, monto, servicio, fecha de vencimiento.
  Recordatorio: cliente, servicio, fecha de vencimiento, días restantes.

Las fechas van como `2026-12-10` (`expiresOn`), el monto como `55` (`amount`,
para plantillas que ya traen el `$`) o `55 USD` (`amountFormatted`, para los
mensajes de texto); las duraciones como `16 meses` o `2 horas`
(`durationText`) y lo que queda como `90 min` o `3 d` (`timeLeft`).

**En la Bandeja de Chat** (desde el 2026-09-26), al elegir una plantilla aprobada en
el selector de «Enviar», la plantilla sale ya rellenada con lo que la app sabe del
cliente, por la ruta `template-values`. El agente ve el mensaje entero y puede cambiar
cualquier valor antes de enviar; la ruta solo lee.

- **Las variables con nombre** se rellenan por significado, con los mismos sinónimos
  que los workflows (`handlers/template-values.ts`).
- **Las numeradas** siguen el orden de la tabla de arriba si el nombre o el texto de
  la plantilla dicen pago (pago recibido) o vencimiento (recordatorio). Si no dicen
  nada, solo el `{{1}}`, con el nombre del cliente.
- **Qué se usa:**
  - el nombre del cliente;
  - de la suscripción que renovaría un pago —o de su prueba, si está probando—: el
    servicio, el vencimiento y los días que quedan;
  - el monto del último pago confirmado o, si no hay, lo cotizado.
- **Lo que no se sabe se deja vacío**, y una variable con nombre nunca toma el valor
  de su posición.

### Nombres

Cada registro que crea la app lleva su etiqueta rellena (`Ana Pérez · MV PLAY ·
MV PLAY IPTV`, `3 meses · 55 USD · 55 USD · 2026-09-10`, `12 meses · 85 USD + 4
meses gratis`, `2 horas · Prueba`, `10% · 5.50 USD · ENLINEA`), y unas funciones
por evento la rellenan también cuando se crea a mano.

- **En español**, la lengua del negocio (#237): un nombre es un dato, y Twenty lo
  enseña como se escribió, mire quien mire. Los títulos de las tareas que deja la
  app, también («Seguimiento: …», «Recuperar: …», «Pagar comisiones: …»).
- **El dinero, en un solo formato**: `15 USD`, la cifra y la moneda, como en las
  páginas de la app. Antes los nombres decían `$15` y el formulario de al lado
  `15 USD`.
- **Un paquete hecho a mano** toma el nombre de la convención
  (`sync-package-name`, en `pricePackage.*`) mientras el nombre sea el de la app:
  vacío, o el que la convención daba a sus valores de antes. Nace con los valores
  por defecto del objeto («1 mes · Prueba») y cambia al rellenarlo; un nombre que
  escriba alguien se queda.
- **Lo de antes**: Ajustes → Mantenimiento → **Pasar al español los datos
  antiguos** (`translate-data`) renombra las tareas abiertas que dejó la app y los
  paquetes que nombró en inglés. Lo que escribió alguien, y lo que ya es historia
  (tareas cerradas, pagos, comisiones), se queda como está. Pulsarlo dos veces no
  hace nada más. Mientras tanto, una tarea abierta con el título inglés cuenta como
  la misma que su versión española: no se duplica.

**Nombra servicios y planes con la plataforma dentro** («ENLINEA IPTV»,
«ENLINEA · 3 devices»). Los formularios del agente encadenan servicio → plan
→ paquete, pero las fichas, las vistas, los dashboards y el selector de
relaciones de Twenty muestran el nombre solo: ahí, dos planes llamados «3
devices» son indistinguibles. Las semillas ya vienen así.

## 5 · Probar

Con el stack local, las semillas cargadas y las automatizaciones instaladas.
Verificado el 2026-09-10 en local, en claro y en oscuro; el embudo del cliente
(pasos 1 a 8), el 2026-09-23.

1. Un desconocido escribe (o se crea una `chatConversation` con una Person sin
   etapa) → run *Lead from chat*: la persona pasa a **Lead**, sin responsable.
2. Etiqueta `cotizado` en la conversación → run *Chat labels move the funnel*:
   **Cotizado**. En un cliente Activo, la etiqueta no lo mueve.
3. **Quote sent** en la persona con un paquete → **Cotizado** con paquete, monto y
   plataforma.
4. **Mark lost** → **Perdido** con motivo; el botón desaparece.
5. **New subscription** (empieza en la cotización) con un paquete > 0 → pago
   aplicado; la persona pasa a **Activo** con `customerSince` y el motivo de pérdida
   borrado. Con «1 day · Trial» → **En prueba**, sin
   comisión, run *Trial started*.
6. `funnel-open-renewal` por HTTP, o **Test** en *Subscription expiring soon* →
   **Por renovar**.
7. `funnel-move-by-subscription` con `AT_RISK` (lo que manda *Subscription
   expired*) → sigue en **Por renovar**; `create-task` «Recuperar» → sin asignar, en
   «Tareas del equipo».
8. `funnel-move-by-subscription` con `CHURNED`, o `funnel-churn` con `graceDays: 0` →
   **Inactivo** (con `funnel-churn`, y la tarea «Ahora inactivo: …»). `funnel-stale-leads`
   con `staleDays` pequeño → tarea «Seguimiento: …» sin asignar; al doble →
   **Perdido** (no response), la tarea «Perdido, sin respuesta: …» y el «Seguimiento» DONE
   (lo cierra `sync-person-stage` con el cambio de etapa).

Del 3 al 8, verificado el 2026-09-23 en local (formularios en el navegador y rutas por
HTTP). El 1 y el 2 necesitan Chatwoot y quedan cubiertos por las pruebas unitarias.

9. `remind-commissions` → tarea «Pagar comisiones: <equipo>» por equipo con
   pendientes; repetir no duplica.
10. Team con dos empleados activos y comisiones pendientes → **Pay team
    commissions** → dos payouts con el mismo lote y suma exacta al centavo,
    comisiones PAID. Repetir → nada.
    - **La plataforma desde el chat:** marca «MV PLAY» en una bandeja → conversación
      nueva de una persona sin plataforma → Lead de MV PLAY; con la etiqueta «enlinea»
      en la conversación → ENLINEA, que gana a la marca. Arrange pages → notas en
      «cotizado» y «enlinea», nada en «vip», y cuatro vistas por plataforma; la segunda
      pulsación no crea nada. Verificado el 2026-09-24 en local, sin Chatwoot y con
      personas sin teléfono.
    - **Un miembro en dos equipos, uno por plataforma:** un pago con tarjeta en una
      suscripción de cada plataforma → cada comisión en la bolsa de su equipo, y el
      «Registered by» del pago es la fila de ese equipo. Verificado el 2026-09-24 en
      local, con el admin en dos equipos y un Agent suplantado en uno.
11. Abrir cada workflow y pulsar cada paso. Ningún chip «Not Found», ningún
    «Select a field from a previous step» ni «Select a Company», y los
    valores de las condiciones a la vista (Expired, Active, Lead). Los chips
    dicen qué dato llevan: «Person» en los avisos, «Conversación» en los del
    chat, «Subscription» dentro de los bucles. El método de pago de *Pay team
    commissions* se elige de una lista. Tres restos, a propósito:
    - «Subscription Id» en el Describe de *Trial started* y «Person Id» en la
      condición de los dos *Lead from chat*: así rotula Twenty la columna de
      la relación.
    - Los valores de *Stage* en mayúsculas (QUOTED, LOST, AT_RISK): el `enum`
      del SDK no lleva etiquetas.
    - La segunda condición de *Welcome new customer* (ver «Trampas
      encontradas»).

Los barridos (*Subscription sweep*, *Stale leads*, *Churn*, *Commissions to pay*)
se prueban a mano con **Probar** en su workflow, como el dueño o el Admin. Ya no
tienen ruta HTTP (#218): aceptaban parámetros libres —`graceDays: 0` pasaba a
Inactivo a todos los clientes por renovar— desde cualquier sesión.

Las rutas cuelgan de `/s/subscriptions/` y exigen autenticación:
`onboard-customer`, `register-payment`, `apply-payment`, `find-expiring`,
`describe-subscription`,
`funnel-open-lead`, `funnel-sync-labels`, `funnel-move`, `funnel-apply-payment`,
`funnel-open-renewal`, `funnel-move-by-subscription`, `create-task`,
`template-values` (los valores de una plantilla para la bandeja de Chat; solo
lee), `seed-examples`, `automations` (las acciones `install` y `reinstall` de esta
última exigen sesión de persona), `setup` (los pasos de «Equipo y plataformas»,
solo Owner y Admin). **Sin ruta**, solo como acción de workflow o
cron: `sweep`, `funnel-stale-leads`, `funnel-churn`, `remind-commissions` y
`mark-reminder-sent`; y en Chat, `chat-notify-message` y `chat-notify-template`.
Tampoco tiene ruta, desde #226, `accrue-commission`: relanzada a mano, se daba
la venta a quien la llamaba, y lanza un error cuando falla, así que el paso sale
en rojo. **Pagar al equipo** (desde #227) ya no es un workflow: es el
formulario de la app sobre la ruta `pay-team` (solo Owner y Admin), que enseña
el plan y paga solo lo que enseñó (`handlers/pay-plan.ts`).

## Trampas encontradas

**Toast «Invalid workflow operation» al enviar un formulario de workflow** (ya no
queda ninguno: *Pay team commissions* pasó a ser un formulario de la app, #227). Aparece a veces justo después de *Submit* y el
run sale COMPLETED igual. Es de Twenty: el front
intenta guardar los valores del formulario en el run
(`updateWorkflowRunStep`) cuando la acción de la app ya terminó, y el servidor
lo rechaza («Cannot update steps of a completed or failed workflow run»,
`workflow-run.workspace-service.ts`). Pasa porque nuestras acciones tardan
menos que el segundo viaje del front. Inofensivo.

**Los selectores de un paso FORM no filtran.** Ver «Nombres» arriba. El
formulario es estático: no hay forma de que el plan dependa del servicio
elegido. Es una de las razones por las que los formularios del agente son de
la app (§4), que sí encadenan servicio → plan → paquete.

**Una relación de una relación llega en `null`.** El GraphQL del workspace
resuelve un salto (`payment.subscription`), no dos
(`payment.subscription.person`). Los cargadores de `handlers/records.ts`
componen consultas de un salto; no lo «arregles» anidando más.

**Widgets de relación en las fichas.** Un widget `FIELD` en modo tabla pinta
chips, no filas. Cada tabla de relación es una vista `TABLE_WIDGET` propia
(`views/widget-*.view.ts`) con filtro `isCurrentRecordSelected`, atada al
widget por `viewId`; así no aparece en los selectores de vistas del objeto.

**Un campo añadido a un objeto que ya existe cae al final.** Twenty le crea
solo su view field en cada vista del objeto (grupo «System» en la ficha,
última columna en las listas) y el `defineViewField` del manifiesto se
rechaza como duplicado; en una instalación limpia no pasa porque la vista y el
campo nacen juntos. El instalador lo recoloca (§3). Y una vista de la app que
se desactiva a mano no se vuelve a crear con el mismo `universalIdentifier`:
hay que darle uno nuevo (y al ítem de navegación que la apunta).

**La copia del SDK que corre en el ejecutor no es la de la app.** Los handlers
no deben leer `STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.*.views` en tiempo de
ejecución: allí puede faltar y se resuelve a `undefined` sin error (la primera
versión del instalador de layouts no encontraba la ficha por eso). Se buscan
las vistas por objeto y tipo.

**Cambiar el tipo de un ítem de navegación se rechaza.** De `VIEW` a `OBJECT`
hay que darle un `universalIdentifier` nuevo; el viejo se destruye.

**Un filtro de trigger con `before`.** El filtro `before.customerStatus IS
LEAD` de «Welcome new customer» funciona (verificado con un run real), pero un
lado derecho que resuelve a `null` cambia de operando en silencio
(`resolve-filter-value-and-operand.util.ts`): probá cada filtro nuevo con un
run de verdad, no solo en el editor. Y el editor no lo sabe mostrar: para un
disparador de actualización solo genera `properties.after.*`, así que esa
condición se ve como «Select a field» (con el valor «Lead» a la derecha). Es
la única; se deja así a propósito.

**Un «Not Found» en el editor no rompe la ejecución.** El run resuelve cada
`{{paso.ruta}}` contra los valores reales; el editor, contra los esquemas de
salida, y si no puede pinta «Not Found» o un «Select a field» en blanco. Tres
formas de provocarlo desde el instalador, las tres corregidas: un campo RECORD
de formulario referenciado sin `.id`, una salida que la acción devuelve pero
no declara (`isTrial` de `apply-payment`) y un bucle sobre la lista de una
acción, cuyo elemento Twenty no conoce. Aparte, una condición SELECT sin
`fieldMetadataId` sale con el valor en blanco y un campo RECORD sin
`placeholder` dice «Select a Company». `yarn validate:definitions` comprueba
cada variable del catálogo con las reglas del editor; el resto se mira
abriendo el workflow y pulsando cada paso.

**Los bucles recorren un *Search Records*, no la lista de la acción.** De un
array declarado Twenty guarda solo «es un array» (`docs/pendientes.md`), así
que `find-expiring-subscriptions` devuelve también `subscriptionIds` y un
paso nativo «Search subscriptions» (`id` en esa lista, por `expiresAt`,
límite 200) trae las suscripciones que recorre el bucle. El editor conoce el
objeto: `currentItem.id` en una entrada de registro dice «Subscription». El
filtro va dentro de un grupo raíz AND porque el editor solo pinta los de ese
grupo. Un filtro sobre un campo que el run no encuentra se cae sin error y el
grupo vacío devuelve todo (comprobado: 7 suscripciones de 7), así que el
instalador no crea el workflow si no encuentra `subscription.id`. Con la lista
vacía el filtro compila a un UUID que no existe y la búsqueda devuelve cero.

**Una entrada `record` puede ser de otra app.** El editor busca el
`objectUniversalIdentifier` entre todos los objetos del workspace; si no lo
encuentra pinta un campo de texto, sin error, y nada lo valida al aplicar.
`funnel-open-lead` y `funnel-sync-labels` declaran así la conversación de
chat-app (`CHAT_CONVERSATION_OBJECT`), y su chip dice «Conversación».

**Un `enum` vacío pinta su primera opción.** El desplegable de una entrada
con `enum` no tiene placeholder, así que vacía se ve con el primer valor. Por
eso `lostReason` de `funnel-move` es texto (la acción sigue validándolo) y
*Quote sent* ya no aparenta mandar «PRICE».

**Un desplegable de formulario va atado a un campo existente.** Un campo
SELECT de un FORM guarda `settings: { selectType: 'EXISTING_FIELD',
selectedFieldId }` y entrega el valor de la opción (`ZELLE`, `NO_RESPONSE`),
lo mismo que antes se tecleaba. Sin `selectedFieldId` el formulario lo omite
(`WorkflowEditActionFormFiller.tsx`): si el instalador no encuentra el campo,
lo deja como el texto de antes. Al rellenarlo, Twenty pinta la etiqueta y las
opciones del propio campo («Method», «Lost reason»), no la del formulario.

**Un paso de bucle sin `nextStepId` queda fuera del bucle.** Al crear por la
API los pasos de un ITERATOR, cada uno se inserta delante del nodo que cierra
el bucle (`loopConnection` en el instalador). Sin eso Twenty cuelga el paso de
su padre como una segunda rama (`insert-step.ts`) y el ejecutor lo deja fuera
del bucle (`get-all-step-ids-in-loop.util.ts`): corre cuando la lista ya
terminó, sin elemento. Así estuvo instalado hasta el 2026-09-11: «Open the
renewal opportunity» fallaba siempre con «subscription is required» y la
tarjeta de renovación no se abría desde el recordatorio.

**El cron corre en el worker**, que desde 2026-10 vive dentro del proceso del servidor.
Cambiar el patrón exige reiniciar `twenty-server`. Los
crons por minutos van con `type: MINUTES` (1..60); «el día 1 de cada mes» solo
se puede decir con `type: CUSTOM` y un patrón.

**i18n.** `yarn translations:extract` llama al extractor del SDK
(`twenty dev:translations-extract --locale es-ES`). Hasta el 2026-09-17 era un
envoltorio propio, porque el extractor no bajaba a los campos embebidos en los
objetos; el SDK 2.41 ya los recorre y el envoltorio se retiró (#146). Comprobado
entonces: el extractor solo saca los mismos 65 `fieldMetadata.label` y 33
`fieldMetadata.description`, sin perder ni vaciar ninguna traducción, y dos
corridas seguidas dejan los catálogos idénticos. `validate:definitions` corta si
`es-ES.json` tiene huecos. Lo que
**no** se puede traducir con el registro de esta versión: opciones de SELECT,
descripciones de logic functions, etiquetas de acciones de workflow, etiquetas
de variables y los nombres de los workflows instalados. Se quedan en inglés a
propósito.

**El extractor solo lee los ficheros de componente**, sin seguir sus `import`
(medido el 2026-09-25). Un `t('…')` o un `msg('…')` que viva en `src/ui/*` no
llega al catálogo, y el extractor borra además su clave. Por eso las palabras de
un módulo compartido se nombran también en un componente:
`STAGE_WORDS_FOR_THE_CATALOG` en Inicio y `ROUTE_WORDS_FOR_THE_CATALOG` en el
alta. Una prueba vigila que cada lista coincida con su módulo.

**Los mensajes de las rutas** (errores, `skipped` y avisos) siguen en inglés,
que es lo que enseña una ejecución de workflow. Al lado viaja un código con sus
valores (`handlers/messages.ts`): `errorMessage`, `skippedMessage` y
`warningMessages`. Las páginas los dicen en el idioma de quien mira
(`ui/route-messages.ts`), en forma impersonal para no chocar con el voseo de los
formularios ni con el tuteo del panel. Si llega un código que no conocen,
enseñan el inglés. Los errores técnicos (excepciones del servidor) no llevan
código.

**Después de añadir objetos en una app, el esquema cacheado del rol de la app
puede no verlos** («Query has no field …» desde una función). Vaciar la caché y
reiniciar servidor y worker, igual que en CI.
