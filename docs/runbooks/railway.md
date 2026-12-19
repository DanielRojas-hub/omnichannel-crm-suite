# Runbook — despliegue en Railway

Levantar la suite en Railway con dominios estables, y dejar la app de Chat instalada
en esa instancia de Twenty.

Esto es lo que resuelve el bloqueo que arrastraba medio proyecto: hasta ahora todo salía
por un túnel de `cloudflared` que cambia de nombre en cada reinicio, y Chatwoot graba la
URL del webhook en el proveedor **en el momento de crear el inbox**. El resultado no era
una incomodidad, era corrupción silenciosa: Twilio pasó días entregando a un túnel muerto
sin que nada lo dijera (`docs/evaluacion-2026-09-08.md`).

La infraestructura está declarada en [`../../.railway/railway.ts`](../../.railway/railway.ts).
Este documento es el orden en que se aplica y las cosas que solo se pueden hacer a mano.

## Requisitos

| | |
|---|---|
| CLI de Railway | **≥ 5.x**. El subcomando `config` —que es todo el IaC— no existe en la 4.x. `brew upgrade railway` |
| Cuenta de Railway | Hobby basta. Ver *Coste*, al final: el crédito de $5 no cubre un mes |
| `gh` | para disparar el workflow de la imagen |
| Node | para el SDK del IaC (`npm install` dentro de `.railway/`) |
| Docker | solo si querés reproducir el build de la imagen en local |

---

## 1 · Almacenamiento: buckets de Railway, verificado

En Railway un volumen pertenece a un servicio y **no se comparte**. El compose comparte
`twenty-storage` entre servidor y worker (y compartía `chatwoot-storage` entre rails y
sidekiq, hasta que Sidekiq pasó a correr dentro de Puma), así que los dos productos pasan a
object storage.

Para Twenty esto no es cuestión de adjuntos: **el código de las logic functions vive en el
file storage**. El driver LOCAL baja el bundle en cada ejecución (`local.driver.ts` →
`copyBuiltCodeInMemory` → `fileStorageService.downloadFile`), y el worker corre los tres
crones. Con un volumen propio y vacío, cada barrido moriría buscando un bundle que no
existe — y en silencio, porque `LogicFunctionTriggerJob` se traga los errores no
reintentables.

El riesgo era que el driver S3 de Twenty fija `forcePathStyle: true` **sin condición**
(`file-storage-driver.factory.ts:85`) mientras los buckets de Railway declaran
`AWS_S3_URL_STYLE=virtual-host`. **Probado el 2026-09-09 contra un bucket real, con el
mismo SDK y la misma bandera que usa Twenty: path-style funciona** — `put`, `get` y `list`
los tres. No hace falta Cloudflare R2 ni MinIO; los buckets de Railway valen para los dos
productos.

La prueba se hizo con un bucket suelto, `twenty-files` en `iad`. Hoy los buckets los crea el
IaC, todos en `sjc`, que es la región de los servicios:

- `twenty-storage` y `chatwoot-storage`, los ficheros de cada producto;
- `db-backups`, la copia diaria de las bases (#64), solo cuando se activa (ver «Copias de las
  bases»).

**No se crean ni se borran por CLI.** Un bucket borrado así deja su nombre quemado en el
proyecto: lo cuenta `.railway/railway.ts`. Las credenciales de uno se miran así:

```bash
railway bucket credentials --bucket twenty-storage -e production
```

> **Dos trampas del CLI, verificadas.** `bucket create` **exige** `--region` en modo no
> interactivo (`sjc`, `iad`, `ams`, `sin`). Y `bucket credentials` falla con *«is not
> deployed in environment production»* si no se le pasa `-e production` **explícito**,
> aunque `bucket info` diga que el entorno es ese.

Dos detalles que conviene saber y que el IaC ya resuelve solo:

- **El nombre real del bucket no es el que le diste**: Railway le añade un sufijo
  (`twenty-files-qqc3wevlo-x6`). Da igual, porque `ref(bucket, "BUCKET")` resuelve el real.
- **La región que devuelve es `auto`**, no un slug de AWS. Twenty la acepta: su tipo
  `AwsRegion` es de compilación y la validación en runtime es solo `@IsString()`, y su
  propia descripción admite «a provider-specific slug».

Si aun así se decidiera mover Twenty a otro proveedor, solo cambian las cinco
`STORAGE_S3_*`; Chatwoot no se toca, porque su `STORAGE_FORCE_PATH_STYLE` es una variable
y no una constante.

## 2 · Publicar la imagen parcheada

El `FROM` del Dockerfile va por tag, no por digest: dos builds en momentos distintos
pueden dar dos binarios. Por eso se construye una vez, en CI, y `chatwoot-rails` se ancla al
digest. (Hasta 2026-10 eran dos servicios, rails y sidekiq, que además tenían que correr el
mismo binario; desde entonces Sidekiq corre dentro de Puma.)

**El digest de `.railway/railway.ts` es anterior a ese cambio**: no lleva
`config/puma_con_sidekiq.rb`, y con él `chatwoot-rails` no arranca. Antes del próximo apply
hay que publicar la imagen y pegar el digest nuevo.

```bash
gh workflow run chatwoot-image.yml
```

El resumen del job trae la línea a copiar, pero **no la busques en el log**: ahí solo hay
digests de capas. La fuente autoritativa es el registro:

```bash
repo=danielrojas-hub/chatwoot; tag=v4.18.0-ce-parcheado
token=$(curl -s "https://ghcr.io/token?scope=repository:${repo}:pull&service=ghcr.io" \
        | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
curl -sI -H "Authorization: Bearer $token" \
  -H "Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.v2+json" \
  "https://ghcr.io/v2/${repo}/manifests/${tag}" | grep -i docker-content-digest
```

Pegá ese digest en `CHATWOOT_IMAGE`, arriba del todo de `.railway/railway.ts`.

> **El paquete queda público**, comprobado: ese mismo `curl` con un token anónimo devuelve
> 200. Railway lo baja sin credenciales, así que no hay que tocar los ajustes de los dos
> servicios. Redistribuir es legal —Chatwoot CE es MIT—; si algún día se pasa a privado,
> las credenciales de registro van a mano en cada servicio, porque el IaC no las declara.

> **Dos runs a la vez la primera vez.** El workflow se lista a sí mismo en `paths`, así que
> el merge que lo trae dispara un build *además* del que lances a mano, y los dos empujan el
> mismo tag. Por eso lleva `concurrency: chatwoot-image` con `cancel-in-progress: false`.

---

## 3 · Proyecto, entorno y secretos

```bash
railway login
railway init --name twenty-chatwoot-suite
railway link
```

> **Entorno nuevo, no reciclado.** Los creados antes de octubre de 2025 tienen red privada
> solo IPv6 y obligarían a bindear a `::` en todo. Los nuevos resuelven IPv4 e IPv6, y por
> eso el IaC puede usar `0.0.0.0` sin más.

Los secretos van como **variables compartidas del entorno**, no como variables de servicio.
Viene de cuando `twenty-server` y `twenty-worker` eran dos servicios y tenían que compartir
`APP_SECRET`, o los tokens que firmaba uno no los verificaba el otro. Desde 2026-10 el
worker corre dentro del servidor; se quedan compartidas porque una variable compartida es un
solo valor por definición.

Generalos con las mismas recetas de `infra/scripts/gen-secrets.sh` — **no reutilices las de
`infra/.env`**, que empezamos limpio:

```bash
echo "TWENTY_APP_SECRET=$(openssl rand -base64 32)"
echo "TWENTY_ENCRYPTION_KEY=$(openssl rand -base64 32)"
echo "CHATWOOT_SECRET_KEY_BASE=$(openssl rand -hex 64)"
echo "CHATWOOT_AR_PRIMARY_KEY=$(openssl rand -hex 16)"
echo "CHATWOOT_AR_DETERMINISTIC_KEY=$(openssl rand -hex 16)"
echo "CHATWOOT_AR_KEY_DERIVATION_SALT=$(openssl rand -hex 16)"
echo "CHATWOOT_PG_PASSWORD=$(openssl rand -hex 16)"
```

Se pegan en **Settings → Shared Variables** del entorno, con esos nombres exactos: son los
que referencia `ctx.shared.*` en el IaC, y los mismos que usa `infra/.env` para que no haya
que traducir entre los dos sitios.

> **Y tiene que ser por la interfaz, no por CLI.** `railway variable set` sin `--service`
> responde *«Project has no services»*: no sabe poner variables compartidas, y menos aún
> antes de que exista un servicio. Si se aplica el IaC con estos huecos vacíos, los
> servicios arrancan y se reinician en bucle hasta que se rellenen — ruidoso, pero
> inofensivo y recuperable con un redespliegue.

> **Guardalos donde guardes las de local.** Un backup de base **no** los restaura, y sin
> ellos lo cifrado es ilegible. Es la misma advertencia de `rollback.md`, ahora con más
> consecuencias.

---

## 4 · Primer apply

El SDK tiene que estar instalado o `config plan` se niega a correr:

```bash
cd .railway && npm install && cd ..
```

Va **dentro de `.railway/`, no en la raíz del repo**, aunque el mensaje de error del CLI
diga «install the package from the repository root». Funciona igual —la resolución de
Node lo encuentra— y así no aparece un `package.json` en la raíz que pueda confundir al
Yarn 4 de `apps/chat-app`.

```bash
railway config plan     # no toca nada; leelo entero
railway config apply
```

`plan` es también la validación del fichero. El SDK está en beta y avisa de cambios
incompatibles: si se queja de un campo, la fuente fiable es
`node_modules/railway/dist/index-*.d.ts`, no los docs, que van por detrás.

