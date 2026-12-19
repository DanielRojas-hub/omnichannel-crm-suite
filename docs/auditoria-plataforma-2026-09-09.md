# Auditoría de plataforma — 2026-09-09

Tres preguntas, en este orden:

1. ¿La forma de conectar Twenty y Chatwoot es la correcta, y la estructura del repo la sostiene?
2. ¿Qué hay roto, frágil o de más en lo construido?
3. ¿Qué de eso ya está en los issues, y qué no?

## Cómo leer esto

**Es una lectura del código, no una ejecución.** Se leyó entero `apps/chat-app/src`,
`tests/`, `scripts/`, `infra/`, `.github/`, `patches/` y toda la documentación, y se
contrastó cada afirmación sobre los upstreams contra el código pineado en `vendor/`
—Twenty `twenty/v2.39.1`, Chatwoot `v4.17.1`—. No se levantó el stack ni se abrió la
pantalla. Lo que se afirma lleva `fichero:línea`; lo que es consecuencia razonada y
no medida va marcado como **(inferencia)**.

Es la tercera pasada sobre este repo y no repite las dos anteriores:
[`evaluacion-2026-09-08.md`](evaluacion-2026-09-08.md) midió contra la instancia y
[`auditoria-modulo-chat-2026-09-08.md`](auditoria-modulo-chat-2026-09-08.md) leyó
la bandeja frente a Chatwoot. Esta mira **la unión entre los dos productos**: el
receptor de webhooks, el enrutado, la identidad, el espejo, la infraestructura y
lo que Twenty y Chatwoot hacen de verdad en las versiones pineadas.

Los hallazgos nuevos están abiertos como issues **#41 a #53**. Este documento es
el juicio de conjunto y el cruce con los que ya existían.

---

# Parte A · La conexión entre los dos productos

## A1 · Lo que se sostiene, y por qué conviene decirlo primero

La pregunta de fondo era si la estructura vigente es la mejor. La respuesta corta:
**la arquitectura es correcta y la mayoría de las decisiones difíciles están bien
tomadas.** Lo que hay que cambiar son cosas concretas debajo de ella, no ella.

Se sostienen, con la evidencia que las respalda:

- **Submódulos pineados a tag + parches en build + vigilancia semanal + sondas de
  contrato.** Es la única forma sostenible de seguir dos proyectos que sacan
  release cada semana sin heredar sus conflictos. `contrato-upstream.mjs` diffea
  las seis superficies por las que la app habla con la plataforma, y ese script ya
  cazó el aviso de #42 antes de que esta auditoría lo leyera: la ruta `/s/` de las
  logic functions figura entre lo que vigila.
