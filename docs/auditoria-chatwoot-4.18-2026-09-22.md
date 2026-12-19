# Auditoría de Chatwoot 4.18.0 — 2026-09-22

Dos preguntas, y la segunda se pidió después de ver la primera:

1. ¿Qué de la versión nueva puede rompernos?
2. ¿Qué ganó Chatwoot que nos convenga tener en la integración con Twenty?

## Cómo leer esto

**Esto sí se ejecutó**, a diferencia de las auditorías anteriores. Se leyó el árbol de
`v4.18.0` contra el de `v4.17.1` —no las notas del release— y además **se levantó el
stack local en 4.18.0** y se corrieron las sondas de contrato contra él. Lo que se
afirma lleva `fichero:línea` o el resultado de la ejecución; lo que es consecuencia
razonada y no medida va marcado como **(inferencia)**.

Las tres mediciones que dependían de la base de producción **se hicieron el 2026-09-22**,
encendiendo solo `chatwoot-db` y dejando apagados los dos servicios que envían. Lo que aun
así no se puede saber leyendo —en qué `contact_inbox` cae un entrante con 4.18.0— queda
dicho como lo que es: pendiente de un mensaje real.

Los hallazgos están abiertos como issues **#165 a #176**. Este documento es el juicio
de conjunto: el inventario de nuestra superficie, lo que se descartó y por qué, y las
tres notas que no merecen issue propio.

---

# Parte A · Lo que nos toca

## A1 · El alta de una bandeja de Twilio se volvió destructiva — #165, cerrado

En 4.17.1, `process_create` hacía `setup_webhooks if @twilio_channel.sms?`. En 4.18.0
la condición desapareció (`twilio_channels_controller.rb:25`), y para WhatsApp el
servicio gana `update_whatsapp_sender`, que reescribe el `callback_url` **del remitente
en la cuenta de Twilio** (`twilio/webhook_setup_service.rb`).

Lo que convierte esto en un riesgo de producción y no en una mejora es de dónde sale esa
URL: `Rails.application.routes.default_url_options = { host: ENV['FRONTEND_URL'] }`
(`config/environments/production.rb:105`). La instancia que da el alta le impone su
dirección a un remitente que es **compartido**.

No es teórico: el `.env` local de este repo tiene `CHATWOOT_FRONTEND_URL` apuntando a un
túnel de Cloudflare, y la bandeja de WhatsApp por Twilio local declara

```
https://collectables-prototype-tucson-infections.trycloudflare.com/twilio/callback
```

Dar de alta desde ahí habría apuntado el número de producción a ese túnel, con Twilio
aceptando el cambio y sin error en ninguna parte. Es el modo de fallo de #130 y #73,
alcanzando producción.

**Arreglado en `e09fc93`**: antes de crear con `medium: whatsapp` se lee el origen que
esta instancia escribiría —de `callback_webhook_url`, que para `Channel::TwilioSms` es
literalmente `"#{FRONTEND_URL}/twilio/callback"` (`app/models/inbox.rb:189-192`)— y se
compara con `CHATWOOT_PUBLIC_URL`.

Lo que **no** tapa, y queda dicho: una copia de staging pública pasa el filtro, porque la
regla distingue «esta instancia no es la pública», no «esta instancia no es la dueña del
número». Cerrarlo exige que la app hable con la API de Twilio, cosa que hoy no hace en
ningún sitio.

## A2 · La lista de conversaciones de un contacto cambió de ventana y de orden — #169

| | 4.17.1 | 4.18.0 |
|---|---|---|
| Límite | 20 | `RESULTS_PER_PAGE = 25` |
| Orden | `last_activity_at desc` | `created_at desc, id desc` |

`contacts/conversations_controller.rb`. Y `findOrCreateConversation` pide esa lista **sin
paginar**, filtra por bandeja y no-resuelta, y se queda con el id más alto
(`handlers/chatwoot/outbound.ts:186`).

Con el orden viejo, una conversación abierta hace meses pero con actividad de hoy venía
arriba del todo. Con el nuevo está enterrada por su fecha de creación: si el contacto
pasa de 25 conversaciones, se cae de la ventana y se abre **una segunda conversación
abierta en la misma bandeja**.