`plan` debe decir **9 a crear, 0 a cambiar, 0 a destruir** si el bucket del paso 1 ya
existe: lo adopta por nombre en vez de duplicarlo.

> ### `apply` dice «✓ Applied» aunque haya fallado
>
> Esto costó tres intentos y merece la pena entenderlo. El CLI decide qué imprimir
> mirando el `ok` de la respuesta, **no** el `status` del resultado. Cuando Railway
> rechaza el patch, la salida normal es indistinguible de un éxito: tick verde, sin
> errores, código de salida 0 — y no se creó nada.
>
> El error real solo aparece aquí:
>
> ```bash
> railway config apply --json
> ```
>
> y hay que buscarlo en `applyResult.status` y `applyResult.diagnostics`, muy por debajo
> del `"ok": true` de la primera línea.
>
> **Regla: después de cada `apply`, verificá con `railway service list` y
> `railway config plan` que existe lo que el plan decía.** El tick no es evidencia.

Al terminar hay siete servicios y dos buckets. Chatwoot todavía no responde: le falta el
dominio del paso siguiente.

---

## 5 · Generar los dominios

```bash
railway domain --service twenty-server  --port 3000
railway domain --service chatwoot-rails --port 3000
```

El `--port` explícito porque los dos escuchan en 3000 y la autodetección de
Railway puede elegir otro si la imagen expone más de uno.

Los dominios generados **no los declara el IaC** —solo los propios—, pero tampoco hace
falta: `SERVER_URL` y `FRONTEND_URL` referencian `${{RAILWAY_PUBLIC_DOMAIN}}`, que Railway
resuelve en despliegue. Por eso el orden apply→dominio funciona y no hay huevo-gallina.

Redesplegá los dos para que tomen el valor:

```bash
railway redeploy --service twenty-server
railway redeploy --service chatwoot-rails
```

> **Lo que el dominio gratis no da:** comodín de subdominios. Los `*.up.railway.app` son un
> nombre fijo, y los comodines solo existen en dominios propios. Eso deja fuera
> multi-workspace — que además necesita cerrar #42, así que el dominio no bastaría solo.

---

## 6 · Comprobar el Redis *(verificado: sale bien, pero comprobalo igual)*

BullMQ y Sidekiq **exigen** `maxmemory-policy noeviction`. El compose lo fija a propósito;
el comando de arranque que Railway pone a sus Redis **no lo fija**, así que depende del
valor por defecto. Con `allkeys-lru` se pierden jobs en silencio bajo presión de memoria, y
eso aparece semanas después pareciendo un fantasma.

**Comprobado el 2026-09-10 en esta instalación: los dos están en `noeviction` con
`maxmemory 0`**, que es lo correcto. Aun así conviene reconfirmarlo tras un cambio de
plantilla de Railway.

**Cómo comprobarlo, porque las dos vías obvias no sirven:** `railway connect` falla la
autenticación contra estos Redis (*«WRONGPASS invalid username-password pair»*), y
`redis-cli` no está en ninguna de las dos imágenes. Hay que hacerlo desde dentro de un
servicio, con lo que cada uno ya tiene:

```bash
# twenty-redis, hablando el protocolo a pelo desde Node
railway ssh --service twenty-server 'node -e "const net=require(\"net\");const u=new URL(process.env.REDIS_URL);const s=net.connect(u.port,u.hostname,()=>{s.write(\"AUTH \"+decodeURIComponent(u.password)+\"\r\nCONFIG GET maxmemory-policy\r\n\")});s.on(\"data\",d=>process.stdout.write(d.toString()));setTimeout(()=>process.exit(0),4000)"'

# chatwoot-redis, con el cliente que Chatwoot ya trae
railway ssh --service chatwoot-rails 'bundle exec rails runner "puts Redis.new(url: ENV[%q(REDIS_URL)], password: ENV[%q(REDIS_PASSWORD)].presence).config(%q(get), %q(maxmemory-policy)).inspect"'
```

Si alguno no dijera `noeviction`, hay que cambiar ese Redis por una imagen propia con el
mismo `command` que el compose: un `CONFIG SET` a mano no sobrevive a un reinicio.

## 7 · El primer usuario de Chatwoot *(manual, y no hay otra)*

No hay camino por interfaz. En producción `db/seeds.rb` solo pone la bandera de onboarding,
nuestro pre-deploy la **borra** acto seguido —porque mientras esté, cualquier ruta del panel
redirige al asistente, incluido el aterrizaje de un login SSO— y `ENABLE_ACCOUNT_SIGNUP` está
en `false`.

```bash
railway ssh --service chatwoot-rails
```

Y dentro:

```bash
bundle exec rails runner '
  u = User.new(name: "Daniel", email: "TU_EMAIL", password: "TU_PASSWORD", type: "SuperAdmin")
  u.skip_confirmation!
  u.save!
  puts "super admin creado: #{u.email}"
'
```

Después, en `https://<chatwoot>.up.railway.app/super_admin` → **Platform Apps** → crear uno
y copiar su token. Ese token es `CHATWOOT_PLATFORM_APP_TOKEN` del paso 10.

> La contraseña la elegís vos y **no va a ningún fichero del repo**.

---

## 8 · Crear el workspace de Twenty *(manual)*

Registro por email en `https://<twenty>.up.railway.app`. Misma regla con la contraseña.

---

## 9 · Desplegar la app de Chat

**Después de que S3 esté configurado y verificado**, no antes: `apply` sube el código de las
logic functions al file storage, y hacerlo con almacenamiento local lo deja en un disco
efímero.

API key en **Settings → APIs & Webhooks** (se muestra una sola vez), y:

```bash
cd apps/chat-app
nvm use 24.5.0
yarn install
yarn twenty remote:add --url https://<twenty>.up.railway.app --as railway
yarn twenty apply
```

> **La primera vez con #72, el apply borra un campo.** El estado de la conversación pasó de
> texto a SELECT borrando el campo viejo (`status`, TEXT) y creando el nuevo en el mismo
> apply ([migracion-estado.md](../migracion-estado.md)). El plan lo muestra como *destroyed*:
> confirmalo. **No uses `--no-delete`** en ese despliegue: el SELECT chocaría con el nombre y
> el apply fallaría sin tocar nada. Después, para no esperar al cron de quince minutos:
>
> ```bash
> curl -X POST https://<twenty>.up.railway.app/s/chat/reconcile \
>   -H "Authorization: Bearer <api key>" -H 'Content-Type: application/json' -d '{}'
> ```
>
> Las vistas creadas a mano con un filtro de estado pierden ese filtro.
>
> **Mejor el reconcile antes de que pase el barrido de SLA.** El barrido evalúa las
> conversaciones sin estado. Si llega antes que el reconcile, a una resuelta le puede
> crear un aviso de «SLA vencido» que no toca. Así pasó en producción el 2026-09-16: se
> esperó al cron, y la conversación 4 quedó resuelta con el semáforo en rojo y un aviso de
> más. Desde #132, el barrido siguiente apaga el semáforo, pero el aviso queda hasta que
> alguien lo lea. Con el worker todavía apagado (ver «Arrancar después de un stop»), el
> `curl` de arriba evita esa carrera.

> **En una instancia virgen, `plan` falla y `apply` no.** `plan` responde
> `No registration found for <uuid>. Create one first with createApplicationRegistration`
> porque es de solo lectura y el registro de la aplicación todavía no existe; `apply` lo
> crea al vuelo. En local nunca se ve, porque el registro quedó de la primera vez. O sea:
> la primera vez, `apply` directo; a partir de ahí `plan` ya sirve para previsualizar.

> **No pases `--api-key` vacía.** El runbook decía que sin valor detrás el CLI la pide en
> un prompt oculto; en la 2.39.0 eso **no es así** y responde `error: option '--api-key
> <apiKey>' argument missing`. Su propia ayuda lo aclara: `--api-key` es «API key for
> non-interactive auth». Para el flujo interactivo hay que **omitir la bandera entera**,
> que es como queda arriba.

**No uses `local` como nombre de remote**: el CLI descarta el `--url` y cae a
`http://localhost:2020`, y el error que da no tiene nada que ver con tu servidor.

---

## 10 · Variables de la app, dentro de Twenty

**Settings → Apps → Developer → Chat → Config.** Son variables del registro de la aplicación,
cifradas con `ENCRYPTION_KEY`, y **no** son las de Railway. No están en la ficha de la app
(Apps → Chat), cuya pestaña *Settings* es el panel de canales. Cada campo se guarda al escribir.

| Variable | Valor |
|---|---|
| `CHATWOOT_BASE_URL` | `http://chatwoot-rails.railway.internal:3000` |
| `CHATWOOT_PUBLIC_URL` | `https://<chatwoot>.up.railway.app` |
| `CHATWOOT_PLATFORM_APP_TOKEN` | el token del paso 7 |
| `CHATWOOT_WEBHOOK_URL` | `https://<twenty>.up.railway.app/s/chatwoot/webhook` |
| `OPS_SHARED_SECRET` | `openssl rand -hex 32` |

`BASE_URL` va por la red privada —la usa el servidor, no cuesta egress— y `PUBLIC_URL` es
la que necesita el navegador del agente para el enlace SSO y para los adjuntos, que se
sirven desde la URL firmada de Chatwoot sin copiar el fichero.

---

## 11 · Aprovisionar la cuenta de Chatwoot

`provision-workspace` **no va a correr solo**: una app registrada como `LOCAL` vía
`yarn twenty apply` salta la ruta de instalación y con ella los hooks (`docs/pendientes.md`).
Para eso está [`../../infra/scripts/provision-workspace.py`](../../infra/scripts/provision-workspace.py),
que replica sus cinco pasos:

