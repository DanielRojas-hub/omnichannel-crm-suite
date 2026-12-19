# Twenty 2.43: si se puede subir y qué aprovechar desde 2.41 — 2026-09-26

> **Actualización, 2026-09-27.** Lo de abajo es la foto del 26 a las 14:45Z. Desde
> entonces:
>
> - **Ya está publicado.** Ese mismo día, entre las 19:54 y las 19:59Z, salieron
>   `twenty-ui`, `twenty-client-sdk` y `twenty-sdk` 2.43.0 en npm, y la imagen
>   `twentycrm/twenty:v2.43.0` (con 2.42, la primera había sido la `.2`). Release en
>   GitHub sigue sin haber, pero de 2.42 tampoco la hubo, y se subió igual.
> - **Para subir sigue haciendo falta lo mismo** (§1): fusionar antes el arreglo del
>   §3.1 (#305), y los pasos irreversibles del §3.3 y del §7.
> - **El §2.1 ya está arreglado** (#303, cerrado): #310 le dio VIEWS al rol de
>   funciones y #330 corrigió los comentarios. Railway está en 2.42.6 desde el 26, y
>   allí «Arrange pages» funcionó el 27.
> - #304–#308 siguen abiertos.

El 2026-09-26 salieron los tags `twenty/v2.43.0` y `sdk/v2.43.0`. Este documento
responde a tres preguntas:

1. ¿Se puede subir ya?
2. ¿Qué rompe, y qué hay que tocar en nuestro código?
3. ¿Qué cambió desde `twenty/v2.41.0` (lo que tiene Railway) que sirva para
   arreglar o mejorar las apps?

Sigue a [twenty-2.41-oportunidades.md](twenty-2.41-oportunidades.md). La subida a
2.42.6 en local (#301) no tuvo revisión de oportunidades: va aquí.

## Cómo leer esto

- **Qué se leyó:**
  - los 392 commits del rango: 230 de 2.41.0 → 2.42.0 y 162 de 2.42.0 → 2.43.0. Los
    7 parches de 2.42.6 también están en 2.43.0;
  - de los que podían tocarnos, el PR y el código;
  - el diff de `twenty-sdk`, `twenty-shared/src/application`, `twenty-client-sdk`,
    `twenty-ui` y `twenty-front-component-renderer` entre `v2.42.6` y `v2.43.0`.
- **Qué se midió:** consultas de solo lectura al Twenty local (2.42.6), marcadas
  como *medido*.
- **Qué no se probó:** lo que es deducción va como **(inferencia)**.
- Las rutas `vendor/twenty/...` son del tag que se indica.
- La publicación se miró a las 14:45Z.

**Issues:** #303–#308.

**Resumen.**

- **Todavía no se puede subir.** El tag existe, pero no hay imagen `v2.43.0`, ni
  paquetes npm 2.43.0, ni release en GitHub (§1).
- **2.42 ya nos rompe dos cosas en el local**, y romperá lo mismo en Railway al
  desplegar:
  - «Arrange pages» y las vistas por plataforma (§2.1);
  - la nota de voz (§2.2).
- **2.43 rompe en silencio el puente entre las dos apps** (§3.1), además de dos
  imports de twenty-ui (§3.2).
- **2.43 activa el reparto por registro** sin vuelta atrás. Hay que mirar las
  tareas que crean las apps sin destino (§3.3).
- **Oportunidades:**
  - `defineHealthCheck` (§4.1);
  - el micrófono declarado (§2.2);
  - un camino posible para #216 (§3.3);
  - un informe de upstream que ya se puede cerrar (§5).
- **De nuestras limitaciones conocidas, casi ninguna cambia** (§6).

---

## 1. ¿Se puede subir ya?

**No.** Medido el 2026-09-26 a las 14:45Z. Esa tarde salió todo menos la release:
ver la actualización del principio.

| Pieza | Estado |
|---|---|
| Tags `twenty/v2.43.0` y `sdk/v2.43.0` | Existen, en el mismo commit (`87339fe7`, 10:42Z) |
| Imagen `twentycrm/twenty:v2.43.0` | No existe: la última es `v2.42.6` |
| `twenty-sdk`, `twenty-client-sdk`, `twenty-ui` 2.43.0 en npm | No existen: `latest` es 2.42.0 |
| Release en GitHub | No existe |

Con 2.42, el tag salió el 09-23 a las 14:57Z, y npm y la imagen el 09-24. La
primera imagen fue `v2.42.2`, no la `.0`. Lo esperable es algo parecido
**(inferencia)**.

Cuando salga, **se puede subir** (§3.2 y §7), con tres condiciones:

- el arreglo del §3.1 tiene que estar fusionado antes;
- el SDK y twenty-ui 2.43 solo funcionan con un servidor 2.43 (§3.2);
- la subida tiene pasos irreversibles (§3.3 y §7).

**Medido en local:** la consulta previa que pide
[#26451](https://github.com/twentyhq/twenty/pull/26451) no devuelve filas. No hay
versiones ACTIVE duplicadas ni versiones sin padre.

---

## 2. Lo que 2.42 ya cambió (local en 2.42.6; Railway, al desplegar)

### 2.1 VIEWS se cruza con el rol de la app — «Arrange pages»

**Qué cambió.** [#24349](https://github.com/twentyhq/twenty/pull/24349) y
[#26442](https://github.com/twentyhq/twenty/pull/26442) hacen que, con un token
delegado (usuario + app), el permiso VIEWS sea la intersección de los dos roles.

- Está en `permissions.service.ts`, `userHasWorkspaceSettingPermission` (v2.42.6):
  `checkRolesPermissions({ intersectionOf })` exige que **todos** los roles
  tengan el permiso.
- En 2.41 solo contaba el rol del usuario.

**Medido en local.**

- El rol de funciones de Subscriptions tiene `canUpdateAllSettings = false` y solo
  el permiso WORKFLOWS (`default-role.ts`).
- Las mutaciones de vistas del instalador van con el token delegado del admin:
  - `layouts.ts`: `updateViewField` y `updateViewFieldGroup`;
  - `platform-views.ts`: `createView`, `updateView`, `destroyView`,
    `createViewFilter` y `createViewSort`.

**Sin medir en vivo.** Hoy no hay nada que colocar, y sin trabajo esas funciones
no mandan ninguna mutación. Por eso el Reinstall de #301 pasó.

**Qué se puede hacer.** Dar VIEWS al rol de funciones de Subscriptions y medir
antes y después. Issue #303.

### 2.2 El micrófono de los front components pide aprobación

**Qué cambió.** [#26303](https://github.com/twentyhq/twenty/pull/26303):

- micrófono y cámara necesitan una aprobación para todo el workspace, y solo la
  puede dar quien tenga APPLICATIONS (`FrontComponentMediaPermissionModal`);
- una app lo puede declarar en `defineApplication({ requestedCapabilities })`;
- si la app se instala con el CLI (`sourceType` local), el servidor la concede
  al sincronizar (`resolve-synced-application-capabilities.util.ts`).

**Medido en local.** Chat tiene `grantedCapabilities = {}`. La nota de voz
(`ChatComposer.tsx:558`) queda bloqueada para un Agent hasta que un admin la
apruebe **(inferencia: no se probó en pantalla)**.

**Qué se puede hacer.** `requestedCapabilities: ['microphone']` en
`apps/chat-app/src/application-config.ts`. Issue #304.

### 2.3 Otros cambios de 2.42 que conviene saber

- **`dev:generate-client` con el SDK 2.42 no funciona contra Railway (2.41).**
  [#26439](https://github.com/twentyhq/twenty/pull/26439) cambia
  `generateApplicationToken` por `applicationCoreGraphqlSchema`, que 2.41 no
  tiene (comprobado con `git grep`). El typecheck con el cliente generado, solo
  contra `tcs`.
- **Reinstall más limpio.** [#26280](https://github.com/twentyhq/twenty/pull/26280)
  vacía la caché de cron al borrar una versión. Debería desaparecer el «Dispatched
  core workflow version … not found» de `runbooks/railway.md` **(inferencia)**.
- **`deleteView` pasa a ser definitivo** ([#26002](https://github.com/twentyhq/twenty/pull/26002)).
  Nosotros usamos `destroyView`, así que no cambia nada. La prueba de
  `upstream/twenty-vista-privada-a-compartida.md` se hizo con 2.41, cuando
  `deleteView` aún mandaba a la papelera.
- **La ejecución de workflows sale de core** (#26068, #26098, #26116, #26158).
  - La API por workspace que usa el instalador queda como proyección y sigue
    funcionando (medido: Reinstall en #301).
  - [#26189](https://github.com/twentyhq/twenty/pull/26189) mete las operaciones
    de core workflow en el esquema de las apps, junto con
    `validateCoreWorkflowVersion`.
  - A medio plazo, el instalador debería pasarse a esa API **(inferencia: la
    proyección desaparecerá)**.
- **Un fallo de upgrade ya no para el arranque**
  ([#26263](https://github.com/twentyhq/twenty/pull/26263)). El entrypoint escribe
  «Upgrade completed with errors»: es lo que hay que buscar en el log.
- **⌘K por secciones y «Create» en vez de «New»** (#25907, #26419, #26130).
  - Es cosmético.
  - Nuestros comandos de selección salen en «Selection» y los globales en
    «Workspace».
  - Las guías que digan «+ New» quedan viejas **(inferencia)**.

---

## 3. Lo que 2.43 rompe o cambia

### 3.1 Cada app solo ve sus propias piezas — rompe el puente entre apps

**Qué cambió.** [#26681](https://github.com/twentyhq/twenty/pull/26681):
`findManyLogicFunctions`, `frontComponents`, agentes, skills y `eventLogs` se
filtran con `canCallerReachApplication`.

- Un token de app (no OAuth) solo ve su propia app.
- Las sesiones y las API keys siguen viéndolo todo.
- Comprobado en `can-caller-reach-application.util.ts`, `logic-function.resolver.ts`
  y `front-component.resolver.ts` (v2.43.0).

**Qué rompe (comprobado en nuestro código).**

- El instalador de Subscriptions (`install.ts:196`, `logicFunctionIds`) deja de
  ver las funciones de aviso de Chat:
  - `chatInstalled` pasa a `false`;
  - un Reinstall rehace los workflows sin sus pasos.
- La bandeja (`chat-api.ts:969`, `resolveCustomerTargets`) deja de encontrar el
  panel «Cliente» y el formulario «New customer», y oculta el botón sin decir
  nada.

**Qué se puede hacer.** Que cada app publique sus ids por una ruta propia; tiene
que funcionar con 2.42 y 2.43. Issue #305.

### 3.2 twenty-ui, SDK y `engines`

Comprobado en el código de v2.43.0:

- **`Card` pasa a ser compuesto** ([#26654](https://github.com/twentyhq/twenty/pull/26654)):
  `Card.Root`, `Card.Header`, `Card.Content` y `Card.Footer`. Desaparece
  `CardContent`, que usan los dos `src/ui/settings-kit.tsx`.
- **Desaparece `twenty-ui/theme-constants`** ([#26482](https://github.com/twentyhq/twenty/pull/26482)):
  `themeCssVariables` pasa a `twenty-ui/theme`. Afecta a los dos
  `tests/unit/tokens.test.ts:4`.
- **`engines.twenty` lo comprueba el servidor.** Va como
  `requiredServerVersionRange`, en `application-development.service.ts`. Con
  `<2.43.0`, un servidor 2.43 rechaza el apply y el plan.
- **twenty-ui 2.43 contra un host 2.42 deja componentes sin estilo**
  **(inferencia)**: cambian clases de `Tab` y de los botones de icono.
  `twenty-ui-del-host.test.ts` ya obliga a ir a la par.
- **Del SDK y del cliente no nos toca nada:**
  - no cambian `define`, `logic-function` ni el build del manifiesto;
  - los identificadores universales tampoco cambian, así que no se repite el
    borrado y recreación de permisos de 2.41;
  - el `plan` debería traer solo checksums **(inferencia)**.
- **`enqueueJob` ya estaba obsoleto en 2.42** y lo seguimos usando en
  `chatwoot-webhook.logic-function.ts:175`. Sigue funcionando; `enqueueJobs` es
  la alternativa.
- **Siguen sin funcionar en el sandbox,** según el README de la galería del
  renderer:
  - `Tooltip`: los eventos siguen sin `nativeEvent`;
  - el `Dropdown` nuevo;
  - `useMediaQuery`.

  `sin-tooltips-de-base-ui.test.ts` sigue haciendo falta.

Todo esto se hace en el mismo commit que la subida. Issue #306.

### 3.3 Reparto por registro activado por la subida

**Qué cambió.** [#26348](https://github.com/twentyhq/twenty/pull/26348) y los que le
siguen (#26520, #26536, #26579 y #26581):

- el comando `upgrade:2-43:enable-common-record-sharing` activa el acceso
  PRIVATE/INHERITED en cada workspace;
- su `down` está vacío, así que no hay vuelta atrás;
- nota, tarea, sus targets, adjunto y timeline son INHERITED: se ven a través de
  su registro padre;
- lo que ya existe sin padre conserva el acceso (`preserve-legacy-record-access.util.ts`,
  comprobado).

**Qué nos puede tocar.**

- `remind-commissions.ts:43-48` crea «Pagar comisiones» con `targets: {}`.
- Creada después de subir, sin padre y por el rol de la app, podría no verla el
  dueño **(inferencia: hay que medirlo)**.
- Nuestros objetos no declaran `readability`, así que siguen OPEN.

**Oportunidad para #216.**

- Objetos de dinero con `readability: PRIVATE`, compartidos por registro desde las
  funciones.
- La doc de Twenty (`apps/data/objects.mdx:84`) aún pide `IS_RECORD_SHARING_ENABLED`,
  y el código de 2.43 ya no. Hay que medirlo.

Issue #307.

### 3.4 Otros cambios de 2.43

- **Comandos protegidos** ([#26523](https://github.com/twentyhq/twenty/pull/26523)):
  las mutaciones de `commandMenuItem` piden LAYOUTS.
- **Secciones de ficha protegidas** ([#26490](https://github.com/twentyhq/twenty/pull/26490)):
  las de `viewFieldGroup` usan la guarda de vistas. `updateViewFieldGroup` pasa a
  pedir VIEWS, igual que `updateViewField`. El arreglo del §2.1 cubre los dos.
- **`useSelectedObjectMetadata()`** ([#26596](https://github.com/twentyhq/twenty/pull/26596)):
  aporta poco, porque cada comando nuestro ya va atado a un objeto. Podría ahorrar
  la búsqueda por objetos de `personFromRecord` (`forms-api.ts:198`).
- **El contexto del renderer ya no cambia de identidad sin cambiar de valor**
  (#26596): menos renders de más en `useSelectedRecordIds`. Llega con el host.
- **Relaciones entre objetos de apps distintas** ([#26436](https://github.com/twentyhq/twenty/pull/26436)).
  Sustituirían el REST que cruza las apps (`forms-api.ts:186`, `chat-api.ts:990`),
  pero acoplan dos apps que hoy son opcionales entre sí. No lo propongo.
- **Menos peticiones de token** ([#26525](https://github.com/twentyhq/twenty/pull/26525)):
  un par de tokens por app en lugar de uno por componente.
- **`~/.twenty/config.json` con permisos 0600** ([#26548](https://github.com/twentyhq/twenty/pull/26548)).
- **Campos nuevos en nuestros objetos:** `agentChatThreadTargets` (#26565) y las
  relaciones de adjunto renombradas a «Attached to» (#26549). Después de subir hay
  que confirmar que `plan` dice «No changes».

---

## 4. Oportunidades del SDK 2.42

### 4.1 `defineHealthCheck` — la más útil

[#26277](https://github.com/twentyhq/twenty/pull/26277). Twenty enseña un aviso en
la página de ajustes de la app si su comprobación de salud falla.

- **Chat:** Chatwoot, token, cuenta y webhook (`handlers/chatwoot/admin.ts`).
- **Subscriptions:** `handlers/setup-status.ts`.

Hoy eso solo se ve si alguien abre la pantalla de la app. Issue #308.

### 4.2 Otras, sin issue

- **`defineSettingsMenuItem`** ([#26302](https://github.com/twentyhq/twenty/pull/26302)):
  - permite varias entradas de ajustes, con alcance WORKSPACE o USER;
  - `defineSettingsFrontComponent` pasa a ser legacy y 2.42 lo migra solo;
  - serviría para partir los ajustes de Chat (canales, plantillas) y para
    preferencias de cada agente.
- **Widgets en las llamadas a herramientas del chat de IA**
  ([#26179](https://github.com/twentyhq/twenty/pull/26179)): `useToolCall` y
  `toolTriggerSettings.frontComponentUniversalIdentifier`, para que
  `chat-list-messages` o `chat-reports` se vean como tarjetas y no como JSON.
- **`validateCoreWorkflowVersion`:** validar antes de activar y enseñar los
  problemas en el panel de automatizaciones. Es la idea del §1.2 de 2.41, sobre
  la API nueva.
- **429 legible al pasar el límite de ejecuciones** ([#26365](https://github.com/twentyhq/twenty/pull/26365)):
  el sondeo de la bandeja podría espaciarse al recibirlo **(inferencia)**.

---

## 5. Notas nuestras que corregir

- **`upstream/twenty-comandos-sin-permisos.md`:** 2.43 lo arregla entero (§3.4).
  Comprobado en el diff: `NoPermissionGuard` → `SettingsPermissionGuard(LAYOUTS)`
  en las cuatro mutaciones de comandos, y la guarda de vistas en las de secciones.
  Queda marcado en `upstream/README.md`.

---

## 6. Nuestras limitaciones conocidas, contra 2.43

| Limitación | ¿Cambia? |
|---|---|
| Ficheros sin contenido en el sandbox (#23826) | No: `serializeFileList` sin diff |
| Sin `nativeEvent`, sin `focus()`, atributos booleanos vacíos; tooltips que tiran el componente | No: el README de la galería de 2.43 los sigue listando |
| 13 funciones del host, sin selector de ficheros ni SSE | No: `FrontComponentHostCommunicationApi` sin diff |
| `objeto.upserted` nunca se dispara | No: el matcher sigue exigiendo el nombre exacto |
| `null` ignorado en CURRENCY | No |
| Capa del SDK obsoleta tras un apply | No: `logic-function-drivers` sin diff |
| Tabla vacía tras un apply en vivo | No |
| Contador en navegación | No |
| Vista privada → compartida | No |
| Comandos sin permisos | **Sí** (§3.4) |
| Campo inexistente = `null` en GraphQL | No se tocó en el rango |
| DELETE de REST destruye | No: `soft_delete` sigue en `false` por defecto |
| Desactivar un objeto solo lo oculta | No |
| El apply no cambia el destino de un ítem de navegación | No (#26141 limpia la caché al borrar el objeto o la vista) |
| Las ejecuciones guardan credenciales (#292) | No |
| Member ve el dinero (#216) | Parcial: reparto por registro (§3.3), por medir |
| Modelo de los agentes | No: `default-smart-model` intacto |

---

## 7. La subida, cuando se pueda

Orden (el de 2.41 y 2.42, más lo nuevo):

1. Tener fusionado el arreglo del §3.1.
2. En Railway, también el paso 9 de `runbooks/railway.md`: la purga de vistas de
   la papelera, porque sube de 2.41 a 2.43 de una vez.
3. Correr la consulta de #26451 y copiar las dos bases.
4. Parar el worker y levantar el server nuevo, que migra.
   [#26520](https://github.com/twentyhq/twenty/pull/26520) avisa de que un worker
   viejo ve abiertos registros que ya son PRIVATE.
5. Levantar el worker y buscar «Upgrade completed with errors» en el log.
6. Aplicar las apps con el SDK 2.43 (§3.2) y borrar
   `/tmp/logic-function-executor-tmpdir/sdk` en el server y en el worker.
7. `plan` sin cambios.
8. Probar en pantalla, en tema oscuro:
   - «Arrange pages»;
   - la detección de Chat;
   - el botón «Cliente»;
   - la nota de voz como Agent;
   - una tarea «Pagar comisiones» vista por el dueño y por un Agent.

**Comandos de 2.43 con efecto en los datos:**

- `enforce-workflow-version-core-parent`: borra las versiones sin padre y pone
  NOT NULL;
- `add-core-foreign-key-indexes`: 18 índices;
- `enable-common-record-sharing`: irreversible;
- `provision-agent-chat-thread-target` y `relabel-attachment-target-fields`:
  campos en nuestros objetos;
- `backfill-logic-function-file-rows`;
- `delete-system-readable-object-navigation-command-menu-items`.