- **La app de Twenty como único puente, sin servicio intermedio.** Una logic
  function corre con el rol de la app y con las credenciales cifradas a mano; un
  servicio externo habría necesitado una API key de Twenty y un contenedor más.
  La condición de revisión de `ESQUEMA.md §12` se cumplió (#11), y la respuesta
  sigue siendo no construir el bridge — pero sí cambiar el receptor (A3).
- **Chatwoot manda en la conversación, Twenty en la persona.** Fuente de verdad
  única por dato, con clave de correlación en ambos lados. El espejo es parcial a
  propósito y el hilo completo se pide bajo demanda.
- **Una cuenta de Chatwoot por workspace y un usuario de Chatwoot por miembro.**
  Aislamiento real por cliente y autoría real por agente sin darle a nadie el
  panel de Chatwoot. Es lo que justifica el producto.
- **El latido por agregados, el conjunto cerrado de operaciones, los tokens del
  tema como variables CSS, la ficha del contacto delegada al panel nativo.** #11
  ya las lista como intocables y esta lectura no encuentra motivo para discrepar.
- **La regla de los parches** (`patches/README.md`): cuatro condiciones que tienen
  que salir todas a favor. El único parche que hay las cumple y tiene su issue
  redactado para poder quitarlo.

## A2 · Lo que no se sostiene: la promesa multi-workspace no está cerrada

`ESQUEMA.md §4` dice «una cuenta de Chatwoot por cada workspace». El código de
enrutado de Twenty dice cómo se resuelve el workspace de una ruta sin
autenticación: **por el host** (`route-trigger.service.ts:88-106`). En modo de un
solo workspace es siempre el por defecto, y por eso hoy funciona. Con
`IS_MULTIWORKSPACE_ENABLED` es el subdominio.

Y `provision-workspace` registra en cada cuenta de Chatwoot **la misma URL**, la de
`CHATWOOT_WEBHOOK_URL`, que es una variable de instancia. Todos los eventos de
todos los clientes llegarían a un solo workspace, y ese workspace no tendría el
secreto de las otras cuentas. Es #42, y es el hallazgo más importante de esta
pasada porque toca la promesa central y no se puede reproducir en local.

Lo agrava una segunda cosa del mismo fichero: `/s/` es una ruta **legacy** en
v2.39.1. `LOGIC_FUNCTION_LEGACY_ROUTE_CUTOFF` (`config-variables.ts:1547`), si se
pone, rechaza en `/s/` toda función creada después de la fecha y manda a la URL
del dominio público de función. La app tiene 30 rutas ahí. Hoy la variable no
está puesta; el aviso está en el código del upstream y conviene moverse antes de
que la fecha exista.

## A3 · El receptor de webhooks es el eslabón débil, y hay un punto medio

Lo que se sabía: Chatwoot no reintenta los webhooks de cuenta (#1, cerrado con el
barrido de #27). Lo que esta lectura añade:

- El timeout es **5 segundos** de conexión y de lectura (`trigger.rb:45-52,
  118-123`), y es una `InstallationConfig` editable desde el super admin. Subirlo
  a 30 s es gratis y nadie lo ha hecho.
- El receptor hace **todo el espejado dentro de la respuesta**: entre 8 y 15 idas
  y vueltas HTTP a la API de Twenty por evento, más una a Chatwoot cuando hay
  asignado. Medido en reposo en 335 ms de mediana; bajo un `apply` o un GC largo,
  5 s no es tanto margen. Cada vez que se pasa, el evento se pierde hasta el
  barrido.
- Entre «receptor síncrono» y «bridge» hay una tercera opción que #11 no
  contempla: **persistir el evento crudo y procesarlo por disparador**. Un objeto
  más, respuesta en decenas de milisegundos, reintentos que Twenty ya da a los
  jobs de cola, y un registro de lo que llegó para reprocesar a mano. No resuelve
  un Twenty caído del todo —ahí sigue valiendo #28— pero sí el 90 % de las
  pérdidas por lentitud.

Es #45, y es la decisión que #11.1 tiene que tomar con estos datos.

## A4 · El espejo no tiene cerrojos en la base

Todo `mirror-*` es «buscar por id de Chatwoot y crear si no está». Los webhooks
llegan en paralelo desde Sidekiq, y `conversation_created` + `message_created`
de una conversación nueva se despachan con milisegundos de diferencia. Sin índice
único, las dos ramas crean. **(inferencia)**: no se ha medido, pero con 335 ms de
tramo por evento las ventanas se solapan de sobra. Es la misma consecuencia que
#29 por otro camino.

El SDK pineado exporta `defineIndex` con `isUnique` (`twenty-sdk/src/sdk/define/index.ts:84`,
`indexManifestType.ts:8`). Un índice único convierte la carrera en un fallo
ruidoso y, de paso, deja de recorrer la tabla entera en cada webhook, que es lo
que hoy hace cada búsqueda por un `NUMBER` sin índice. Es #44.

## A5 · Una puerta abierta que no debería estarlo

`chatwoot-manage-inbox` comprueba el permiso de Aplicaciones **solo** para el
enlace SSO (`:208-215`). `deleteInbox` no comprueba nada más que tener sesión, y
en Chatwoot borrar un inbox destruye sus conversaciones en cascada
(`inbox.rb:70-71`, `delete_object_job.rb:19-22`). El botón del panel además no
confirma. Es #41, y es el único hallazgo de esta pasada con la etiqueta
`crítico`: cualquier miembro, con cualquier rol, puede borrar un canal entero
con su historial en Chatwoot con una llamada.

## A6 · Un dato que retrocede a la vista de todos

`mirrorConversation` escribe `lastMessageAt` desde `payload.created_at` en todos
los eventos (`mirror-conversation.ts:69`). En un evento de conversación ese campo
es el `created_at` **de la conversación**, así que asignar, etiquetar o resolver
una conversación de hace tres días la manda al fondo de la lista ordenada por
actividad. Dos sitios del repo lo saben y lo rodean en vez de arreglarlo —el
latido y una sonda de contrato—. Es #43, y es de la misma familia que #34.

## A7 · Lo que el driver LOCAL hace de verdad

Tres documentos dicen que las logic functions corren «en el proceso Node del
servidor, sin aislamiento». En v2.39.1 corren en **un proceso hijo** por ejecución
(`local.driver.ts:15,45`). Sigue sin sandbox —tiene red y disco— pero cambia dos
cosas: el coste por ejecución es un `spawn`, y por eso #46 pesa más de lo que su
comentario dice; y la advertencia de seguridad sobre apps de terceros es
correcta por otro motivo del que da.

## A8 · La estructura del repo

Sostiene bien lo que hay. Tres observaciones, ninguna urgente:

- `apps/chat-app` **importa un módulo del submódulo de Chatwoot** en tiempo de
  compilación (`attachments.ts:2`). Está justificado en `NOTICE` y en el runbook,
  y ata la procedencia al pin. El precio es que compilar la app exige clonar un
  repo de cientos de megas para un fichero de cien líneas. Es defendible; la
  alternativa —copiar el fichero con cabecera de procedencia y una sonda que lo
  diffee contra el submódulo en CI— da lo mismo sin el acoplamiento. Para
  discutir, no para hacer.
- `handlers/chatwoot-webhook/` (entrada, espejo) y `handlers/chatwoot/`
  (salida, operaciones, reconciliación) es un reparto claro. `backfill.ts` importa
  de `chatwoot-webhook/` para reutilizar `mirror*`, que es lo correcto.
- `inbox.front-component.tsx` tiene hoy **2019 líneas**; #8 decía 1660 y creció
  360 desde entonces. La extracción a `inbox-merge.ts` e `inbox-memory.ts` fue
  en la dirección buena; el latido y los pendientes siguen dentro.

---

# Parte B · Hallazgos nuevos, ya como issues

Ordenados por lo que arreglan, no por el número.

| # | Qué | Gravedad | Evidencia |
|---|---|---|---|
| #41 | Cualquier miembro puede borrar un canal de Chatwoot; el botón no confirma | **crítico** | `chatwoot-manage-inbox.logic-function.ts:208-306`, `inbox.rb:70-71` |
| #42 | Una sola URL de webhook para todos los workspaces; `/s/` es legacy | alta | `route-trigger.service.ts:88-106,169-222`, `provision-workspace.logic-function.ts:122-128` |
| #43 | `lastMessageAt` retrocede en cada `conversation_updated` | alta | `mirror-conversation.ts:69`, `event_data_presenter.rb:56-64` |
| #44 | Sin índices únicos: carrera entre webhooks → duplicados **(inferencia)** | alta | `mirror-conversation.ts:138-186,278-285`, `indexManifestType.ts:8` |
| #45 | Timeout de 5 s frente a 8–15 consultas por evento; persistir antes de procesar | media | `trigger.rb:45-52,118-123`, `installation_config.yml:82-86` |
| #46 | `forward-attachments` corre en cada actualización: un proceso hijo por webhook | media | `chat-forward-attachments.logic-function.ts:67-70`, `call-database-event-trigger-jobs.job.ts:100-118` |
| #48 | El receptor no cruza `account.id`, no deduplica, consulta antes de verificar | media | `chatwoot-webhook.logic-function.ts:46-58`, `signature.ts:35` |
| #47 | El modal de atajos usa `stopPropagation`, que no funciona en el sandbox **(inferencia)** | media | `ChatShortcuts.tsx:115`, `pendientes.md` |
| #52 | Nueve funciones puras sin prueba, empezando por la firma y el SLA | media | `signature.ts`, `sla.ts`, `dates.ts`, `preview.ts`… |
| #49 | Enlace a empresa por `ilike %dominio%` | baja | `link-crm.ts:119` |
| #50 | Tres campos que nadie escribe, cinco constantes muertas, el artículo sin origen | baja | `chat-conversation.object.ts`, `universal-identifiers.ts` |
| #51 | Restos de documentación que #10 no alcanzó | baja | `local.md:61`, `plan.html:636,1304`, `docker-compose.yml:18` |
| #53 | El panel de ajustes fuera del sistema de diseño (estaba en `design-backlog.md`, sin issue) | baja | `settings.front-component.tsx:78-87` |

---

# Parte C · Cruce con los issues que ya existían

Los 16 abiertos, uno por uno, según lo que esta lectura ve en el código de hoy.

| Issue | Estado según esta lectura |
|---|---|
| #8 · 1660 líneas, 35 `useState` | **Vigente y creció**: 2019 líneas. `inbox-merge.ts` e `inbox-memory.ts` ya salieron; el latido, los pendientes y los holds siguen dentro. La medición del coste por tecla sigue sin hacerse |
| #11 · Tres decisiones | **Vigente, y con datos nuevos**. Para la 1 (sin bridge): #45 propone el punto medio. Para la 2 (disponibilidad): sigue igual, `availability` arranca en `'online'`. Para la 3 (caída al token compartido): `signedByMember` **ya se pinta** («sin tu firma» en la cabecera, `inbox.front-component.tsx:1536-1541`), así que la decisión «avisar y seguir» está tomada de hecho |
| #12 · Abrir un aviso, recordar | **Parcialmente resuelto** por `c46c50f`: la bandeja recuerda pestaña, estado, orden, filtros y conversación (`inbox-memory.ts`), y rescata la abierta aunque no esté en el filtro. Sigue abierto: que un aviso abra la bandeja, `priority` y `snoozedUntil` en `chatNotification` |
| #13 · Inventario frente a Chatwoot | **Envejeció bien**: posponer con fecha, marcar leído, la cita al responder, la etiqueta «bot», el SLA y el asignado en la fila ya están. Conviene tachar lo hecho para que el orden propuesto siga siendo útil |
| #16 · Dos selects sin valor | **Vigente**: `ChatActions.tsx:311-326` sigue con `value=""` en «Asignada a» y «Equipo». El resto del reparto que propone (ficha del CRM arriba) también sigue pendiente; la cabecera de #15 sí se hizo |
| #24, #25, #26 · CI | **Vigentes** y sin cambios en `ci.yml` |
| #28 · Nadie mira el número de repuestos | **Vigente**. #45 y #48 lo complementan: menos pérdidas, y un registro de lo que llegó |
| #29 · Duplicado por borrado en suave | **Vigente**, y #44 es su hermano: el índice único es la solución de los dos, pero la decisión «resucitar o respetar» de #29 hay que tomarla **antes** de poner el índice |
| #31 · Twilio se lee como SMS | **Vigente**: `mirror-conversation.ts:63` sigue escribiendo el crudo, y `ChatComposer.tsx:411` sigue eligiendo el tope por nombre de clase de Ruby |
| #32 · Tres iconos inexistentes | No se verificó contra el registro de iconos en esta pasada |
| #33 · Conversaciones huérfanas | **Vigente**, y #41 lo alimenta: borrar un inbox desde el panel crea huérfanas por lotes |
| #34 · Vista previa degradada | **Vigente**, con un dato que acota la hipótesis: `Message#webhook_data` (`message.rb:181-199`) incluye `attachments` **solo si** `attachments.present?`, así que un `message_updated` del mensaje 73 sí debería traerlos. El mecanismo de #34 tiene que ser otro, o el evento no era de ese mensaje. #43 es la misma familia (un evento de conversación pisando un campo de mensaje) y merece mirarse junto |
| #35 · Anchos | **Vigente**. La `Sidebar` es hoy de 320 px (`inbox.front-component.tsx:170-176`), no 260: el umbral se movió 60 px hacia arriba |
| #38 · Node sin hacer cumplir | **Vigente en lo que importa, inexacto en un dato**: `engines.node: ^24.5.0` existe desde F0 (`bd077e8`). Lo que sigue siendo cierto es que Yarn Berry no valida `engines` sin plugin y `node --test` lo ignora. Falta el `.nvmrc` |

Y de los cerrados, dos que dejaron cabos:

- **#9** (tests) → #52 es la continuación del lado del servidor.
- **#10** (docs) → #51 es lo que no alcanzó.

---

# Parte D · Qué haría, y en qué orden

Para discutir, no para ejecutar. El criterio es «cuánto arregla ÷ cuánto cuesta»,
con una excepción: lo primero es cerrar la puerta.

| Orden | Qué | Issues | Coste |
|---|---|---|---|
| 1 | Autorización en `manage-inbox` + confirmación al borrar | #41 | horas |
| 2 | `WEBHOOK_TIMEOUT` a 30 s en la instancia y en `chatwoot-prepare` | #45 (parte barata) | minutos |
| 3 | `lastMessageAt` solo desde eventos de mensaje | #43, y de paso mirar #34 | horas |
| 4 | Decidir #29 y poner los índices únicos | #44, #29 | medio día, toca datos |
| 5 | Cruce de `account.id` y comprobación de cabeceras antes del `kv.get` | #48 (dos de tres) | horas |
| 6 | Pruebas de las nueve funciones puras | #52 | una tarde |
| 7 | Quitar el disparador global de `forward-attachments` | #46 | medio día |
| 8 | **Decidir** la URL de webhook por workspace y el plan de salida de `/s/` | #42, #11 | decisión, luego un día |
| 9 | **Decidir** receptor síncrono vs. persistir-y-procesar | #45, #11.1 | decisión, luego dos días |
| 10 | Docs, campos huérfanos, modal de atajos, panel de ajustes | #51, #50, #47, #53 | según se pase por ahí |

Los puntos 8 y 9 son las dos decisiones de arquitectura que esta auditoría deja
abiertas, y las dos dependen de lo mismo que ya bloquea medio proyecto: un
dominio estable. Sin él no se puede probar ninguna de las dos. Conviene tomarlas
sobre el papel ahora, con este documento y #11 delante, y ejecutarlas el día que
el dominio exista.

## Lo que no tocaría

- **No construir el bridge.** #45 ofrece lo que el bridge daría —durabilidad y
  reintentos— sin un contenedor ni una credencial más. Lo único que el bridge
  resolvería de verdad es un Twenty caído del todo, y para eso ya está el
  barrido más el aviso de #28.
- **No mover la UI al fork de `twenty-front`.** ADR-0001 y sus dos correcciones
  siguen valiendo; `tres-huecos §1.1` añadió que el fork tampoco trae tiempo
  real de regalo. Nada de esta pasada cambia esa cuenta.
- **No cambiar el import del submódulo de Chatwoot** hasta que moleste. Está
  documentado, está atado al pin, y la alternativa es una mejora marginal.
- **No reescribir la bandeja** para atacar #8: extraer el latido y los pendientes
  a hooks propios basta, y #52 pide antes las pruebas del lado del servidor, que
  son las que protegen datos.