```bash
export CW=https://<chatwoot>.up.railway.app
export TW=https://<twenty>.up.railway.app
export OPS=$(grep '^OPS_SHARED_SECRET=' infra/.env.railway | cut -d= -f2)
export PT=$(railway ssh --service chatwoot-rails \
    'bundle exec rails runner "print %Q(<<<) + PlatformApp.first.access_token.token + %Q(>>>)"' \
    2>/dev/null | tr -d '\r' | grep -o '<<<[^>]*>>>' | head -1 | sed 's/^<<<//; s/>>>$//')
python3 infra/scripts/provision-workspace.py
```

Sale bien cuando el paso 5 devuelve `{"ok":true,...,"roundTrip":{"matches":true}}` — ese
`matches` es la app confirmando que escribió y releyó el token del agente en el key-value.

> **Una sola vez por workspace.** Es idempotente por el lado de Twenty
> —`register-account` sobrescribe— pero **no** por el de Chatwoot: cada pasada crea una
> cuenta nueva.

> **Sin este paso, el workspace rechaza los webhooks** (#42): un workspace sin cuenta de
> Chatwoot no espeja nada, aunque la firma cuadre. Antes de desplegar esa versión sobre
> un workspace que ya funciona, comprobá que está aprovisionado. La consulta lista solo
> nombres de clave, no valores:
>
> ```bash
> printf "SELECT key FROM core.\"keyValuePair\" WHERE key = 'chatwoot.accountId' OR key LIKE 'chatwoot.account.%%.webhookSecret';\n\\q\n" | railway connect twenty-db
> ```
>
> Tiene que salir `chatwoot.accountId`. Si no sale, corré el script de arriba **antes** de
> desplegar. Sin la clave `…webhookSecret`, el receptor firma con el `CHATWOOT_WEBHOOK_SECRET`
> de la app.

## 12 · Dar de alta un canal

`docs/runbooks/canales.md`. Telegram es el más barato de verificar.

---

## Verificación

No está hecho hasta que estos ocho pasan. En orden:

1. **Los buckets.** Subir y recuperar un fichero en Twenty (avatar) y otro en Chatwoot
   (adjunto).
2. **`/healthz` y `/api`** responden por sus dominios públicos.
3. **El worker ejecuta de verdad.** Esperar un ciclo de `chat-reconcile` (`*/15`) y
   confirmar en `railway logs --service twenty-server` (el worker corre dentro) que el cuerpo
   corrió. Al arrancar tiene que salir «QueueWorkerModule dependencies initialized». **Miralo
   explícitamente**: `LogicFunctionTriggerJob` se traga los errores no reintentables y marca
   el trabajo como completado, que es lo que durante días pareció «el cron no ejecuta».
4. **Webhook con firma verificada.** Mensaje entrante → conversación espejo en la Bandeja.
5. **La vuelta.** Responder desde la Bandeja → llega al canal.
6. **Nota de voz por WhatsApp/Twilio, en las dos direcciones.** No des el parche de opus por
   bueno: con almacenamiento local, Rails servía el fichero y ponía el `Content-Type` desde
   `blob.content_type`, que es justo lo que el parche arregla. Con S3 viaja como
   `response-content-type` y depende de que el object store lo honre. Si vuelve el
   `63019 Media failed to download`, el parche regresó.
7. **Reiniciar `chatwoot-rails` y comprobar que el inbox sigue entregando.** Es *la* prueba
   de que el problema original está resuelto: es exactamente lo que hoy rompe.
8. **`tests/contract/`** contra Railway, con `TWENTY_API_KEY` puesta — sin ella el runner
   omite 17 sondas en silencio.

### Un aviso del registro que conviene conocer (#144)

Twenty acelera el encolado por app: **500 trabajos por minuto**, ventana de 60 s
(`APPLICATION_JOB_ENQUEUE_RATE_LIMITING_LIMIT`), y 2000 por registración. Lo que pasa del
tope **no se encola**, y el servidor lo escribe así:

```
Enqueue throttled for application <id> (registration <id>) in workspace <id>: skipping N logic function trigger(s)
```

Buscalo con `railway logs --service twenty-server | grep "Enqueue throttled"` cuando un
barrido grande o un backfill toque muchas conversaciones. Cada cambio de `status` en una
conversación cuesta **cinco** trabajos —cuatro agentes y el empujón a Chatwoot—, así que el
tope llega a unos 100 cambios de estado por minuto. El pico que hemos tenido fueron 63 en un
minuto, en local. Si aparece el aviso, se sube el límite por variable de entorno o se
reducen los disparadores; `batchMode` no sirve mientras escribamos de una en una
(ver `docs/twenty-2.41-oportunidades.md` §2.3).

---

## Operaciones

```bash
railway logs --service chatwoot-rails          # logs
railway ssh --service chatwoot-rails           # consola
railway variables --service twenty-server      # ver variables
railway bucket credentials --bucket twenty-storage -e production   # credenciales S3
railway redeploy --service twenty-server       # redesplegar sin rebuild
```

**Consola de Rails:** `railway ssh --service chatwoot-rails` y dentro `bundle exec rails c`.

**Backups.** Una vez activada, la copia es el cron `db-backup`: un volcado lógico de cada
base al día, en el bucket `db-backups` (ver «Copias de las bases», abajo). Mientras no esté
activada, `chatwoot-db` **no tiene copia**. La del volumen pide subir de plan y
`backupSchedules` no sobrevive al motor del CLI (ver trampas). La de `twenty-db` la
gestiona Railway y es *crash-consistent*: equivale a un corte de luz, no a un volcado. Antes
de una ventana de actualización sigue valiendo el `pg_dumpall` de `upgrade.md`, porque la
copia diaria puede tener un día.

**Actualizar la imagen de Chatwoot.** Cuando `upstream-watch` mueva `CHATWOOT_TAG`:
`gh workflow run chatwoot-image.yml`, copiar el digest nuevo a `.railway/railway.ts`,
`railway config apply`.

---

## Copias de las bases (#64)

Cada día a las 07:30 UTC (las 03:30 en Caracas), el cron `db-backup` corre
[`infra/backup-db.sh`](../../infra/backup-db.sh). Hace un `pg_dump` de `twenty-db` y otro de
`chatwoot-db`, en SQL comprimido, y los sube al bucket `db-backups`:

- **Nombres:** `twenty/twenty-AAAA-MM-DDTHHMMSSZ.sql.gz` y `chatwoot/chatwoot-…`.
- **Comprobaciones:** antes de subir, que el gzip esté entero, que el volcado tenga la marca
  de fin de `pg_dump`, alguna tabla y un tamaño mínimo. Después de subir, que en el bucket
  pese lo mismo.
- **Cuánto se guarda:** 30 días, y siempre las 7 últimas copias de cada base, aunque sean
  más viejas. Solo poda si ese día las dos bases tienen copia, y solo toca ficheros con ese
  nombre.
- **Sin cifrar,** por decisión del dueño (2026-09-26): el bucket es privado. Los tokens de
  los canales van cifrados dentro de la base, y las claves no están en la copia. Guárdalas
  aparte, como dice «Proyecto, entorno y secretos».
- **Sin dueños ni permisos** (`--no-owner --no-privileges`): se restaura con cualquier usuario
  y en una base del nombre que sea. En Railway, la de Twenty se llama `railway`.
- **Si falla,** la pasada sale con error y Railway la marca como despliegue fallido. No se
  repite (`NEVER`): la del día siguiente vuelve a intentarlo.
- **Para ver qué borraría:** la variable de servicio `BACKUP_PRUNE_DRY_RUN=true` hace que la
  siguiente pasada lo diga sin borrar nada.

**Probado en local el 2026-09-26** con el perfil `backup` ([local.md](local.md)), que usa el
mismo script y la misma imagen:

- dos volcados por pasada, sin ningún secreto en los registros;
- la poda, primero en simulacro, respetó los 30 días y las 7 últimas, y no tocó los ficheros
  ajenos;
- cada fallo sale con error y sin podar: una base que no existe, un host que no responde,
  una clave del bucket equivocada o que falta;
- restauradas en contenedores desechables, las dos bases dieron las mismas filas que las
  vivas, tabla a tabla: 127 tablas y 11 362 filas en Twenty, 100 tablas y 668 filas en
  Chatwoot.

### Activarla

Mientras `BACKUP_IMAGE` sea `null` en `.railway/railway.ts`, ni el bucket ni el cron existen,
así que fusionar el código no cambió nada en Railway.

1. **Publicar la imagen.** Con Actions, `gh workflow run backup-image.yml`, y el digest sale
   en el resumen. Sin Actions, que no tiene minutos desde el 2026-09-23, se hace a mano desde
   la raíz del repo, con tu cuenta de GitHub y un token personal con `write:packages`:

   ```bash
   docker login ghcr.io -u DanielRojas-hub
   ```

   ```bash
   docker buildx build --platform linux/amd64 -f infra/backup.Dockerfile -t ghcr.io/danielrojas-hub/db-backup:$(git rev-parse --short HEAD) --push .
   ```

   - El `--platform` hace falta en un Mac con Apple Silicon, porque Railway corre en amd64.
   - **El paquete nace privado,** y Railway no lo baja sin credenciales. Hazlo público como
     el de Chatwoot: en GitHub, Packages → `db-backup` → Package settings → Change
     visibility. La imagen solo lleva el script y dos programas públicos.
   - El digest se lee del registro, con la receta de la imagen de Chatwoot (§2), poniendo
     `repo=danielrojas-hub/db-backup` y el tag del commit.
2. **Pegar el digest** en `BACKUP_IMAGE`.
3. **`railway config plan`.** Tienen que salir dos cosas nuevas y nada más:
   - el bucket `db-backups`;
   - el servicio `db-backup`, con `cronSchedule: "30 7 * * *"` y `restartPolicyType: NEVER`.

   El SDK compila las dos en local (comprobado). **Que el motor del CLI conserve el horario
   está sin comprobar**: ya descartó `backupSchedules` una vez. Si el plan no lo enseña, se
   aplica igual y se pone a mano: servicio `db-backup` → Settings → Cron Schedule →
   `30 7 * * *`. Sin horario, el servicio correría una vez al desplegarse y ya no volvería.
4. **`railway config apply`.**
5. **La primera pasada.** Para no esperar a las 07:30, pon el Cron Schedule unos minutos por
   delante y, cuando haya corrido, devuélvelo a `30 7 * * *`. Railway evalúa el horario en
   UTC.
6. **Comprobar el registro de la pasada.** Una línea por base (`twenty: …, N bytes, M
   tablas`) y al final `hecho`.
7. **Una restauración de prueba** de cada base, como se explica en «Restaurar», comparando
   las cuentas con producción. Con eso se cierra #64.

### Restaurar

Cada fichero es una base. Se restaura en un Postgres vacío de la misma versión o más nueva;
el de Chatwoot, además, con pgvector (`pgvector/pgvector:pg16`, como `chatwoot-db`):

```bash
gunzip -c twenty-<fecha>.sql.gz | psql "<url de una base vacía>" -q
```

```bash
gunzip -c chatwoot-<fecha>.sql.gz | psql "<url de una base vacía con pgvector>" -q
```

En Postgres 16 sale **un solo error**, `unrecognized configuration parameter
"transaction_timeout"`, y es normal: lo escribe `pg_dump` 18 y la restauración sigue. Para
restaurar encima de lo que hay, [rollback.md](rollback.md) (§3): hay que empezar de volúmenes
vacíos, y las claves de cifrado tienen que ser las mismas.

Para bajar un fichero hacen falta las credenciales del bucket
(`railway bucket credentials --bucket db-backups -e production`) y un cliente S3. La propia
imagen trae rclone. Por ejemplo, con las credenciales en un fichero `~/.db-backups.env` que
solo lees tú:

```bash
docker run --rm --env-file ~/.db-backups.env -v "$PWD:/out" --entrypoint rclone <imagen> copy b:<bucket real>/chatwoot/ /out/ --include 'chatwoot-2026-09-*'
```

El fichero `~/.db-backups.env` lleva estas variables, con los valores del bucket:

- `RCLONE_CONFIG_B_TYPE=s3`, `RCLONE_CONFIG_B_PROVIDER=Other` y
  `RCLONE_CONFIG_B_FORCE_PATH_STYLE=true`;
- `RCLONE_CONFIG_B_ENDPOINT`, `RCLONE_CONFIG_B_REGION`,
  `RCLONE_CONFIG_B_ACCESS_KEY_ID` y `RCLONE_CONFIG_B_SECRET_ACCESS_KEY`.

El nombre real del bucket lleva el sufijo que le pone Railway (ver §1).

### Coste

Hoy, en local, un volcado pesa 1,7 MB el de Twenty y 48 KB el de Chatwoot. Treinta días
de los dos son unos 50 MB: menos de un céntimo al mes, a $0.015/GB-mes. El cron corre unos
segundos al día.

---

## Arrancar después de un stop

Hecho así el 2026-09-16, tras dos días parado, con una regla: que no le llegara nada a
nadie.

**No hay `start` ni `stop`.** Se para con la mutación `deploymentStop` por
`railway api`, servicio a servicio (`railway down` **borra** el despliegue). Para
arrancar:

- **`railway restart -s <servicio> -y`** arranca un despliegue parado y conserva su id.
- **Si `restart` responde «Deployment must be redeployed»**, se usa
  `railway redeploy -s <servicio> -y`: mismo digest, y corre el pre-deploy. Le pasó a
  `chatwoot-rails`, que había quedado «Crashed» al pararlo. A `twenty-worker`, también
  «Crashed», le bastó `restart`, así que el estado solo no lo predice.
- **`restart` puede no devolver el prompt aunque haya ido bien.** El 2026-09-22 se quedó
  colgado más de cinco minutos con `chatwoot-db` ya arriba y sirviendo, y terminó con
  código 0 sin imprimir nada. No lo mates ni lo repitas: **preguntá el estado por la API**,
  que es lo único que dice la verdad.

  ```bash
  railway api 'query($p: String!, $e: String!) { deployments(first: 60, input: {projectId: $p, environmentId: $e}) { edges { node { status deploymentStopped service { name } } } } }' \
    --raw-var p=<projectId> --raw-var e=<environmentId>
  ```

  El primer despliegue de cada servicio en esa lista es el vigente; `deploymentStopped:
  false` es encendido.
- **`railway ssh` falla mientras el servicio arranca**, con un mensaje sobre «Railway's
  agent tooling» que no tiene nada que ver. No es falta de permisos: es que todavía no
  hay contenedor. Esperá a que la API lo dé por encendido y reintentá.

**El orden importa por lo que cada servicio hace solo al arrancar:**

1. **Las dos bases y los dos Redis.**
2. **Los dos servidores en modo sin trabajos:**

   ```bash
   SUITE_SIN_TRABAJOS=1 railway config apply
   ```

   `twenty-server` arranca sin su worker y `chatwoot-rails` sin Sidekiq (`.railway/railway.ts`
   explica el interruptor). Responden a la web y a la API, pero no corre ningún cron,
   workflow ni disparador, y Chatwoot no entrega nada: lo que llegue se encola en Redis y
   espera. Es lo que antes daban `twenty-worker` y `chatwoot-sidekiq` encendiéndose los
   últimos; desde 2026-10 los dos corren dentro de su servidor.
3. **Revisar y desplegar las apps**, abajo (`revisar.sh antes`, después el `apply` de cada
   app). El código nuevo entra antes de que corra nada.
4. **Salir del modo sin trabajos, Twenty primero y Chatwoot después:**

   ```bash
   SUITE_SIN_TRABAJOS=chatwoot railway config apply   # Twenty con worker; Chatwoot, todavía no
   # … esperar a que /healthz de twenty-server responda …
   railway config apply                                # Chatwoot con Sidekiq
   ```

   En ese orden porque, si Sidekiq arranca antes, entrega los webhooks que esperaban contra
   un Twenty que todavía no escucha, y Chatwoot no los reintenta. Pasó en local el
   2026-10-22: la nota se perdió hasta el barrido de los 15 minutos.
5. **`revisar.sh despues`**, que ahora mira también que el worker de Twenty esté conectado
   a sus colas (`twenty-worker.sh`).

### Antes de encender los servidores

```bash
infra/scripts/railway-revisar/revisar.sh antes
```

Solo lee, dentro de cada servicio por `railway ssh`. Imprime conteos, nombres de clase y
ajustes; nunca credenciales ni contenido de mensajes.

| Dónde | Qué tiene que salir | Por qué |
|---|---|---|
| `chatwoot-redis` | colas, `retry` y `dead` vacías; en `schedule`, a lo sumo `SidekiqAlive::Worker` | Sidekiq lo ejecuta al arrancar. Un `SendReplyJob` pendiente es un mensaje que sale |
| `twenty-redis` | nada en `wait`, `active` ni `delayed`, salvo los crones del sistema | Un `LogicFunctionTriggerJob` en `active` quedó a medias y BullMQ lo relanza. Su `logicFunctionId` se busca en `core."logicFunction"` |
| `chatwoot-db` | 0 automatizaciones que envíen, 0 ejecuciones diferidas y 0 campañas únicas activas. Sin mensaje de cierre automático. Bandejas sin saludo, horario ni encuesta | En su primer ciclo, Sidekiq lanza las campañas de los últimos tres días y las automatizaciones diferidas |
| `twenty-db` | Ningún paso de envío en los workflows. Solo runs sin terminar entendidas. 0 adjuntos de conversación sin estado de la última media hora (`attachment` con `targetChatConversationId` y `chatDeliveryStatus` vacío; hasta el 2026-09-26 era «Adjuntar al canal») y 0 suscripciones activas vencidas. `chatwoot.accountId` presente | El worker ejecuta todo eso en su primer minuto. Sin `chatwoot.accountId`, el receptor rechaza los webhooks (§11) |

Una run en `RUNNING` que es un formulario sin enviar (`FORM=PENDING`) **no se relanza**:
Twenty solo la anota en el log como atascada.

### Desplegar

1. **Revisar el plan.** `yarn twenty -r railway plan` en cada app, leyendo uno a uno los
   *destroyed*. **Chat primero, siempre** (desde el 2026-09-26): Subscriptions cuelga
   sus widgets de la ficha de la conversación de Chat (desde el 2026-09-27, de su
   pestaña «Cliente»), y sin ella su apply falla («Page layout tab not found»).
   - **Si esa ficha ya existe, Subscriptions entra igual**, pero la página queda a medias
     hasta el apply de Chat. Pasó el 2026-09-27: hasta ese apply, la ficha tuvo la
     tarjeta del cliente junto al layout viejo de Chat. Mejor no dejarlo así: Chat en
     cuanto se pueda.
2. **Aplicar.** `yarn twenty -r railway apply -f` si los borrados son los esperados;
   si no hay borrados, sin `-f`. Después, otra vez `plan`: tiene que decir «No changes».
   Si la subida falla (`Failed to upload … read ECONNRESET`), el `plan` sigue igual,
   porque la sincronización va después de subir. Basta con repetir el apply: así pasó
   el 2026-09-17, y el segundo intento entró.
   - **Si el plan crea o cambia algún `pageLayoutWidget`, aplicar con nadie conectado
     a Twenty.** Quien lo tenga abierto recibe el cambio en vivo sin el `__typename` que
     necesita Twenty 2.41. Desde ese momento ve **vacías, solo con el título**, las
     tablas de relación que el cambio tocó (un cambio de orden cuenta), hasta recargar
     **dos veces**. Son las tablas de las fichas, como Subscriptions en la persona o
     Payments en la suscripción.

     No se pierde nada ni hay que tocar datos: es un fallo del front, descrito en
     [docs/upstream/twenty-tabla-vacia-tras-evento-en-vivo.md](../upstream/twenty-tabla-vacia-tras-evento-en-vivo.md).
     Si hay gente conectada, avisar antes de las dos recargas.
3. **Restaurar el cliente local.** El apply deja en local el cliente generado para
   Railway; se vuelve al genérico con
   `rm -rf node_modules/twenty-client-sdk && yarn install` en cada app.
   - **Si el apply cambió el esquema** (campos u objetos nuevos), hay que redesplegar
     `twenty-server`. Cada contenedor guarda su copia del cliente de la app en
     `/tmp/logic-function-executor-tmpdir/sdk`, y Twenty solo refresca la del primero que
     ejecuta una función: el otro se quedaba con la vieja y fallaba al *seleccionar* un campo
     nuevo (`type … does not have a field …`). Desde 2026-10 hay un solo contenedor (el
     worker corre dentro del servidor); que el fallo no vuelva es **inferencia**, así que el
     redespliegue se mantiene. Es un fallo de Twenty, descrito en
     [docs/upstream/twenty-capa-sdk-obsoleta.md](../upstream/twenty-capa-sdk-obsoleta.md).
     Un redespliegue crea contenedores con `/tmp` vacío (**inferencia**, sin comprobar en
     Railway).
   - **`railway redeploy` no imprime nada.** El estado se pregunta por la API, como tras
     un `restart` («Arrancar después de un stop»):
     `railway api 'query($id: String!) { deployment(id: $id) { status } }' --raw-var id=<deployment>`.
     El 2026-09-27 el worker ya estaba en SUCCESS al mirar, y el server llegó en un par
     de minutos.
4. **Subscriptions: Install o Arrange pages, casi nunca Reinstall** (Ajustes →
   Aplicaciones → Subscriptions → Settings).
   - **Un cambio dentro de una función no pide nada.** Un paso de workflow ejecuta su
     función por id (`logic-function.workflow-action.ts`) y el `apply` la actualiza en
     su sitio, así que los workflows instalados ya corren el código nuevo.
   - **Un workflow nuevo del catálogo → Install**, que crea lo que falta y no toca lo
     demás. **Solo colocación de campos → Arrange pages.**
   - **Reinstall, solo si cambió un disparador o un paso** de un workflow que ya existe.
     Borra en blando los workflows **y su historial de ejecuciones** y los vuelve a crear
     desde el catálogo; también quita los que el catálogo ya no tiene y coloca los
     dashboards que falten.
   - **Los dos workflows con bucle** («Subscription expiring soon» y «Trial
     ending») **solo se rehacen con Twenty 2.42.6 o posterior** (#139). Con 2.41
     salían como «Kept», porque 2.41 no sabía construir un iterador. Los de
     producción se crearon con 2.39 y funcionan: no hace falta rehacerlos. Si se
     quiere, tras subir a 2.42.6 y aplicar Subscriptions, reinstalar por clave
     `expiring-soon`, con la receta del paso 9.
   - Si no hay que avisar a nadie, la bandeja y las dos plantillas van en «none»;
     Install y Reinstall conservan lo que muestran los selectores.
   - Pide un administrador. `manage-automations` exige una persona con el permiso
     Applications, así que la API key no sirve.
5. **Mantenimiento, cuando la versión lo pide** (misma pantalla, sección Mantenimiento).
   Todos son idempotentes:
   - tras la comisión por método (plan de mejoras, PR2): «Copy the payment method to older
     commissions»;
   - tras el neto y los totales del cliente (PR4, PR5): «Fill in older payments and customer
     totals». Otra vez tras #230: completa el neto de los pagos que llegaron ya aplicados
     y rehace los totales del cliente sin mezclar monedas;
   - tras el embudo en la persona (PR7), en este orden:
     1. «Move the funnel to the customers»;
     2. revisar el informe;
     3. **desactivar Opportunities** en Data model;
     4. **quitar el widget «Opportunities» de la ficha de People** (Data model → People →
        Layout → Customize);
     5. Install;
     6. Arrange pages.
   - El detalle, en [subscriptions.md](subscriptions.md) (§4, «El embudo»).
6. **Tras las bolsas por plataforma (PR8), a mano:** darle a cada equipo su plataforma
   (Business → Teams → *Platform*; vacío, vende para todas) y, a quien venda para dos,
   una fila Employee en un equipo de cada una. El `apply` de esa versión pide `-f`: borra
   el índice viejo de Employee (un empleado por miembro) y crea el de miembro + equipo.
   Con el viejo no puede haber duplicados, así que el nuevo entra sin tocar datos.
7. **Tras la plataforma desde el chat (PR9):** el `apply` de Chat crea dos campos y no
   borra nada; mejor antes que el de Subscriptions, aunque sin ellos Subscriptions sigue
   funcionando (lee la marca con cuidado). Después, a mano: la **marca de cada bandeja**
   (Chat → Channels → *Brand*, con el código de la plataforma) y **Arrange pages**, que
   escribe las notas de las etiquetas y crea las vistas por plataforma.
8. **Tras la barra lateral (PR13), a decisión del dueño:** quitar o mover las entradas
   estándar de Twenty que repiten las de las apps (People, que es Customers; Tasks, que
   es My tasks; Notes). Son de Twenty: ningún `apply` las toca.
9. **Tras los arreglos de los issues (#265 en adelante), a mano:**
   - **Borrar los workflows que sobran:** «Subscriptions · Pay team commissions»
     (pagar al equipo es un formulario desde #227), y «Trial ending», «Trial started» y
     «Trial ended». Estos tres solo avisan, y sin bandeja ni plantilla ya no se crean
     (#242). Borrarlos en Workflows, donde van a la papelera.
   - **Reinstalar por clave** `stale-leads`, `churn` y `pay-commissions-reminder` (su
     hora pasa a `TIME_ZONE`, #242) y `expired` (títulos en español, #237, y la tarea
     «Recuperar» con fecha, #290). Por clave, para no borrar el historial de los demás.
     Se hace desde la sesión del administrador, en la consola de la página de Twenty, con la
     bandeja y las plantillas en `null` para que no se cree ningún paso de aviso:

     ```js
     await fetch('/s/subscriptions/automations', { method: 'POST', credentials: 'include',
       headers: { 'content-type': 'application/json' },
       body: JSON.stringify({ action: 'reinstall', keys: ['stale-leads', 'churn', 'pay-commissions-reminder', 'expired'],
         inboxId: null, paymentTemplateId: null, reminderTemplateId: null }) }).then((r) => r.json())
     ```

   - **Mantenimiento → «Pasar al español los datos antiguos»** (#237): renombra las
     tareas abiertas y los paquetes que la app nombró en inglés.
   - **Default Role = Agent y retirar Member** (#216), y el correo del dueño real en
     `OWNER_EMAIL`.
   - **Desactivar o borrar los workflows que siembra Twenty**, «Quick Lead» y «Create
     company when adding a new person».
   - **Tras #292 (el acceso de cada suscripción, aparte), en este orden:**
     1. Aplicar Subscriptions **con nadie conectado**: crea el objeto «Access» y su tabla
        en la ficha de la suscripción. El `plan` pide `-f`: quita del formulario de
        creación de la suscripción los tres campos viejos, que Twenty había puesto solo.
     2. Si la ficha de una suscripción enseña «Access» y «Payments» solo con el título,
        es la caché de metadatos del navegador. En local no bastaron dos recargas: hizo
        falta borrar la base `twenty-front-metadata-store` del navegador (o los datos
        del sitio). Se vio el 2026-09-26.
     3. Ajustes → Aplicaciones → Subscriptions → Mantenimiento → **«Mover los accesos a
        su propio objeto»**. Lee el informe; pulsarlo otra vez tiene que dar todo a 0.
     4. Comprobar, solo leyendo, que las ejecuciones nuevas ya no llevan credenciales. Por
        ejemplo, contar las de después de la mudanza cuyo `state` contiene una contraseña
        conocida de prueba.
     5. Las ejecuciones viejas: Twenty borra solas las COMPLETED y FAILED de más de 14
        días (`workflow-clean-workflow-runs`); las STOPPED o atascadas se quedan con la
        copia. Contarlas y decidir si se borran es tuyo, porque es un borrado definitivo.
     6. Cuando producción no tenga ningún valor en los campos viejos, una versión
        posterior los quita (`apply -f`) y se cierra #292.
   - **Tras #64 (la copia diaria de las bases):** «Copias de las bases» → «Activarla»,
     con su restauración de prueba. Después se cierra #64.
   - **Tras la subida a Twenty 2.42.6** (PR8; en local el 2026-09-26, ver
     `upgrade.md`, «De 2.41 a 2.42.6»):
     1. **Antes, las vistas de la papelera.** La subida las borra para siempre
        (`PurgeSoftDeletedViewsCommand`). Si alguna importa, restaurarla antes.
     2. **Un `pg_dumpall` de `twenty-db`**, como pide `upgrade.md`: la copia diaria
        puede tener un día.
     3. **Server primero, en dos `config apply`.** Uno solo no sirve: cambia las dos
        imágenes a la vez, y el worker arrancaría con la nueva antes de que el server
        migre (en 2.41 falló dos segundos por eso). Hecho así el 2026-09-26:
        1. se para `twenty-worker` (`deploymentStop`, como en «Arrancar después de un
           stop»);
        2. en `.railway/railway.ts`, **sin commit**, el worker se deja en la imagen
           vieja (`source: image("twentycrm/twenty:v2.41.0")`). El `config plan` solo
           tiene que cambiar `twenty-server`;
        3. `railway config apply --json`, y mirar `applyResult.status`;
        4. esperar a que el server esté en SUCCESS y su registro diga `Upgrade summary:
           … 0 workspace(s) failed` (`deploymentLogs` con el filtro `upgrade`). En
           producción tardó un minuto y medio;
        5. `git checkout -- .railway/railway.ts`: el plan ya solo cambia el worker, y
           otro `config apply` lo arranca con la imagen nueva.
     4. **Las dos apps, con el SDK 2.42.** Si producción venía de 2.41 con las apps
        de antes, el `plan` trae además todo lo que no se había desplegado. Después se
        redespliegan `twenty-server` y `twenty-worker`, por la capa del SDK (punto 3 de
        «Desplegar»).
        - **Arrange pages e Install necesitan #310**: el rol de la app con VIEWS.
          Sin él, en 2.42 fallan con «You do not have permission to modify this view»
          en cuanto hay campos que colocar.
     5. **Quien tenga Twenty abierto**, que recargue dos veces. El 2026-09-26, la
        Bandeja salió **en blanco** en el navegador que ya la tenía abierta, sin ningún
        error: la página estaba bien en los metadatos, y dos recargas la pintaron entera.
   - **Tras #312 (el cliente es del equipo de su plataforma, sin responsable), en este
     orden.** La versión borra el campo «Responsable» (`customerOwner`) de la persona y
     su inverso en el miembro, y con ellos quién llevaba a cada cliente. Es irreversible,
     y el `apply` lo lanza el dueño. En local se hizo en dos applies, y así conviene
     repetirlo: primero todo lo que usaba el campo, luego el campo.
     1. **Si se quiere guardar quién llevaba a cada cliente**, exportar antes la vista
        Customers con la columna Responsable (CSV, Owner o Admin). Después ya no está.
     2. **Avisar a los agentes.** Desaparecen «Mi embudo» (con sus favoritos),
        «Sin responsable» y «Tomarlo». Arriba en la barra queda «Embudo de clientes», y
        en el Inicio, «Tareas del equipo» con «Me la quedo».
     3. **Primer apply**, con el commit anterior al que borra el campo. El `plan` solo
        destruye metadatos: las vistas «My funnel» y «Without an owner», con sus
        columnas, filtros, grupos y orden; el ítem «My funnel»; y la columna del
        responsable de Customers, Leads, Lost leads y Customer funnel.
     4. **Segundo apply**, con el commit que borra el campo. El `plan` destruye los
        campos `customerOwner` y `ownedCustomers`, y lo que Twenty creó con ellos: la
        columna de People «All», la de la ficha, la del miembro y un widget del
        formulario de la persona. Cambia el esquema: redesplegar `twenty-server` y
        `twenty-worker` (punto 3 de «Desplegar»).
     5. **El workflow viejo «Subscriptions · Conversation owner becomes customer
        owner»** ya no está en el catálogo. Install no lo borra: desactivarlo o
        borrarlo en Workflows (va a la papelera). Mientras siga, no hace daño: llama a
        `funnel-open-lead`, que ya no pone responsable. En producción se desactivó
        desde su página, con «Deactivate».
     6. **Arrange pages.** Quita el responsable del orden de la ficha.

     **En producción (2026-09-27) fue un solo apply**, lanzado por el dueño desde `main`
     sin el primero. Los dos commits eran `27f1f60`, el anterior al borrado, y `db8f54d`,
     el que borra el campo. Entró sin error: el mismo `plan` destruyó las vistas, el
     ítem y los dos campos. Se perdió el responsable de 16 clientes; la app no estaba
     en uso. Con datos que importen, siguen siendo mejor dos applies: así el
     irreversible no lleva nada más.
   - **Tras la ficha de la conversación por pestañas (#314 y la versión siguiente,
     2026-09-26), en este orden y con nadie conectado a Twenty:**
     1. **Chat.** El `plan` crea la pestaña «Conversations», su vista y su widget, la
        tarjeta «Person» de la Ficha, y mueve Cronología y Adjuntar al final. Pide `-f`:
        destruye las casillas «Bandeja» y «Contacto de canal» del formulario de creación
        de conversaciones, que Twenty ponía solo mientras esos campos eran editables.
     2. **Si alguien guardó en producción el layout de la conversación desde el
        editor**, restablecerlo: quita los widgets que añadió a mano y los títulos que
        dejó fijados en su idioma. En local se hizo con `resetPageLayoutToDefault`.
        Se comprueba sin entrar en la base: `getPageLayouts(objectMetadataId)` por
        `/metadata`, con la API key. Todas las pestañas y widgets tienen que ser de
        Chat o Subscriptions, y ninguno con un `updatedAt` posterior al último apply.
        La API no enseña los `overrides`; que un guardado desde el editor cambie el
        `updatedAt` es **inferencia**. En producción no hizo falta (2026-09-27).
     3. **Subscriptions.** Crea `payment.person` y `person.payments`, la función
        `sync-payments-person`, tres vistas, las pestañas «Subscriptions» y «Payments»
        de la ficha de la conversación y la tabla de pagos de la pestaña «Customer» de
        la persona. Cambia el esquema: redesplegar `twenty-server` y `twenty-worker`
        (punto 3 de «Desplegar»).
     4. **Sin relleno ni migración:** la app no está en uso y se puede empezar de cero
        (decisión del dueño, 2026-09-26). Si algún día hubiera pagos anteriores,
        **Mantenimiento → «Fill in older payments and customer totals»** les pone el
        cliente, sin disparar ningún workflow: los tres que escuchan pagos miran otros
        campos.
     5. **Arrange pages** (o Install, en una instalación nueva), que oculta la fila de
        chips «Payments» de la ficha de la persona. En producción, junto con el de #312,
        respondió «Pages arranged: 2 change(s)» (2026-09-27).
     6. **Quien tenga Twenty abierto**, que recargue dos veces; si una tabla sigue
        solo con el título, borrar la base `twenty-front-metadata-store` del
        navegador.
   - **Tras el detalle de la conversación como puesto del agente (2026-09-26), en este
     orden y con nadie conectado a Twenty:**
     1. **Chat.** Pide `-f`. El `plan`:
        - destruye los cinco comandos de posponer conversaciones y sus componentes, la
          función `chat-list-teams` y la tarjeta «Person» de la Ficha;
        - desfija Asignármela, Abrir en la Bandeja y Resolver;
        - hace editable «Pospuesto hasta» y de solo lectura el equipo; Twenty cambia
          por su cuenta el widget de formulario de sistema del uno por el del otro;
        - pasa los campos de la Ficha a un widget suelto en el índice 10.
     2. **Subscriptions.** Pide `-f`. Destruye el panel «Cliente» de la persona y su
        botón fijado. Crea la tarjeta del cliente, que es un componente en la Ficha de la
        conversación de Chat (índice 0), y tres comandos sobre la conversación: Cotizar,
        Seguimiento y Nuevo servicio. Cambia `create-task`, que ahora acepta la
        conversación.
     3. **Por qué nadie conectado:** la tarjeta es un componente puesto como widget. Quien
        tenga Twenty abierto durante el apply la ve «No Data», y **recargar no lo
        arregla**: el cambio le llega sin el `__typename` con el que Twenty decide cómo
        pintarla, y se queda así guardado en su navegador. Si pasa: DevTools →
        Application → IndexedDB → borrar `twenty-front-metadata-store` y recargar.
     4. **Las notas «Siguiente paso»** de la persona ya no nombran el botón «Cliente».
        Si alguien las editó en producción, conservan su texto; si no, el apply las
        cambia.
     5. **Adjuntos (fase 6).** Antes del apply de Chat, comprobar que nadie tiene
        nada en «Adjuntar al canal»: el `plan` destruye ese campo con lo que tenga.
        Basta con leer `GET /rest/chatConversations` con la API key y mirar
        `outboxAttachments` (el 2026-09-27, vacío en las 4).
        El apply de Chat también:
        - crea dos campos de la app en el `attachment` de Twenty
          (`chatDeliveryStatus`, `chatDeliveryError`);
        - cambia la pestaña «Adjuntar» por «Adjuntos», con el widget de ficheros;
        - cambia `chat-forward-attachments` por `chat-send-attachments`, que escucha
          `attachment.created`.

        Como cambia el esquema, hay que redesplegar `twenty-server` y
        `twenty-worker` (punto 3 de «Desplegar»). **`CHAT_ATTACHMENTS_DRY_RUN` se deja
        vacío en producción:** con `true` no sale ningún adjunto.
   - **Hecho así el 2026-09-27, las tres entregas a la vez** (#312, #314/#315 y
     #316–#324), sin que saliera nada:
     1. Revisión de antes, `plan` de las dos apps y las comprobaciones de arriba, solo
        leyendo. Chatwoot tenía 25 mensajes, Twenty otros 25, y 0 pasos hacia fuera.
     2. Subscriptions desde `main`, lanzado por el dueño, con el borrado del
        responsable.
     3. Chat desde `main`. Solo borró datos de «Adjuntar al canal», que estaba vacío.
        Las dos apps quedaron en «No changes».
     4. Redespliegue de `twenty-server` y `twenty-worker`. En los registros, solo el
        aviso de las 500 líneas por segundo.
     5. El workflow viejo del responsable, desactivado, y Arrange pages.
     6. Revisión de después, igual que la de antes. Su comprobación de adjuntos falló
        hasta #324: todavía miraba `outboxAttachments`, que el apply de Chat acababa de
        borrar.
   - **Tras la pestaña «Cliente» (2026-09-27), en este orden, seguidos y con nadie
     conectado a Twenty:**
     1. **Antes, solo leyendo:** que nadie guardó el layout de la conversación desde el
        editor (`getPageLayouts` por `/metadata`, como en la ficha por pestañas). Un
        título fijado así gana a cualquier apply: «Ficha» seguiría llamándose «Ficha».
        Si pasa, restablecer el layout. En producción no hizo falta: todo seguía como lo
        dejó el despliegue de esa mañana, de las dos apps y con los títulos en inglés.
     2. **Chat.** El `plan`, sin borrados, así que sin `-f` (en producción, 1 creado, 21
        cambiados —18 de ellos, componentes que solo cambian de paquete porque el catálogo
        de traducciones va dentro— y 0 destruidos):
        - la primera pestaña pasa a «Conversation»;
        - «Conversations» pasa a «Customer», en la posición 10, con el mismo id;
        - su tabla de conversaciones queda suelta en el índice 10 (una actualización);
        - se crea el aviso de «sin cliente» en el 11.
     3. **Subscriptions.** Pide `-f`:
        - destruye sus pestañas «Subscriptions» y «Payments» con sus dos tablas;
        - crea las dos tablas en «Cliente» **con ids nuevos**;
        - cambian el widget de los datos (de pestaña y de título), el componente, el
          comando «Nuevo servicio» (ahora fijado) y la nota Lead de la persona.
        - Sin cambio de esquema: no hace falta redesplegar server ni worker.
        - En producción: 2 creados, 13 cambiados y 4 destruidos, sin ningún aviso de
          borrado de datos.
     4. **`plan` de las dos:** «No changes». **Si vuelve a proponer crear las tablas**, es
        la trampa de mudar un widget de una pestaña que se borra: Twenty borra la pestaña
        antes de actualizar los widgets, y el borrado cae en cascada. Con los ids nuevos
        no debería pasar; si pasa, otro `apply -f` las crea.
     5. **Entre los dos applies** la página queda a medias: «Cliente» comparte la
        posición 10 con la pestaña vieja «Subscriptions», y la tarjeta sigue en la
        primera pestaña. Por eso van seguidos.
     6. **Quien tenga Twenty abierto**, que borre `twenty-front-metadata-store`: los
        datos del cliente son un componente, y recargar no basta.
     7. **Pagos sale vacío para un cliente con pagos de antes.** La tabla lee
        `payment.person`, la copia del cliente que la app pone en cada pago, y en
        producción no se rellenó («sin relleno»: la app no estaba en uso). Los pagos
        nuevos ya la llevan. Si hiciera falta para los viejos: Ajustes → Aplicaciones →
        Subscriptions → Mantenimiento → «Fill in older payments and customer totals».
   - **Hecho así el 2026-09-27 por la tarde** (#326–#328), sin que saliera nada:
     1. Revisión de antes, los dos `plan` y el layout, solo leyendo: todo como se
        esperaba. Chatwoot con 25 mensajes y Twenty con otros 25; 0 pasos hacia fuera y 0
        adjuntos pendientes.
     2. Chat y, seguido, Subscriptions con `-f`. Las dos en «No changes» después: la
        trampa de la cascada no saltó.
     3. Revisión de después, igual que la de antes.
     4. En el navegador, en oscuro y tras borrar `twenty-front-metadata-store`:
        - una conversación con cliente enseña los datos en clave–valor, sin marco,
          encima de sus tablas, y «New service» en la cabecera;
        - una sin cliente, solo el aviso, y sin el botón.

### Después

```bash
infra/scripts/railway-revisar/revisar.sh despues
```

Los mensajes de Chatwoot tienen que seguir igual que en la revisión de antes. Lo esperable
en el primer cuarto de hora:

- **Relleno.** El reconcile (`*/15`) rellena lo que falte; con #72, el estado.
- **Avisos internos** de SLA vencido y de bandeja en silencio, si hace días que no entra
  nada. Son registros de Twenty y no escriben a nadie.
- **Un error suelto tras un Reinstall.** Aparece **una vez**
  `Dispatched core workflow version … not found` en el worker: un disparo en caché de una
  versión ya borrada, que no ejecuta nada. Si se repite en el ciclo siguiente, es otra cosa.
- **Una tabla de relación con solo el título** en una ficha, para quien tenía Twenty
  abierto durante un apply que tocó widgets: se arregla recargando dos veces (punto 2 de
  Desplegar).
  - La primera recarga todavía pinta la copia vieja del navegador, y de paso la corrige.
  - La segunda ya sale bien.
- **El layout viejo entero**, en un navegador que había abierto Twenty antes del apply,
  aunque no lo tuviera abierto durante él.
  - El 2026-09-27 el navegador integrado, con la sesión de producción de una visita
    anterior, enseñó la conversación con la pestaña «Attach», que ya no existía.
  - Se arregló borrando `twenty-front-metadata-store` y volviendo a entrar.
  - Hay que borrarla desde `/healthz`: con la app abierta, la base está en uso y el
    borrado se queda bloqueado.
  - No se probó antes a recargar.

Los errores de un despliegue, sin bajar el log entero:

```bash
railway api 'query($id: String!, $f: String) { deploymentLogs(deploymentId: $id, limit: 500, filter: $f) { timestamp message } }' \
  --raw-var id=<deployment> --raw-var f='@level:error'
```

El id del despliegue sale en `railway service list`. Al arrancar, los dos servicios de
Twenty superan el tope de 500 líneas por segundo, y Railway lo apunta como error.

---

## Coste

Con las tarifas de Railway (RAM $10/GB-mes, CPU $20/vCPU-mes, volumen $0.15/GB-mes,
buckets $0.015/GB-mes, egress $0.05/GB) y un sistema en reposo con tráfico de demo, sale
**alrededor de $58-62 al mes**. El grueso es Twenty: servidor y worker son casi la mitad.

**El crédito de $5 del Hobby cubre unas horas, no un mes.** Conviene mirar la factura tras
la primera semana antes de dar el número por bueno.

### La RAM, que es el grueso

Medido en Railway el 2026-09-19: **~3,3 GB** entre los ocho, con twenty-server en 1,14 GB y
twenty-worker en 0,95 GB. Desde 2026-10 van puestos estos ajustes, en `.railway/railway.ts`
y en el compose:

- **Tope del heap de Node** en el comando de Twenty: 1024 MB para servidor y worker juntos
  (antes, por separado, 768 y 512). Sin tope, V8 lo calcula con la memoria que ve, que en Railway es la
  del host, y recoge basura tarde. Va en el comando y no en `NODE_OPTIONS` para no tocar
  las migraciones del entrypoint ni los procesos hijo de las logic functions.
- **El worker corre dentro de `twenty-server`** (`--require ./dist/queue-worker/queue-worker`),
  y no en un servicio aparte: dos aplicaciones Nest en un mismo proceso de Node, con un
  tope de 1024 MB entre las dos. En local, server y worker eran ~1,3 GB; juntos, ~0,65 GB.
  Twenty no lo ofrece: lo comprobado, el precio y qué mirar al subir de versión están en
  `.railway/railway.ts`. Antes, el worker ya arrancaba con `node` directo, sin los dos
  procesos de yarn de `yarn worker:prod` (~180 MB).
- **Chatwoot con menos hilos:** `SIDEKIQ_CONCURRENCY=5` (de 10), `RAILS_MAX_THREADS=3` (de
  5) y Puma en modo single.
  `MALLOC_ARENA_MAX` no sirve: la imagen es Alpine (musl).
- **Sidekiq dentro de Puma** (`infra/chatwoot-puma.rb`), y no en un servicio aparte, que era
  una segunda copia de Rails (~380 MB). Un job lento le quita CPU a la web, y web y jobs se
  reinician juntos; con este tráfico no se nota. El pool de la base es la suma de los dos.
- **Sin `sidekiq_alive`** (`DISABLE_SIDEKIQ_ALIVE=true`): ese gem monta un servidor de salud
  en el 7433, en un proceso hijo de Sidekiq con ~100 MB propios, y aquí nadie lo consulta.

**Los topes cuentan con varios workspaces** (al principio, dos). Twenty guarda en memoria los metadatos de cada
workspace, así que el heap crece con cada uno. Si aparece `JavaScript heap out of memory`
en los registros, se sube el tope del servicio afectado; no se quita.

Se descartó compartir Postgres y Redis entre los dos productos: ahorraría ~120 MB (≈ $1/mes)
y rompe la regla del compose, una base y un Redis por producto. También se descartó *App
sleeping*: el worker corre crones y los dos servidores reciben webhooks que no se
reintentan.

Lo que empuja a Pro no es la RAM —Hobby da 48 GB por servicio— sino el tope de **5 GB por
volumen**.

---

## Trampas encontradas, para no volver a pisarlas

- **Una base de datos sin volumen arranca y funciona.** Y pierde todo en el primer
  redespliegue, sin un solo error. El helper `database()` del SDK compila **sin punto de
  montaje** cuando se le pasa una imagen propia; por eso `chatwoot-db` está declarado como
  servicio con su montaje explícito.
- **`PGDATA` tiene que ser un subdirectorio.** Un volumen de Railway llega con un
  `lost+found` dentro, y la imagen oficial de Postgres se niega a inicializarse sobre un
  directorio que no esté vacío. En compose no pasa porque un volumen con nombre nace limpio.
- **La compilación local valida la sintaxis; la semántica la decide el CLI.** El motor de
  IaC ya no vive en el SDK —su runner lo dice al arrancar—, así que `npx tsx` sobre
  `railway.ts` es una aproximación. **Lo que diga `railway config plan` es la verdad.**
  Se descubrió intentando pinear la versión de Postgres: `database("twenty-db", "postgres",
  { image: "…/postgres-ssl:16" })` typechea y compila con esa imagen en local, pero el CLI
  planifica `source.image → "postgres:16"` —ni lo escrito ni el default— y aplicarlo habría
  cambiado la imagen de una base ya funcionando por una imagen pelada de Docker Hub.
- **Por eso `twenty-db` va con el Postgres gestionado de Railway, sin pinear.** La versión
  es la que dé la plantilla, y a día de hoy es **PG 18** mientras el compose y CI van por
  16. Twenty exige ≥15, así que cumple; pero es una divergencia real entre lo que se prueba
  y lo que corre, y conviene tenerla presente cuando algo se comporte distinto en Railway.
- **La plantilla gestionada ya pone `PGDATA` en un subdirectorio** (verificado:
  `PGDATA=/var/lib/postgresql/data/pgdata`). Es la misma precaución que `chatwoot-db` tiene
  que tomar a mano, y confirma que la trampa del `lost+found` es real.
- **La base de Twenty se llama `railway`, no `default`.** Da igual —Twenty crea sus esquemas
  en la base que le diga la URL— pero no coincide con el compose, y despista al comparar.
- **No borres por CLI un recurso que gestiona el IaC.** `railway bucket delete` sobre un
  bucket enlazado lo saca del entorno pero **retiene el nombre a nivel de proyecto**, y
  desde ahí no se lista, no se borra y no se puede reutilizar: `create` responde «already
  exists» y `delete` responde «is not deployed in environment production». El nombre queda
  quemado y hay que elegir otro en el fichero. Los cambios se hacen en `railway.ts` y se
  aplican.
- **`bucket create <nombre>` a veces ignora el nombre** y genera uno al azar tipo
  `roomy-taco-c5rC`. Comprobá con `bucket list` lo que quedó, y corregí con
  `bucket rename --bucket <id> --name <nombre>`.
- **Las regiones tienen dos nomenclaturas.** Los buckets usan `sjc`/`iad`/`ams`/`sin`; los
  volúmenes usan slugs tipo `us-west2`. Fijá la del volumen explícitamente o cada `plan`
  propondrá cambiar la región de un volumen con datos dentro.
- **Si la aplicación escucha en un puerto fijo, hay que declarar `PORT`.** Railway sondea
  el healthcheck contra el puerto que diga esa variable. Twenty escucha por `NODE_PORT` y
  Chatwoot por el `-p 3000` de Puma; sin `PORT=3000` declarada, el sondeo va a otro sitio.

  **Síntoma:** «Deploying» indefinido hasta agotar el plazo y luego Failed, y —esto es lo
  que lo delata— **cero peticiones entrantes en el log de la aplicación**. No es que
  responda mal: es que no llega. Los propios docs de Railway avisan de que no declararla
  «can result in your health check returning a service unavailable error».
- **Railway descarta logs por encima de 500/seg.** Twenty lo supera al arrancar y el log
  dice «Messages dropped: 683». Conviene saberlo antes de concluir que algo no ocurrió
  porque su línea no aparece.
- **Hay una API de agente por SSH**, más cómoda que componer salidas del CLI:

  ```bash
  ssh -T get-status@railway.new -- --projectId PROJECT --environmentId ENV
  ssh -T describe-environment@railway.new -- --projectId PROJECT
  ssh -T get-logs@railway.new -- --projectId PROJECT --serviceId SERVICE --types deploy
  ```

  Devuelve el estado de todos los servicios en una sola llamada. Necesita la clave SSH
  registrada.
- **Railway arranca el `CMD` de la imagen SIN pasar por su `ENTRYPOINT`.** Es la trampa
  más cara de todas y no da ningún error: el servicio arranca, responde, y está roto.

  La imagen de Twenty declara `ENTRYPOINT ["/app/entrypoint.sh"]` y
  `CMD ["node","dist/main"]`, y es el entrypoint quien **crea el esquema**: comprueba con
  `psql` si existe `core` y, si no, corre `database:init:prod`. Sin él, el servidor levanta
  contra una base vacía y entra en un bucle de `relation "core.keyValuePair" does not
  exist`, con el healthcheck fallando para siempre.

  **Cómo se detecta:** en el log del despliegue, la primera línea es `Starting Container` y
  justo después vienen los errores de la aplicación — **no hay ni una línea del
  entrypoint**. Si el entrypoint hubiera corrido, se vería «Running database setup and
  migrations…» o «Database setup and migrations are disabled, skipping…». Que no aparezca
  ninguna de las dos es la prueba.

  **El arreglo** es invocarlo a mano en el `start`:
  `"/app/entrypoint.sh node dist/main"`. Vale para cualquier imagen que use este patrón —
  conviene mirar el `ENTRYPOINT` de toda imagen que se traiga a Railway antes de darla por
  buena.
- **Un arranque sin entrypoint envenena la base para siempre.** Consecuencia de la trampa
  anterior, y es peor que ella. El servidor sin entrypoint igual conecta por TypeORM y deja
  el esquema `core` **creado y vacío**. A partir de ahí la comprobación del entrypoint
  devuelve `t`, `database:init:prod` **no vuelve a correr nunca**, y Twenty arranca roto en
  cada despliegue sin decir por qué.

  **Síntoma:** bucle de `relation "core.*" does not exist`, y en el log aparece «Running
  database setup and migrations…» pero **no** «Database appears to be empty».

  **Diagnóstico y arreglo** (con `railway ssh keys add` hecho):

  ```bash
  printf "SELECT s.schema_name, (SELECT count(*) FROM information_schema.tables t WHERE t.table_schema = s.schema_name) AS tablas FROM information_schema.schemata s WHERE s.schema_name NOT IN ('pg_catalog','information_schema','pg_toast');\n\\q\n" | railway connect twenty-db
  ```

  Si `core` tiene 0 tablas: `DROP SCHEMA core CASCADE;` y redesplegar. **Comprobá antes
  que la base esté realmente vacía** — con datos dentro esto es destructivo de verdad.

  **La forma de no pisarla:** poner el `start` con el entrypoint explícito **antes** del
  primer despliegue, no después.
- **Los logs del CLI vienen vacíos; la API sí los da.** `railway logs` en todas sus formas
  —`--service`, `-d`, `-b`, por ID de despliegue— devuelve nada para estos servicios. La
  API GraphQL sí:

  ```bash
  TOKEN=$(python3 -c "import json;print(json.load(open('$HOME/.railway/config.json'))['user']['accessToken'])")
  DEP=$(railway deployment list --service twenty-server | grep -oE "[0-9a-f-]{36}" | head -1)
  curl -s https://backboard.railway.com/graphql/v2 \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"query\":\"query(\$id:String!){deploymentLogs(deploymentId:\$id,limit:500){message}}\",\"variables\":{\"id\":\"$DEP\"}}"
  ```

  Sin esto, diagnosticar cualquiera de los fallos de esta lista es adivinar.
- **El pre-deploy se PARSEA, no se pasa a un shell.** Esta costó dos intentos:
  1. Un array de cuatro comandos → Railway rechaza el patch **entero**
     (*«Too big: expected array to have <=1 items»*), y con él todo el apply, no solo ese
     servicio. El CLI lo reporta como «✓ Applied».
  2. Un one-liner encadenado con `&&`, con `until` y `$(( ))` → muere en 16 segundos con
     **«Failed to parse start command»**, sin ejecutar una sola línea. El comando era
     correcto: se comprobó corriéndolo entero en local contra la misma imagen.

  La solución es no meter lógica en la definición de infraestructura: va a un script dentro
  de la imagen (`infra/chatwoot-prepare.sh`) y el
  `preDeploy` queda como una invocación de una palabra. Además así se prueba en local:

  ```bash
  docker run --rm --platform linux/amd64 --network <red> \
    -v "$PWD/infra/chatwoot-prepare.sh:/usr/local/bin/chatwoot-prepare.sh:ro" \
    <imagen> chatwoot-prepare.sh
  ```

  El `--platform linux/amd64` hace falta en un Mac con Apple Silicon: la imagen la
  construye CI, que es amd64, y sin esa bandera Docker dice *«no matching manifest for
  linux/arm64/v8»*.
- **Un montaje de volumen inline se descarta en silencio.** `volumeMounts: { "/ruta":
  { mountPath, backupSchedules } }` compila perfectamente en local, y el motor del CLI lo
  manda como `volumeAttachments: {}` — vacío. `chatwoot-db` se habría creado **sin
  volumen**: arranca, funciona, y pierde todo en el primer redespliegue sin dar un error.
  Hay que pasar un nodo `volume()`. El precio es que `backupSchedules` no viaja, y activarla
  a mano pide subir de plan: la copia de esa base es el cron `db-backup` (#64).
- **Railway no tiene `depends_on`.** Los servicios despliegan en paralelo, así que los dos
  pre-deploy de Chatwoot empiezan con un `pg_isready` acotado a 5 minutos. Sin él, el
  primero puede llegar antes que `chatwoot-db` — y un pre-deploy que falla bloquea el
  despliegue y **no se reintenta**. Es la espera que hacía `docker/entrypoints/rails.sh`
  y que se perdió al dejar de usarlo.
- **La imagen de Chatwoot no trae `ENTRYPOINT` ni `CMD`** (su Dockerfile acaba en
  `EXPOSE 3000`). El compose los aporta él, y el IaC también. Lo que **no** se usa es
  `docker/entrypoints/rails.sh`: hace un `bundle install` completo en cada arranque y un
  `pg_isready` en bucle que no termina nunca si `POSTGRES_HOST` viene vacío.
- **El primer despliegue de Twenty es lento, no está roto.** Su entrypoint corre
  `database:init:prod` + `command:prod upgrade` en cada arranque. Por eso el healthcheck
  lleva 900 segundos.
- **Los servicios con volumen no tienen despliegue sin caída.** Afecta a `chatwoot-db`: una
  ventana de actualización de base es una ventana de caída.