**Medido el 2026-09-22 en producción: está dormido.** El contacto con más conversaciones
tiene **2**, y la ventana es 25. El fallo es real y el mecanismo está verificado, pero para
alcanzarlo harían falta 25 conversaciones más nuevas que la abierta en el mismo contacto.
Queda abierto sin prisa (#169), porque el número crece solo con el uso y el síntoma —un
hilo partido en dos— se diagnostica tarde. La sonda de #167 avisa si Chatwoot vuelve a
mover la ventana.

## A3 · La identidad de un entrante de WhatsApp por Twilio se resuelve distinto — #170

Tres cambios coordinados en la ruta que de verdad corremos:

- la precedencia de `source_id` se reordenó (`twilio/whatsapp_identifier_helper.rb:26-31`),
  y `ContactInboxSourceIdResolver` devuelve el primero que exista;
- la búsqueda de contacto recorre **variantes** de normalización
  (`whatsapp/phone_number_normalization_service.rb:23-25`) y aparecen
  `phone_number_candidates`;
- `contact_type` pasa de `visitor` a `lead` para identidades BSUID.

Solo hay normalizadores de **Argentina, Brasil y México**. La intención es buena —menos
contactos duplicados— pero un entrante puede caer en un contacto que el espejo ya tiene
enlazado a otra Person, y `resolveSourceId` se queda con la primera fila que case
(`outbound.ts:168-173`).

**Medido el 2026-09-22 en producción, y sale partido en dos.**

*La mitad muerta*: **0 contactos AR, BR o MX** —de 4 contactos, solo 2 tienen teléfono—,
así que los normalizadores nuevos y el `contact_type` de BSUID no nos tocan.

*La mitad viva, que no esperábamos*: **dos contactos tienen dos `contact_inbox` en la
bandeja de WhatsApp por Twilio**, uno con forma `whatsapp:+…` y otro con un identificador
de 28 caracteres, creados con trece milisegundos de diferencia el 09-11 por el mismo flujo
de entrada. Esa es justo la condición que hace que el reordenamiento importe: con las dos
filas existiendo, cuál gana deja de ser teórico, y si el entrante empieza a caer en la del
identificador mientras el saliente sigue en la del teléfono, dejan de compartir hilo.

> **Esto corrige lo que decía este documento.** Antes afirmaba que «la fila `contact_inbox`
> duplicada no nos alcanza» porque `prefer_first_source_id: true` solo lo pasa la ruta de
> Cloud (`whatsapp/incoming_message_identifier_helper.rb:47`). Eso sigue siendo cierto de
> lo que se comprobó —4.18.0 no va a **crear** filas nuevas por ahí— pero inducía a error:
> **las duplicadas ya estaban**. Lo que falta para cerrarlo es un entrante real después del
> despliegue, mirando en qué fila cae (#170).

## A4 · Las migraciones, y por qué el ensayo local no las mide

Tres, ninguna destructiva, ningún índice nuevo, ningún `NOT NULL`:

```
== 20260811000001 BackfillMissingAiAssigneeTypes: migrated (0.0385s) ==
== 20260813000000 AddGeoLocationToAudits: migrated (0.0081s) ==========
== 20260831000000 AddProviderNameToSocialChannels: migrated (0.0021s) =
```

Esos números son del stack local, que tiene 2 conversaciones. **Y producción, medida el
2026-09-22, tiene 4 conversaciones y ninguna con bot asignado**: el backfill es un lote,
cero escrituras, y se acaba. `db:migrate` no va a ser el cuello de botella de este
despliegue (#166).

---

# Parte B · Lo que se comprobó y NO nos toca

Vale tanto como la parte A: evita que la próxima pasada lo reinvestigue.

| Cambio de 4.18.0 | Por qué no nos alcanza |
|---|---|
| `priority: "none"` → 422 | Ya mandamos `null` (`operations.ts:384`, `row-menu.ts:68`), y el guard nuevo acepta nil explícitamente. Comprobado en vivo: `null` → 200, «none» → 422 |
| `FilterService` exige strings en `status`/`priority` | No llamamos `POST /conversations/filter` |
| `include_agent_bots` → `include_ai_assignees` | No llamamos `/assignable_agents`; usamos `GET /agents` |
| `inline_audio_url` pierde `disposition=inline` | `url_for` resuelve a la misma ruta (no hay `resolve_model_to_route`), y nuestro extractor recorta la query antes |
| `WHATSAPP_MEDIA_UPLOAD_STRATEGY=direct` | Solo WhatsApp Cloud, y no tenemos bandejas Cloud. Además el parche de opus normaliza en `Base::SendOnChannelService`, antes del envío, así que cubriría también esa ruta |
| Postbacks de Facebook/Instagram | No tenemos esos canales |
| `SLACK_SIGNING_SECRET`, `ENABLE_SHOPIFY_INTEGRATION`, `robots.txt` | Ídem |
| `rotate_hmac_token` | Solo bandejas `web_widget`/`api` |
| `meta.assignee_type: "Captain::Assistant"` | Enterprise; corremos CE |
| `MAX_USER_SESSIONS` | **No es nuevo**: ya estaba en 4.17.1. 4.18.0 solo mueve la constante a una lectura por petición (#174) |
| `contact_info_request` | El partial lo devuelve cableado a `available: false`, con un comentario que dice que está deshabilitado a propósito |
| El plano del webhook | `webhook_listener.rb`, `webhook.rb`, los presenters y `Message#webhook_data` son **idénticos byte a byte** entre los dos tags |

Lo último es el hallazgo más tranquilizador de toda la revisión: lo que nos llega por
webhook no cambió de forma, y es por donde entra casi todo.

---

# Parte C · Lo que Chatwoot ganó, y qué haríamos con ello

- **`GET /inboxes/:id/health` para canales de Twilio** (`Twilio::HealthService`, nuevo).
  Devuelve `{status, account, sender, voice_enabled, webhooks}` y detecta lo que hoy es
  invisible: un `sms_application_sid` que hace que Twilio ignore el `sms_url`, un
  `use_inbound_webhook_on_number` que invierte quién manda, un método HTTP distinto, una
  cuenta suspendida. → #172, con la limitación de #173: la puerta es
  `Channel::TwilioSms && sms?` y deja fuera WhatsApp, que es lo que tenemos. Reproducido:
  `GET /inboxes/3/health` → `400 Health data only available for WhatsApp Cloud API and
  Twilio SMS channels`, en una bandeja cuyo webhook **Chatwoot mismo configuró** al
  crearla.
- **`POST /conversations/filter` honra `sort_by`** (`Conversations::SortService`). El
  orden ya existía en `GET /conversations`; lo nuevo es pedirlo junto con un filtro. Sin
  uso hoy.
- **Normalizadores de teléfono AR/BR/MX**: menos contactos duplicados, gratis. Es la cara
  buena de #170.
- **Coexistence deja de estar bloqueado por versión** (`chatwoot#15462` es ancestro del
  tag) → #175. Sigue bloqueado por proveedor: exige Cloud, y vamos por Twilio.
- **El JSON de bandeja gana campos** (`provider_name`, `recording_enabled`,
  `transcription_enabled`, `line_channel_id`). Aditivo, nada que hacer.

---

# Parte D · Nuestra superficie contra Chatwoot

El activo reutilizable de esta auditoría, y lo que #171 automatizaría. Todo lo que
`apps/chat-app` llama hoy:

```
GET    /agents · /labels · /teams · /macros · /canned_responses
GET    /inboxes · /inbox_members/:id · /inboxes/:id/message_templates
GET    /conversations?status=all&page=N · /conversations/:id
GET    /conversations/:id/messages?after&before
GET    /contacts/:id · /contacts/:id/conversations · /contacts/:id/contactable_inboxes
GET    /contacts/search?q=<últimos 9 dígitos> · /profile
POST   /conversations · /conversations/:id/messages (incl. multipart con adjuntos)
POST   /conversations/:id/{toggle_priority,toggle_status,assignments,labels,unread,update_last_seen}
POST   /contacts · /contacts/:id/contact_inboxes · /macros/:id/execute
POST   /inboxes/:id/sync_templates · /inbox_members · /webhooks · /profile/availability
POST   /canned_responses   PATCH/DELETE /canned_responses/:id
POST   /channels/twilio_channel   PATCH/DELETE /inboxes/:id
GET    /api/v2/…/live_reports/conversation_metrics · /summary_reports/:target
POST   /platform/api/v1/{accounts,users,users/:id/token,accounts/:id/account_users}
GET    /platform/api/v1/users/:id/login
```

De todas, 4.18.0 movió exactamente tres: `POST /channels/twilio_channel`,
`GET /contacts/:id/conversations` y la ruta de identidad que alimenta
`contactable_inboxes`.

---

# Parte E · Tres notas sin síntoma

No son issues —un issue sin síntoma se queda abierto para siempre— pero deben quedar
escritas.

1. **Llegarán más `conversation_updated`.** `Conversation#list_of_keys` gana
   `ai_assignee_type`, y `assignment_handler.rb` dispara también con
   `saved_change_to_ai_assignee_type?`. Nuestro receptor corta por `onlyChanged`, así que
   no debería traducirse en escrituras; conviene mirar el volumen tras el despliegue.
   **(inferencia)**
2. **El mensaje semilla de una conversación se elige distinto.** El partial pasó de
   `.last` sobre el `default_scope` a `.reorder(created_at: :desc, id: :desc).first`, así
   que los empates dentro del mismo segundo ahora se rompen por id. `backfill.ts:316` lee
   `conversation.messages?.[0]`. Es determinismo nuevo, y roza lo que costó afinar en
   #149.
3. **El asignado se resuelve a ciegas.** `mirror-conversation.ts:240` usa
   `meta.assignee.id` sin mirar `meta.assignee_type`, y los ids de `User` y `AgentBot` son
   espacios distintos. Es un endurecimiento pendiente **anterior a 4.18.0**, y solo
   importaría si algún día creamos un AgentBot. **(inferencia)**

---

# Parte F · Qué se hizo, y qué falta

Antes del despliegue:

| | |
|---|---|
| #165 · el alta destructiva | **hecho** (`e09fc93`) |
| #167 · tres sondas nuevas | **hecho** (`34c0385`), 46/46 en verde contra 4.18.0 |
| #168 · las referencias vivas al pin | **hecho** (`5e67f1f`) |
| #169, #170 · medir | pendiente: necesitan la base de producción |
| #166 · el despliegue | pendiente, y depende de lo anterior |

Después: #171 (bloqueado por #162), #172, #173, #174, #175.

## Higiene

`.claude/worktrees/railway-workspace-setup-6d2f87/` tiene una copia entera del repo en
4.17.1. Contamina cualquier `grep` sobre el árbol: en esta misma revisión produjo una
lista de «referencias obsoletas» que en main no existen. Conviene decidir si se borra.
