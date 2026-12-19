# Runbook — entorno local

Levantar el stack completo en tu máquina y dejar la app de Chat instalada en Twenty.

## Requisitos

| | |
|---|---|
| Docker | con al menos 6 GB de RAM asignados. El stack son nueve servicios, ocho en marcha: el noveno solo construye la imagen parcheada de Chatwoot y termina |
| Node | **24.5** (`nvm use 24.5.0`), que es el que fija CI. Por debajo de 22.18 `yarn test` ni arranca: los patrones glob de `node --test` llegaron en Node 22 |
| Disco | ~8 GB para imágenes y volúmenes |

## 1 · Clonar con submódulos

```bash
git clone --recurse-submodules https://github.com/DanielRojas-hub/omnichannel-crm-suite.git
```

Si ya clonaste sin ellos: `git submodule update --init --recursive`.

> Los submódulos **hacen falta para compilar**, no solo para leer.
> `apps/chat-app` importa un módulo de `vendor/chatwoot` —el recontenedorizador
> de notas de voz—, así que sin ellos el `twenty apply` falla al resolverlo.

Los submódulos son **shallow**: traen solo el commit del tag pineado. Para trabajar sobre el
historial de un upstream, `git -C vendor/twenty fetch --unshallow`.

## 2 · Generar secretos

```bash
./infra/scripts/gen-secrets.sh
```

Escribe `infra/.env` con permisos 600. No se commitea y no debe salir de tu máquina.

> Regenerar este fichero invalida todo lo ya cifrado en ambas bases. Si perdés
> `CHATWOOT_AR_PRIMARY_KEY`, los tokens de Twilio y Meta guardados quedan irrecuperables.

## 3 · Levantar

```bash
cd infra && docker compose --env-file .env up -d
```

El primer arranque tarda unos minutos: `chatwoot-prepare` corre las migraciones y sale,
y solo entonces arranca `chatwoot-rails`, con Sidekiq dentro. Chatwoot **no** corre
migraciones al arrancar; sin ese job, el primer boot falla y el segundo también.

Comprobar:

```bash
docker compose --env-file .env ps
```

Los ocho deben estar `running`, y los que tienen healthcheck en `healthy`. `chatwoot-prepare` aparece como salido con código 0: es su trabajo.

| Servicio | URL |
|---|---|
| Twenty | http://localhost:3000 |
| Chatwoot | http://localhost:3001 |

## 4 · Crear el workspace de Twenty *(manual)*

Abrí http://localhost:3000 y registrate con email y contraseña. Es una instancia local
y desechable, pero la contraseña la elegís vos: no la pongas en ningún fichero del repo.

## 5 · Conectar el CLI y sincronizar la app

Creá una API key en Twenty: **Settings → APIs & Webhooks → Create API key**. Se muestra
una sola vez.

```bash
cd apps/chat-app
nvm use 24.5.0
yarn install
yarn twenty remote:add --url http://127.0.0.1:3000 --as tcs
```

> **No pases `--api-key` vacía.** Esto decía que sin valor detrás el CLI la pide en un
> prompt oculto; en la 2.39.0 responde `error: option '--api-key <apiKey>' argument
> missing`. Su propia ayuda lo aclara —«API key for non-interactive auth»—, así que para
> el flujo interactivo hay que **omitir la bandera entera**.

Después:

```bash
yarn twenty -r tcs plan     # muestra qué cambiaría, sin aplicar
yarn twenty -r tcs apply    # aplica el manifiesto
yarn twenty -r tcs dev      # modo watch, para iterar
```

**Siempre con `-r tcs`.** Sin él, el CLI usa el remote por defecto, y ese puede
ser producción (`remote:list` dice cuál es).

Al terminar aparece **Bandeja** en la barra lateral de Twenty.

> ### Dos trampas del CLI, verificadas en v2.37.0
>
> **1 · No uses `local` como nombre de remote.**
> `getRemotes()` incluye siempre `local`, exista o no en tu configuración. Con
> `--as local`, `remote:add` toma la rama de "remote existente", usa el `apiUrl`
> *guardado* y **descarta silenciosamente tu `--url`**. Como el valor por defecto es
> `http://localhost:2020` —el puerto del contenedor de desarrollo del scaffolder, que
> este stack no levanta—, el resultado es un `Cannot connect to Twenty server` que no
> tiene nada que ver con tu servidor. Cualquier otro nombre funciona.
>
> **2 · OAuth no está disponible.**
> El flujo del navegador necesita que el servidor publique un `cli_client_id` en
> `/.well-known/oauth-authorization-server`, y eso requiere que exista la registración
> de aplicación del CLI, que la imagen self-hosted no siembra. El endpoint responde sin
> ese campo y el CLI cae a pedir la API key. Por eso el camino documentado es
> `--api-key`, no porque OAuth sea peor.

