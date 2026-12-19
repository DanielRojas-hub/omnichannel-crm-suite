# Runbook — conectar canales

Qué necesita cada canal, dónde se configura y qué depende de terceros.

La regla que decide dónde va cada uno: **lo que es un formulario de credenciales
se conecta desde Twenty; lo que es un intercambio con el proveedor se conecta en
el panel de Chatwoot.** El panel de ajustes (Apps → Chat → Settings) ofrece los
primeros como formulario y los segundos como enlace ya logueado.

## Se conectan desde Twenty

### Telegram
| | |
|---|---|
| Credenciales | El token del bot |
| Cómo obtenerlo | `/newbot` a [@BotFather](https://t.me/BotFather) |
| Depende de terceros | No. Inmediato |
| URL pública | **Sí**: Telegram entrega por webhook, así que hace falta el túnel o un dominio |

Al crear la bandeja, Chatwoot registra `{FRONTEND_URL}/webhooks/telegram/<token>`
como webhook del bot. En realidad lo hace **cada vez que se guarda el canal**:
`before_save :setup_telegram_webhook` llama a `deleteWebhook` y luego a
`setWebhook` (`app/models/channel/telegram.rb`). Eso tiene dos consecuencias.
Lo que sigue en esta sección está leído en el código de 4.18.0 y no se ha
probado contra Telegram.

**Guardar la bandeja desde el panel de Chatwoot no vuelve a registrar el
webhook.** El panel solo pide el token al crear la bandeja. Y el canal solo se
guarda cuando la petición trae `bot_token`, que es su único campo editable. Por
eso, si el túnel cambia de dominio, pulsar *Update* en los ajustes de la bandeja
no arregla nada. Lo que sí vuelve a registrarlo es guardar el canal: por la API,
con el token (ver más abajo), o desde la consola:

```bash
# en local, y solo con un bot del local: apunta el bot al FRONTEND_URL actual
docker compose --env-file .env exec chatwoot-rails bundle exec rails runner 'Inbox.find(<bandeja>).channel.save!'
```

**Un bot, un webhook.** Telegram guarda **una sola** URL por bot, y gana la
última que se registra. Si el local y producción comparten bot, se queda con los
mensajes el último que guarda el canal. El otro deja de recibir, y ninguno de
los dos da error. **El local necesita su propio bot**, creado aparte con
`/newbot` (#73).

**Si algo falla, pregúntale al bot.** Las dos llamadas de abajo solo leen: no
cambian nada ni le escriben a nadie.

| Síntoma | Qué mirar | Llamada |
|---|---|---|
| Lo que se envía sale fallido con **401 Unauthorized** (#73) | Si el token sigue valiendo | `getMe`: devuelve `"ok": true` con el nombre del bot, o un 401 |
| No llega nada, y no hay error | A dónde entrega el bot | `getWebhookInfo`: `url`, `last_error_message`, `pending_update_count` |

```bash
read -rs TG_TOKEN    # pega el token: no se ve y no queda en el historial
curl -s "https://api.telegram.org/bot${TG_TOKEN}/getMe"
curl -s "https://api.telegram.org/bot${TG_TOKEN}/getWebhookInfo" | sed "s/${TG_TOKEN}/<token>/g"
unset TG_TOKEN
```

La `url` de `getWebhookInfo` lleva el token en la ruta, porque así la construye
Chatwoot. El `sed` lo tapa antes de que salga en pantalla.

**Si el token ya no vale**, porque se regeneró o se revocó, el vigente sale de
@BotFather (`/mybots` → el bot → *API Token*). Se pone en el canal por la API de
Chatwoot, con el token de acceso de un administrador de la cuenta (su perfil →
*Access Token*). Al guardarlo, Chatwoot vuelve a registrar el webhook, por lo
de arriba.

```bash
read -rs TG_TOKEN
curl -s -X PATCH "<chatwoot>/api/v1/accounts/<cuenta>/inboxes/<bandeja>" \
  -H 'api_access_token: <token-de-acceso>' -H 'content-type: application/json' \
  -d "{\"channel\":{\"bot_token\":\"${TG_TOKEN}\"}}" | sed "s/${TG_TOKEN}/<token>/g"
unset TG_TOKEN
```

No borres la bandeja para crearla otra vez: en Chatwoot, borrar una bandeja
borra sus conversaciones (`has_many :conversations, dependent: :destroy_async`).

**El túnel también hace falta para *salir*, y solo con ciertos adjuntos.** No es
simétrico y confunde:

| Qué se manda | Cómo lo manda Chatwoot | ¿Necesita URL pública? |
|---|---|---|
| Texto | En el cuerpo de `sendMessage` | No |
| Documento (PDF, zip…) | Multipart, subiendo los bytes | No |
| Audio, imagen, vídeo | `sendMediaGroup` con `media: <url>` | **Sí** |

En el tercer caso Telegram **descarga el fichero él mismo** de la URL que
Chatwoot le pasa, que se construye con `FRONTEND_URL`
(`app/services/telegram/send_attachments_service.rb`, línea 9). Con el túnel
caído, Telegram responde `400 … WEBPAGE_CURL_FAILED`, Chatwoot marca el mensaje
como `failed`, y el espejo lo refleja.

Lo que hace esto difícil de ver: una nota de voz falla mientras un PDF pasa por
el mismo camino sin problema, así que parece un fallo del audio y no de la red.

## Notas de voz: qué hace falta en cada canal

Medido canal por canal, porque no se deduce de la documentación de ninguno.

**Solo WhatsApp Cloud entiende «esto es una nota de voz».** La marca
`is_voice_message` se lee en **un único sitio** de todo el Ruby de Chatwoot
(`whatsapp_cloud_service.rb`), y exige las tres cosas a la vez:

```ruby
type == 'audio' && attachment.meta&.dig('is_voice_message') && attachment.file.content_type == 'audio/ogg'
```

En los demás canales la marca se guarda y **no la lee nadie**: la nota viaja como
un adjunto de audio normal.

| Canal | Cómo llega | Formato que hace falta |
|---|---|---|
| WhatsApp Cloud | Burbuja PTT de verdad | `audio/ogg` exacto, mono y con la marca |
| WhatsApp Twilio | Audio reproducible, sin PTT | `audio/ogg` y mono; con `audio/opus` falla |
| Telegram | Pista de audio, sin PTT | Ogg, MP3 o M4A. **WebM no** |
| Facebook · Instagram · Line | Adjunto de audio por URL | — |
| TikTok | **No admite audio**: solo JPG y PNG | — |
| SMS | Sin adjuntos | — |

Dos trampas que costaron encontrarse, las dos del mismo tipo —el contenedor y la
etiqueta importan más que el códec, que en todos los casos es el mismo Opus:

**El navegador graba WebM aunque le pidas Ogg.** Y Telegram no admite WebM como
audio: lo manda por `sendDocument` y llega como fichero adjunto. Además
`message_builder.rb:74` descarta `is_voice_message` si el tipo no es ya `audio`,
así que la marca se pierde por el camino. La solución es la del propio Chatwoot:
recontenedorizar WebM→Ogg antes de subir, sin transcodificar. Nosotros lo hacemos
en `handlers/chatwoot/attachments.ts`, importando **su** módulo desde el
submódulo.

**ActiveStorage vuelve a etiquetar el Ogg/Opus como `audio/opus`.** Da igual lo
que declares al subir: Marcel lo redetecta por los bytes. Twilio entonces
responde `63019 Media failed to download` —comprobado con el mismo fichero: con
`audio/opus` falla, con `audio/ogg` se entrega—. Chatwoot conoce este problema y
tiene el arreglo (`normalize_opus_content_type`), pero **solo lo aplica en la
ruta de WhatsApp Cloud**, no en la de Twilio. Es un fallo suyo, no nuestro, y le
pasa también a una nota grabada desde su propio panel.

**Nosotros lo parcheamos**, porque sin él una nota de voz por WhatsApp/Twilio no
sale. El parche está en [patches/](../../patches/), se aplica al construir la
imagen, y el issue para quitarlo está redactado en
[docs/upstream/chatwoot-content-type-opus.md](../upstream/chatwoot-content-type-opus.md).
Telegram no estaba afectado.

**WhatsApp solo reproduce Ogg/Opus mono** («mono input only», en su tabla de
medios). Medido el 2026-09-27 con el número del dueño: una nota estéreo llegó,
Twilio la dio por leída y el teléfono decía «This audio is no longer
available». Ni Twilio ni Chatwoot dan ningún error.

- **La grabadora no puede pedir mono.** El puente del sandbox de Twenty (2.42.6)
  reduce las opciones de `getUserMedia` a «audio sí o no», y el host abre el
  micrófono con las de por defecto.
- **Se arregla al mandarla**, en `handlers/chatwoot/opus-mono.ts`: la nota sale
  declarada mono, sin recodificar. La cabecera de un Ogg/Opus dice cuántos
  canales *salen* y cualquier Opus se decodifica en mono (RFC 7845 §5.1 y
  §5.1.1.2), así que el reproductor mezcla los dos canales.
- **Un audio que no es nota de voz va tal cual.**

### Twilio · SMS y WhatsApp
| | |
|---|---|
| Credenciales | `account_sid`, `auth_token` (o API key secret), `phone_number`, y `medium` = `sms` o `whatsapp` |
| Cómo obtenerlas | Consola de Twilio → Account → API keys & tokens |
| Depende de terceros | Número comprado. WhatsApp además exige aprobación del sender por Twilio |
| URL pública | Sí, para recibir |

Twilio **no pasa por el controlador genérico de inboxes**: su lista de tipos
admitidos es `web_widget api email line telegram whatsapp sms`, y ahí `sms` es
Bandwidth, no Twilio. Va por `/api/v1/accounts/{id}/channels/twilio_channel`,
que además valida las credenciales contra Twilio y **configura el webhook al
crear el inbox**. El panel ya lo hace por la ruta correcta.

> **Desde Chatwoot 4.18.0 eso vale también para WhatsApp, y es destructivo.**
> Hasta 4.17.1 el alta hacía `setup_webhooks if @twilio_channel.sms?`: en
> WhatsApp no tocaba nada y el webhook del sender había que ponerlo a mano.
> En 4.18.0 la condición desapareció y el alta **reescribe el `callback_url` del
> remitente en tu cuenta de Twilio**, con la URL que esa instancia de Chatwoot
> tenga en su `FRONTEND_URL`.
>
> O sea: dar de alta el mismo número desde otra instancia —un local detrás de un
> túnel, una copia de staging— le quita la entrega a la que lo tenía, en
> silencio y sin error. Twilio acepta el cambio y deja de repartir.
>
> Por eso el panel de Twenty **se niega** a crear una bandeja con
> `medium: whatsapp` cuando la instancia no es la pública: compara el origen que
> Chatwoot escribiría —el `callback_webhook_url` de las bandejas— con
> `CHATWOOT_PUBLIC_URL` (#165). Desde producción pasa; desde cualquier otro
> sitio, no.

**Usá API Keys, no el auth token maestro**: se revocan sin tocar la cuenta.
Chatwoot cifra el token en base solo si `ACTIVE_RECORD_ENCRYPTION_*` está puesto
— ya lo está en nuestro compose.

Para WhatsApp por Twilio hay que tener plantillas aprobadas antes de poder
iniciar una conversación; responder dentro de la ventana de 24 h no las necesita.

### LINE
| | |
|---|---|
| Credenciales | `line_channel_id`, `line_channel_secret`, `line_channel_token` |
| Cómo obtenerlas | Consola de LINE Developers → canal de Messaging API |
| Depende de terceros | Cuenta oficial de LINE |

### Email compartido
| | |
|---|---|
| Credenciales | Dirección, y servidor/puerto/usuario/contraseña de IMAP y de SMTP |
| Depende de terceros | Un buzón dedicado |
| URL pública | No: Chatwoot va a buscar el correo por IMAP |

> **La regla del §10 del plan.** Una dirección se conecta a **uno solo** de los
> dos sistemas. Buzones personales → sync de Twenty. Buzones compartidos
> (`soporte@`, `hola@`) → Chatwoot. Si la misma dirección entra por ambos lados,
> cada email aparece dos veces en la ficha del cliente y nadie sabe cuál
> responder.

Con Gmail hace falta contraseña de aplicación si hay verificación en dos pasos.

## Se conectan en el panel de Chatwoot

> Estos canales no pasan por el alta de Twenty, así que sus colaboradores los
> pone el barrido y no la creación: hasta quince minutos de espera, o un
> `POST /s/chat/reconcile` para no esperar. Ver
> [«Y que los agentes sean colaboradores de la bandeja»](#y-que-los-agentes-sean-colaboradores-de-la-bandeja).


El panel de ajustes tiene un botón por canal que abre Chatwoot **ya logueado**,
en la pantalla de alta correspondiente. El enlace es de un solo uso y caduca en
minutos.

### Todos entran como el mismo usuario, y ese usuario tiene un techo

El enlace no es de quien lo pide. `ssoLink` lo saca siempre para el usuario de
Chatwoot guardado en la clave `chatwoot.agentUserId` de la app: en producción
es el 2, «Twenty Chat». Así que todos los administradores entran al panel como
la misma persona.

Cada entrada deja un token que dura **dos meses** (`token_lifespan`). Chatwoot
admite **25 vivos por usuario**: es `MAX_USER_SESSIONS`, y vale 25 si no está
puesta. Al llegar al techo, el navegador no entra. Recibe un **409 con la lista
de sesiones abiertas** para cerrar una
(`app/controllers/devise_overrides/sessions_controller.rb`). Si Chatwoot no
tiene registradas todas las sesiones, no pregunta: echa a la más vieja. En los
dos casos se echa a otro administrador, porque todas las sesiones son del mismo
usuario. El contador solo baja cuando alguien cierra sesión en el panel o cuando
pasan los dos meses.

Medido el 2026-09-22 en producción: **2 de 25** (#174). Hacen falta 25 entradas
en dos meses, así que no urge. Pero cuando pase, el síntoma no se parece a su
causa. Para volver a medirlo:

```bash
# producción; en local, lo mismo con `docker compose --env-file .env exec chatwoot-rails`
railway ssh --service chatwoot-rails 'bundle exec rails runner "now = Time.current.to_i; puts %Q(Límite: #{ENV.fetch(%q(MAX_USER_SESSIONS), %q(25, sin poner))}); User.order(:id).each { |u| puts [u.id, u.name, (u.tokens || {}).count { |_, v| v[%q(expiry)].to_i > now }].join(%q( · )) }"'
```

Da una línea por usuario: id, nombre y tokens vivos. Cuenta igual que Chatwoot
(`active_token_count`).

> **Si vas por SQL**, la columna `tokens` guarda un JSON **dentro de una cadena
> JSON**, y `jsonb_each(tokens::jsonb)` falla con `cannot call jsonb_each on a
> non-object`. Primero hay que desenvolverla: `(tokens::jsonb #>> '{}')::jsonb`.

Si algún día se acerca al techo, la salida es dejar de compartir usuario: que el
panel entre con el usuario de Chatwoot de cada miembro. Ese usuario ya existe,
porque es el que firma las respuestas desde la Bandeja
(`handlers/chatwoot/identity.ts`). Pero se crea como `agent`, y el panel hace
falta para dar de alta canales, que es cosa de administrador. Así que el cambio
no es solo de a quién se pide el enlace.

### Facebook e Instagram
Una **sola app de Meta** cubre los dos. Hace falta:

1. App en [Meta for Developers](https://developers.facebook.com) con los
   productos *Messenger* e *Instagram*.
2. Permisos `pages_messaging`, `instagram_manage_messages` y los de lectura de
   páginas, que requieren **revisión de Meta**.
3. En Chatwoot self-hosted, las variables `FB_APP_ID`, `FB_APP_SECRET` y
   `FB_VERIFY_TOKEN`, más `IG_VERIFY_TOKEN` para Instagram.
4. Cuenta de Instagram **profesional**, vinculada a una página.

> La revisión de Meta puede tardar semanas y no depende de nosotros. Conviene
> abrirla en cuanto se sepa que el canal hace falta, no cuando ya urge.

### TikTok
Cuenta de TikTok Business y app aprobada. Mismo patrón que Meta: revisión previa.

### WhatsApp por Meta Cloud API
Alternativa a Twilio, más barata con volumen porque no hay margen de
intermediario. Exige número verificado y verificación del negocio en Meta. La
migración desde Twilio cambia el inbox, no la arquitectura.

## Twilio y los Messaging Services: dónde se cambia el webhook

> **Desde 4.18.0 esto es para arreglar, no para montar.** El alta ya deja el
> webhook puesto. Lo de abajo sigue valiendo para cuando hay que repararlo —
> alguien lo cambió en la consola, o un Messaging Service lo sobrescribe — y para
> entender qué nivel manda. Ojo con una limitación que quedó de esa versión:
> `GET /inboxes/:id/health` y `register_webhook` **rechazan** las bandejas con
> `medium: whatsapp`, así que comprobarlo desde Chatwoot no se puede todavía
> (#172, y el informe en `docs/upstream/`).

Si el número pertenece a un **Messaging Service**, la `inbound_request_url` del
servicio **manda sobre el webhook del sender**. Cambiar el sender parece
funcionar —la API acepta el cambio y devuelve la URL nueva— pero al terminar de
procesar **revierte solo** al valor del servicio, sin error ni aviso.

```bash
# el sitio correcto cuando hay Messaging Service
curl -sX POST "https://messaging.twilio.com/v1/Services/<MG…>" \
  -u "<account_sid>:<auth_token>" \
  --data-urlencode "InboundRequestUrl=https://<host>/twilio/callback" \
  --data-urlencode "InboundMethod=POST"
```

Comprobá **los dos niveles** después de cambiarlo: el servicio y el sender
(`/v2/Channels/Senders?Channel=whatsapp`). Si no coinciden, el que vale es el
del servicio.

## Un número, un webhook

Un sender de WhatsApp entrega a **un solo** destino. Si el número ya lo usa otro
proyecto, apuntarlo a Chatwoot **rompe ese otro proyecto**. Antes de tocarlo:

1. Anotá la URL actual — es la única forma de volver atrás.
2. Confirmá con quien corresponda que ese flujo puede dejar de recibir.
3. Si los dos tienen que convivir, hace falta un número aparte.

## SMS internacional hacia números de EE.UU.

Un SMS enviado desde Latinoamérica a un número largo estadounidense **suele no
llegar nunca**: la operadora de origen lo descarta sin devolver error, y en el
log de Twilio no aparece absolutamente nada. Si el SMS importa como canal, hace
falta un número local del país de los clientes. WhatsApp no tiene esa
limitación.

## Comprobar que un canal quedó bien

```bash
# lista los inboxes de la cuenta del workspace
curl -s -X POST http://localhost:3000/s/chatwoot/manage-inbox \
  -H "Authorization: Bearer <api-key-de-twenty>" \
  -H 'content-type: application/json' \
  -d '{"operation":"listInboxes"}'
```

Después, mandá un mensaje real por ese canal y comprobá que aparece en la
**Bandeja** de Twenty. Que el inbox exista no prueba que entregue: lo único que
lo prueba es un mensaje que llega.

### Y que los agentes sean colaboradores de la bandeja

En Chatwoot, un agente solo ve y escribe en una conversación si es **miembro de
su bandeja** (`app/policies/conversation_policy.rb`). Una bandeja recién creada
nace sin nadie, y responder desde la Bandeja de Twenty da un 401 que el agente
lee como «no se envió» sin más explicación (#76).

```bash
# quién es colaborador de la bandeja 3
curl -s http://localhost:3001/api/v1/accounts/1/inbox_members/3   -H 'api_access_token: <token-del-agente-compartido>'
```

Dos puertas lo cubren solo, y conviene saber cuál actúa en cada caso:

| Cómo se conectó el canal | Quién añade a los agentes |
|---|---|
| Desde **Twenty** (Ajustes → Apps → Chat → Conectar un canal) | El alta misma, al crear la bandeja |
| Desde el **panel de Chatwoot** (Instagram, Facebook, WhatsApp Cloud, email) | El barrido `chat-reconcile`, que corre cada quince minutos |

Así que un canal conectado en Chatwoot puede tardar hasta un cuarto de hora en
dejar responder. Para no esperar, `POST /s/chat/reconcile`: la respuesta trae
**Colaboradores añadidos** en el bloque de bandejas.

Si aun así da 401, el arreglo a mano es Settings → Inboxes → la bandeja →
*Collaborators* → añadir a los agentes → *Update*.

## Si un canal deja de recibir: los avisos del barrido

Un canal roto no da error: se ve igual que un canal al que nadie escribe. Por eso
el barrido `chat-reconcile` deja dos avisos sin destinatario en la vista de
**avisos sin leer** (#28):

| Aviso | Cuándo sale | Qué mirar |
|---|---|---|
| **Se perdieron webhooks** | Una pasada repone 5 mensajes o más, o repone algo dos pasadas seguidas | Que Chatwoot siga entregando el webhook de la cuenta a Twenty (`CHATWOOT_WEBHOOK_URL`) y que el worker de Twenty esté corriendo |
| **Bandeja en silencio** | Una bandeja activa que ya recibió algo lleva 48 horas sin recibir nada | Que el proveedor siga entregando a Chatwoot: en Twilio, el webhook del sender (ver arriba); en Telegram, el token y el webhook del bot ([cómo mirarlos](#telegram)) |

Sale un aviso por avería, no uno cada quince minutos. Para no esperar a la
próxima pasada, usa `POST /s/chat/reconcile`: la respuesta trae `alerts`.

Una bandeja con poco tráfico puede pasar 48 horas en silencio sin que nada esté
roto. En ese caso basta con marcar el aviso como leído: no vuelve a salir hasta
que la bandeja reciba algo y se quede callada otra vez.

## Nunca borres una cuenta por la Platform API sin limpiar detrás

`DELETE /platform/api/v1/accounts/{id}` borra la cuenta pero **deja su fila en
`platform_app_permissibles`**. A partir de ahí, `GET /platform/api/v1/accounts`
devuelve **500 para siempre**: la vista hace `.map(&:permissible)`, se encuentra
un `nil` y revienta con `undefined method 'id' for nil`.

El síntoma no apunta a la causa —parece que la Platform API está caída— y
rompe el aprovisionamiento, que necesita listar cuentas para ser idempotente.

```sql
-- limpiar los huérfanos
DELETE FROM platform_app_permissibles p
WHERE p.permissible_type = 'Account'
  AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id = p.permissible_id);
```

Lo detectan los tests de contrato (`tests/contract/run.mjs`), que es como
apareció.