## 6 · Conectar la app con Chatwoot

1. En Chatwoot, creá el super admin: `docker compose --env-file .env exec chatwoot-rails bundle exec rails c` y desde ahí un `SuperAdmin`. O usá la cuenta creada en el onboarding de http://localhost:3001.
2. Entrá a http://localhost:3001/super_admin → **Platform Apps** → creá uno y copiá su token.
3. Pegalo en `infra/.env` como `CHATWOOT_PLATFORM_APP_TOKEN`, y también en las variables del registro de la app dentro de Twenty (Settings → Apps → Developer → Chat → Config).
4. Reiniciá `twenty-server` para que la app lea el token nuevo: `docker compose --env-file .env restart twenty-server`. El worker corre dentro del mismo proceso, así que se reinicia con él.

## Operaciones

**Ver logs de un servicio**
```bash
docker compose --env-file .env logs -f chatwoot-rails
```

**Consola de Rails**
```bash
docker compose --env-file .env exec chatwoot-rails bundle exec rails c
```

**Reiniciar de cero** — destruye todos los datos locales:
```bash
docker compose --env-file .env down -v
```

**Backup antes de una actualización**
```bash
docker compose --env-file .env exec twenty-db   pg_dumpall -U postgres > /tmp/twenty-backup.sql
docker compose --env-file .env exec chatwoot-db pg_dumpall -U postgres > /tmp/chatwoot-backup.sql
```

**La copia de Railway, en local (#64).** El perfil `backup` corre el mismo script y la misma
imagen que el cron `db-backup` de Railway. Deja un volcado de cada base en un S3 local, que
es rclone sirviendo S3 sobre el volumen `backup-s3-data`. Un `up` normal no lo arranca.

```bash
docker compose --env-file .env --profile backup run --rm backup
```

- Pide `BACKUP_S3_ACCESS_KEY_ID` y `BACKUP_S3_SECRET_ACCESS_KEY` en `infra/.env`.
  `gen-secrets.sh` ya las escribe. En un `.env` anterior, se añaden a mano con
  `openssl rand -hex 8` y `openssl rand -hex 24`.
- `BACKUP_PRUNE_DRY_RUN=true` delante de la orden dice qué podaría, sin borrar.
- Los ficheros quedan en el volumen, en `db-backups/twenty/` y `db-backups/chatwoot/`.
  Para verlos: `docker compose --env-file .env --profile backup exec backup-s3 ls -R /data`.
- El S3 local sigue encendido después de la pasada. Para pararlo:
  `docker compose --env-file .env --profile backup stop backup-s3`.
- Si `docker pull` se queda colgado sin decir nada, puede ser el ayudante de credenciales
  de Docker Desktop (`docker-credential-desktop`), que no responde. Pasó el 2026-09-26. Las
  imágenes son públicas: se bajan sin credenciales con un `DOCKER_CONFIG` temporal que no
  tenga `credsStore`.

Cómo restaurar uno de estos ficheros: [rollback.md](rollback.md), §3.

## Notas de seguridad del entorno local

- `LOGIC_FUNCTION_TYPE=LOCAL` ejecuta cada logic function en **un proceso hijo sin
  sandbox** (`local.driver.ts`, `LocalChildProcessRunnerService` en v2.39.1): no es el
  proceso del servidor, pero tiene red y disco. Es aceptable mientras el único código
  que corre sea el nuestro. Antes de permitir apps de terceros, hay que pasar a `LAMBDA`.
- Chatwoot corre con la imagen `-ce`, sin el directorio `enterprise/`. `DISABLE_ENTERPRISE=true`
  queda como red de seguridad por si alguien cambia la imagen por la completa.
- `ENABLE_ACCOUNT_SIGNUP=false`: nadie se registra solo en Chatwoot. Las cuentas las crea
  la propia app por Platform API al instalarse (`provision-workspace.logic-function.ts`),
  una por workspace de Twenty.

## 7 · Túnel público para canales que entregan por webhook

Telegram, Meta y Twilio no pueden alcanzar `localhost`. Hace falta exponer
**solo Chatwoot** — Twenty se queda dentro, y el tráfico entre ambos va por la
red interna de Docker.

```bash
./infra/scripts/tunnel.sh
```

Abre un túnel de cloudflared hacia el puerto 3001, escribe la URL pública en
`CHATWOOT_FRONTEND_URL` y reinicia Chatwoot para que la tome.

> **Los inboxes se quedan con la URL del momento en que se crearon.** Chatwoot
> registra el webhook en el proveedor al guardar el inbox, tomando la URL de
> `FRONTEND_URL`. Si el túnel cambia de dominio —y un túnel rápido cambia en
> cada reinicio— los inboxes ya creados siguen apuntando al viejo y dejan de
> recibir. Hay que volver a registrarlos, y en Telegram no basta con pulsar
> *Update* en el panel de Chatwoot: ver [canales.md](canales.md#telegram). Por
> eso esto sirve para desarrollo y no para enseñarle nada a un cliente: para
> eso, un despliegue con dominio estable.

**Al terminar, ciérralo con `--close`** (#130):

```bash
./infra/scripts/tunnel.sh --close
```

Mata el túnel, devuelve `CHATWOOT_FRONTEND_URL` a `http://localhost:3001` y
reinicia Chatwoot. Si solo se mata el proceso, Chatwoot sigue escribiendo el
dominio del túnel —que ya no existe— en lo que llega después.

> **Lo espejado con el túnel abierto se queda con su dominio.** Chatwoot
> construye la URL de cada adjunto con su `FRONTEND_URL`, y el espejo la guarda
> tal cual: al cerrar el túnel, esas imágenes, audios y vídeos dejan de cargar
> en la bandeja (`net::ERR_NAME_NOT_RESOLVED`). Se arreglan con
>
> ```bash
> ./infra/scripts/rehost-attachments.sh
> ```
>
> que reescribe el host de `dataUrl` y `thumbUrl` en el espejo local por el
> `FRONTEND_URL` actual. Solo toca direcciones de un túnel rápido o de
> `localhost:3001`, y pulsarlo dos veces no hace nada más. En Railway no hace
> falta: su dominio no cambia.

### Telegram

1. Habla con [@BotFather](https://t.me/BotFather) y crea un bot **solo para el
   local**: `/newbot`. No reutilices el de producción. Un bot tiene un solo
   webhook, y al guardar el canal aquí se lo quitarías a producción sin que
   ninguno de los dos dé error (#73).
2. Conéctalo desde Twenty (**Ajustes → Apps → Chat → Conectar un canal**) o en
   Chatwoot (**Settings → Inboxes → Add Inbox → Telegram**), pegando el token.
3. Chatwoot registrará `{FRONTEND_URL}/webhooks/telegram/<bot_token>` en Telegram.
   Para comprobar a dónde entrega y si el token sigue valiendo, ver
   [canales.md](canales.md#telegram).

## Trampas encontradas, para no volver a pisarlas

**El scope `SERVER` del key-value store no es un almacén: es un reclamo.** Se
describió aquí como un fallo de v2.37.0 —«devuelve el id del workspace en vez
del valor»— y es **por diseño**, y sigue igual en v2.39.1: `set` con `SERVER`
es `claimServerKey`, y el valor de una clave de servidor es siempre el id del
workspace que la reclamó; solo ese workspace puede sobrescribirla o borrarla
(`application-key-value.service.ts`, y la descripción del enum `AppKeyValueScope`
lo dice). Sirve para que varias instalaciones de una app se repartan algo
único; no para guardar un secreto. Para lo nuestro el scope es `WORKSPACE`,
que además es la granularidad correcta: cada workspace tiene su propia cuenta
de Chatwoot.

**Chatwoot exige contraseñas complejas al crear usuarios por Platform API.** Un
hex aleatorio corto es rechazado con un 422 que no explica el motivo. Hay que
mezclar mayúsculas, minúsculas, dígitos y símbolos.

**Chatwoot genera el secreto del webhook; no acepta el tuyo.** La API de
creación no admite `secret`, pero la respuesta sí lo devuelve. Como el webhook
es por cuenta, cada workspace tiene el suyo y hay que registrarlo.

**Chatwoot no entrega webhooks a direcciones privadas.** Filtra sus peticiones
salientes contra SSRF (`ssrf_filter`) y rechaza cualquier host que no resuelva
a una IP pública, así que `http://twenty-server:3000/...` —un nombre de la red
interna de Docker— falla con *"Hostname has no public ip addresses"*. El evento
se pierde **en silencio**: no hay reintento ni rastro en la interfaz. Se
habilita con `SAFE_FETCH_ALLOW_PRIVATE_NETWORK=true`, que ya está en el compose.
En un despliegue donde Twenty tenga dominio público no hace falta.

**El mismo evento llega con dos formas.** En los eventos de mensaje la
conversación viene anidada bajo `conversation`; en los de conversación, el
payload **es** la conversación y sus campos están en la raíz. Leer solo la
anidada descarta en silencio la mitad de los eventos suscritos.

**El tipo de canal viaja en la conversación, no en el inbox.** El objeto `inbox`
de los eventos de mensaje trae solo `id` y `name`; `channel` está en
`conversation.channel`.

**Nunca escribas nulos desde un webhook.** Los eventos de conversación no
incluyen el objeto `inbox`, así que escribir `null` en canal y bandeja los
borraría en cuanto un agente reasigna o cambia el estado — que es lo que hace
todo el día. Se escriben solo los campos que el evento realmente trae.
