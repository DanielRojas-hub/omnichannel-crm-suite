/**
 * La suite entera en Railway, declarada. Espejo de `infra/docker-compose.yml`.
 *
 * POR QUÉ ESTO EXISTE Y NO SE CLICA EN LA UI
 * Es el mismo argumento que justifica `patches/` frente a parchear a mano dentro
 * del contenedor: una infraestructura montada a clics es estado invisible. No
 * aparece en el `git log`, no se revisa, y cuando algo se rompe nadie sabe qué
 * cambió. Aquí la desviación respecto del compose se ve en el diff.
 *
 * CINCO COSAS DEL COMPOSE NO SE TRADUCEN 1:1. Cada una está comentada donde
 * ocurre; el porqué largo está en `docs/runbooks/railway.md`.
 *
 * Se aplica con:
 *   railway config plan     # previsualiza, no toca nada
 *   railway config apply
 *
 * El SDK está en beta y avisa de cambios incompatibles. Si `plan` se queja de
 * un campo que aquí existe, mirar `node_modules/railway/dist/index-*.d.ts`:
 * es la única fuente fiable, los docs van por detrás.
 */
import {
  bucket,
  defineRailway,
  image,
  postgres,
  project,
  redis,
  ref,
  service,
  volume,
} from "railway/iac";

/**
 * La imagen parcheada de Chatwoot, **anclada por digest**.
 *
 * Un tag puede apuntar mañana a otro binario sin que nada cambie aquí; un
 * digest no.
 *
 * Lo publica `.github/workflows/chatwoot-image.yml`, que imprime este valor en
 * el resumen del job. Actualizarlo es un paso manual a propósito.
 *
 * OJO, ESTE DIGEST ES ANTERIOR A SIDEKIQ DENTRO DE PUMA (2026-10): no lleva
 * `config/puma_con_sidekiq.rb`, y `chatwoot-rails` no arrancaría con él. Antes
 * del próximo apply hay que publicar la imagen y pegar aquí el digest nuevo.
 */
const CHATWOOT_IMAGE =
  "ghcr.io/danielrojas-hub/chatwoot@sha256:8d97aa80cfad9904d0c9360bffeed4ea0d3370450128b5b330dca9c8877b1b44";
// Corresponde al tag legible `v4.18.0-ce-parcheado`. El tag queda como etiqueta
// para humanos; lo que se despliega es el digest.

/** Debe coincidir con el pin de `vendor/twenty` y del compose. */
const TWENTY_IMAGE = "twentycrm/twenty:v2.42.6";

/**
 * La imagen de la copia diaria de las dos bases (#64), **anclada por digest**
 * como la de Chatwoot. La construye `infra/backup.Dockerfile`; la publica
 * `.github/workflows/backup-image.yml`, o a mano (runbook de Railway, «Copias
 * de las bases»).
 *
 * `null` mientras no esté publicada, y es a propósito: **sin imagen, ni el
 * bucket `db-backups` ni el cron `db-backup` entran en el proyecto**. Así,
 * fusionar el código de la copia no cambia nada en Railway; lo cambia pegar
 * aquí el digest y aplicar, que es un paso del despliegue.
 */
const BACKUP_IMAGE: string | null = null;

export default defineRailway((ctx) => {
  const esProduccion = ctx.isEnvironment("production");

  // MODO SIN TRABAJOS, para arrancar sin que salga nada.
  //
  //   SUITE_SIN_TRABAJOS=1 railway config apply          # los dos sin trabajos
  //   SUITE_SIN_TRABAJOS=chatwoot railway config apply   # solo Chatwoot sin ellos
  //
  // Los dos servidores arrancan sin lo que envía: `twenty-server` sin su worker
  // (crones, workflows, disparadores) y `chatwoot-rails` sin Sidekiq (entrega de
  // mensajes, webhooks). Responden a la web y a la API, así que se puede revisar
  // y aplicar las apps con el código nuevo antes de que corra nada; después, un
  // `railway config apply` normal los enciende. El valor `chatwoot` es el paso
  // de en medio: Twenty ya con worker y Chatwoot todavía sin Sidekiq, para que
  // los webhooks que esperan no salgan contra un Twenty que aún no escucha
  // (Chatwoot no los reintenta). Es la garantía que había
  // cuando worker y Sidekiq eran servicios aparte que se encendían los últimos
  // (runbook, «Arrancar después de un stop»).
  //
  // Es una variable del `apply`, no de Railway: este fichero lo evalúa `node` en
  // la máquina de quien aplica, y lo que cambia es el comando de arranque y una
  // variable de Chatwoot, que Railway despliega como cualquier cambio.
  const sinTrabajos = process.env.SUITE_SIN_TRABAJOS ?? "";
  const twentySinWorker = sinTrabajos === "1";
  const chatwootSinSidekiq = sinTrabajos === "1" || sinTrabajos === "chatwoot";

  // ------------------------------------------------------------ almacenamiento
  //
  // ESTO ES LO QUE MÁS SE ALEJA DEL COMPOSE, y no es una preferencia.
  //
  // En Railway un volumen pertenece a UN servicio y no se comparte. El compose
  // compartía `twenty-storage` (server↔worker) y `chatwoot-storage`
  // (rails↔sidekiq), hasta que worker y Sidekiq pasaron a correr dentro de su
  // servidor (2026-10). Compartir no tiene traducción.
  //
  // Y para Twenty no es solo cuestión de adjuntos: **el código de las logic
  // functions vive en el file storage**, no en la base. El driver LOCAL baja el
  // bundle en cada ejecución (`local.driver.ts` → `copyBuiltCodeInMemory` →
  // `fileStorageService.downloadFile`). El worker (dentro de `twenty-server`)
  // corre los tres crones; con un
  // volumen propio y vacío, cada barrido moriría buscando un bundle que no
  // existe — y moriría en silencio, porque `LogicFunctionTriggerJob` se traga
  // los errores no reintentables. S3 aquí no es una mejora: es un requisito de
  // runtime.
  // `sjc` y no `iad`: Railway aprovisionó este proyecto en **US West**, y la
  // región de un bucket es inmutable una vez creado. Tenerlos en la costa
  // opuesta a los servicios pone un viaje transcontinental en el camino
  // caliente — el worker baja el bundle de la logic function en CADA ejecución
  // de cron, no solo cuando alguien sube un adjunto.
  //
  // Si algún día el proyecto se mueve de región, estos hay que recrearlos, no
  // editarlos.
  // Los nombres son los de los volúmenes que sustituyen en el compose. No es
  // solo estética: los originales —`twenty-files` y `chatwoot-files`— quedaron
  // quemados. Un `railway bucket delete` sobre un bucket que el IaC tenía
  // enlazado lo deja fuera del entorno pero **retiene el nombre a nivel de
  // proyecto**, y desde ahí ni se lista, ni se borra, ni se puede reutilizar:
  // `bucket create` responde «already exists» y `bucket delete` responde «is
  // not deployed in environment production».
  //
  // Moraleja: no borrar por CLI recursos que el IaC gestiona. Se cambian en el
  // fichero y se aplica.
  const twentyFiles = bucket("twenty-storage", { region: "sjc" });
  const chatwootFiles = bucket("chatwoot-storage", { region: "sjc" });

  // ------------------------------------------------------------------- Twenty
  //
  // Postgres gestionado, porque a Twenty le basta: `setup-db.ts` solo crea
  // `uuid-ossp`, `unaccent` y `citext`, las tres de contrib, y las FDW están
  // detrás de `IS_FDW_ENABLED !== 'true'`, que sale temprano.
  //
  // AQUÍ HUBO UN INTENTO DE PINEAR LA VERSIÓN, Y SE REVIRTIÓ. Vale la pena
  // contarlo porque el error es fácil de repetir:
  //
  // `database("twenty-db", "postgres", { image: "…/postgres-ssl:16" })`
  // typechea, y el grafo que compila el SDK en local lleva esa imagen. Pero el
  // motor de IaC **ya no vive en el SDK, vive en el CLI** (el runner del SDK lo
  // dice al arrancar), y el del CLI no la honra: planifica
  // `source.image → "postgres:16"`, que no es ni lo escrito ni el default.
  //
  // Aplicarlo habría cambiado la imagen de una base ya creada y funcionando por
  // una imagen pelada de Docker Hub, perdiendo lo que la plantilla de Railway
  // hace por vos — entre otras cosas, poner `PGDATA` en un subdirectorio, que
  // es justo la trampa del `lost+found` que `chatwoot-db` sí tiene que resolver
  // a mano más abajo.
  //
  // Moraleja para el futuro: la compilación local valida la sintaxis; la
  // semántica la decide el CLI. Lo que diga `railway config plan` es la verdad.
  const twentyDb = postgres("twenty-db");

  // OJO: BullMQ exige `maxmemory-policy noeviction` —el compose lo fija a
  // propósito— y el Redis gestionado de Railway no documenta su default. Con
  // `allkeys-lru` se pierden jobs en silencio bajo presión de memoria, y eso
  // aparece semanas después pareciendo un fantasma. Verificarlo en el primer
  // arranque: paso 6 del runbook.
  const twentyRedis = redis("twenty-redis");

  const twentyComun = {
    PG_DATABASE_URL: twentyDb.env.DATABASE_URL,
    REDIS_URL: twentyRedis.env.REDIS_URL,

    // COMPARTIDAS DEL ENTORNO, y no `preserve()` en el servicio: viene de
    // cuando servidor y worker eran dos servicios y tenían que firmar y
    // verificar con el mismo valor. Se queda así: es el mismo valor que la copia
    // de las bases y el runbook esperan encontrar ahí.
    //
    // Se ponen una vez y no se tocan: rotarlas invalida todo lo ya cifrado,
    // incluidas las variables de la app de Chat. Los nombres son los mismos que
    // en `infra/.env` para que el runbook no tenga que traducir.
    APP_SECRET: ctx.shared.TWENTY_APP_SECRET,
    ENCRYPTION_KEY: ctx.shared.TWENTY_ENCRYPTION_KEY,

    STORAGE_TYPE: "s3",
    STORAGE_S3_NAME: ref(twentyFiles, "BUCKET"),
    STORAGE_S3_REGION: ref(twentyFiles, "REGION"),
    STORAGE_S3_ENDPOINT: ref(twentyFiles, "ENDPOINT"),
    STORAGE_S3_ACCESS_KEY_ID: ref(twentyFiles, "ACCESS_KEY_ID"),
    STORAGE_S3_SECRET_ACCESS_KEY: ref(twentyFiles, "SECRET_ACCESS_KEY"),

    NODE_PORT: "3000",

    // PORT es para RAILWAY, no para Twenty —que usa NODE_PORT— y sin ella el
    // healthcheck no encuentra nada.
    //
    // Railway sondea el puerto que diga `PORT`. Si la aplicación escucha en uno
    // fijo, hay que declararlo a mano: sus propios docs avisan de que no hacerlo
    // «can result in your health check returning a service unavailable error».
    // Aquí el síntoma fue peor que un error: «Deploying» indefinido, cero
    // peticiones entrantes en el log de la aplicación —porque nunca llegaban— y
    // Failed al agotarse el plazo.
    PORT: "3000",

    // El driver LOCAL lanza un proceso hijo por ejecución, **sin sandbox**: no
    // es el proceso del servidor, pero tiene red y disco. Aceptable mientras el
    // único código que corre sea el nuestro. Antes de permitir apps de
    // terceros hay que pasar a LAMBDA — y en producción eso pesa más que en
    // local, que es donde estaba escrito el aviso hasta ahora.
    LOGIC_FUNCTION_TYPE: "LOCAL",
  };

  const twentyServer = service("twenty-server", {
    source: image(TWENTY_IMAGE),

    // EL ENTRYPOINT VA EXPLÍCITO, y sin esto nada funciona.
    //
    // La imagen declara `ENTRYPOINT ["/app/entrypoint.sh"]` y
    // `CMD ["node","dist/main"]`, y es el entrypoint quien crea el esquema:
    // comprueba con psql si existe `core` y, si no, corre `database:init:prod`.
    // Railway arranca el CMD **sin pasar por el ENTRYPOINT**, así que el
    // servidor levantaba contra una base sin esquema y se quedaba en un bucle
    // de `relation "core.keyValuePair" does not exist` — con el healthcheck
    // fallando para siempre y ni una línea del entrypoint en el log. Que no
    // apareciera «Database appears to be empty, running migrations» fue lo que
    // lo delató.
    //
    // EL WORKER CORRE AQUÍ DENTRO, no en un servicio aparte. `--require` carga
    // el worker de Twenty (`dist/queue-worker/queue-worker`, lo que corre
    // `yarn worker:prod`) en el mismo proceso de Node que el servidor, antes de
    // `dist/main`. Son dos aplicaciones Nest en un proceso: comparten el runtime
    // y el código cargado. En local, dos procesos eran ~1,3 GB y uno ~0,65 GB.
    //
    // Twenty no lo ofrece: la cola es BullMQ fijo (`message-queue.module-
    // factory.ts`) y el worker es un proceso aparte. Lo que se comprobó en
    // 2.42.6:
    //   - El worker consume todas sus colas: crones, `LogicFunctionTriggerJob`,
    //     disparadores de eventos de base, timeline.
    //   - Las logic functions corren en un hijo lanzado con `spawn` (no `fork`),
    //     que no hereda `--require` ni el tope: no arranca otro worker.
    //   - Un solo contenedor también quita la copia vieja de la capa del SDK que
    //     tenía el otro (docs/upstream/twenty-capa-sdk-obsoleta.md).
    // El precio:
    //   - Un job pesado comparte bucle de eventos con las peticiones. Las logic
    //     functions van en su hijo, así que no las frenan.
    //   - Al parar, `main.ts` sale con `process.exit(0)` sin esperar a que el
    //     worker cierre: un job a medias queda «stalled» y BullMQ lo repite
    //     cuando vuelve. Con el worker aparte, el cierre era ordenado.
    //   - Es un uso que Twenty no prueba: al subir de versión, comprobar que
    //     arranca «QueueWorkerModule dependencies initialized» en el registro.
    //
    // EL TOPE DEL HEAP VA EN EL COMANDO, no en `NODE_OPTIONS`. Sin tope, V8 lo
    // calcula con la memoria que ve, y en Railway ve la del host: recoge basura
    // tarde (el servidor se quedaba en ~1,1 GB en reposo). En `NODE_OPTIONS`
    // también les tocaría a las migraciones del entrypoint y a cada proceso hijo
    // de las logic functions, y el `--require` arrancaría un worker en cada uno.
    //
    // 1024 MB por los dos, con margen: Twenty guarda en memoria los metadatos de
    // CADA workspace, y al principio serán dos. Si aparece `JavaScript heap out
    // of memory`, se sube (runbook, «Coste»).
    //
    // En modo sin trabajos (arriba), sin el `--require`: solo el servidor.
    start: twentySinWorker
      ? "/app/entrypoint.sh node --max-old-space-size=1024 dist/main"
      : "/app/entrypoint.sh node --max-old-space-size=1024 --require ./dist/queue-worker/queue-worker dist/main",

    healthcheck: "/healthz",
    // El entrypoint corre `database:init:prod` + `command:prod upgrade` en CADA
    // arranque, y el primero sobre una base vacía tarda. Con el timeout por
    // defecto, Railway mata un despliegue que iba bien.
    healthcheckTimeout: 900,
    env: {
      ...twentyComun,
      // El dominio se genera con `railway domain` (los generados no los declara
      // el IaC, solo los propios). Esta referencia lo resuelve en despliegue,
      // así que no hay huevo-gallina: se puede aplicar antes de que exista.
      //
      // Twenty la inyecta tal cual como `TWENTY_API_URL` en cada logic function
      // (executor:435→452, sin override posible): sus llamadas salen al edge y
      // vuelven. El precio no es dinero sino latencia, y el receptor de webhook
      // hace entre 8 y 15 consultas por evento: por eso `WEBHOOK_TIMEOUT` a 30 s.
      SERVER_URL: "https://${{RAILWAY_PUBLIC_DOMAIN}}",
    },
  });

  // ----------------------------------------------------------------- Chatwoot
  //
  // Este SÍ va con imagen propia, y no es simetría: Chatwoot necesita pgvector
  // **para cargar el esquema**, no solo para Captain. `db/schema.rb:19` tiene
  // `enable_extension "vector"` y hay `t.vector` en tres tablas. El Postgres
  // gestionado de Railway trae contrib pero no `vector`, así que
  // `db:chatwoot_prepare` fallaría en el primer arranque.
  //
  // Va como SERVICIO y no con el helper `database()`, y esto costó descubrirlo:
  // con imagen propia, `database()` compila **sin punto de montaje**. Una base
  // de datos sin volumen arranca, funciona, y pierde todo en el primer
  // redespliegue — sin un solo error por el camino. Aquí está todo explícito.
  //
  // El `PGDATA` en un subdirectorio tampoco es cosmético: un volumen de Railway
  // llega con un `lost+found` dentro, y la imagen oficial de Postgres se niega a
  // inicializarse sobre un directorio que no esté vacío. En compose no pasa
  // porque un volumen con nombre nace limpio.
  // La región va explícita y con el slug de Railway (`us-west2`), que NO es el
  // de los buckets (`sjc`): son dos nomenclaturas distintas para el mismo sitio.
  // Sin ella, cada `plan` propone cambiar la región de un volumen con datos
  // dentro, que es de las pocas cosas aquí que no tienen vuelta atrás.
  const chatwootDbData = volume("chatwoot-db-data", {
    sizeMB: 5000,
    region: "us-west2",
  });

  const chatwootDb = service("chatwoot-db", {
    source: image("pgvector/pgvector:pg16"),
    // NODO `volume()`, no un montaje inline, y esto casi cuesta caro.
    //
    // El montaje inline compila en local a `volumeMounts` con su
    // `backupSchedules`, que es lo que yo quería. Pero el motor del CLI lo
    // descarta: en el `desiredGraph` que manda a Railway, `chatwoot-db` salía
    // con `volumeAttachments: {}` — vacío. La base se habría creado **sin
    // volumen**, arrancando y funcionando con normalidad hasta perderlo todo en
    // el primer redespliegue, sin un solo error por el camino.
    //
    // Con el nodo sí sale un `volumeAttachment` de verdad. El precio es que
    // `backupSchedules` no viaja, y activarla a mano en el volumen pide subir
    // de plan. La copia de esta base es el cron `db-backup`, abajo (#64).
    volumeMounts: {
      "/var/lib/postgresql/data": chatwootDbData,
    },
    env: {
      POSTGRES_DB: "chatwoot_production",
      POSTGRES_USER: "postgres",
      // Compartida del entorno: la leen dos servicios y tienen que coincidir.
      // Con `preserve()` en cada uno podrían divergir sin que nadie lo note.
      POSTGRES_PASSWORD: ctx.shared.CHATWOOT_PG_PASSWORD,
      PGDATA: "/var/lib/postgresql/data/pgdata",
    },
  });

  // Este Redis sí lleva volumen en el compose: Sidekiq pierde la cola sin él.
  // Mismo aviso de `noeviction` que arriba.
  const chatwootRedis = redis("chatwoot-redis");

  const chatwootComun = {
    RAILS_ENV: "production",
    NODE_ENV: "production",
    INSTALLATION_ENV: "docker",

    SECRET_KEY_BASE: ctx.shared.CHATWOOT_SECRET_KEY_BASE,

    // Chatwoot lee estas cinco por separado, no un DATABASE_URL
    // (`config/database.yml`, bloques `default` y `production`).
    POSTGRES_HOST: ref(chatwootDb, "RAILWAY_PRIVATE_DOMAIN"),
    POSTGRES_PORT: "5432",
    POSTGRES_DATABASE: "chatwoot_production",
    POSTGRES_USERNAME: "postgres",
    POSTGRES_PASSWORD: ctx.shared.CHATWOOT_PG_PASSWORD,

    REDIS_URL: chatwootRedis.env.REDIS_URL,
    REDIS_PASSWORD: chatwootRedis.env.REDIS_PASSWORD,

    // El perfil `s3_compatible` de `config/storage.yml`. A diferencia de
    // Twenty, aquí el estilo de URL es una variable y no una constante — pero
    // da igual: probado contra un bucket real, los de Railway aceptan los dos
    // estilos, así que los dos productos van al mismo sitio.
    ACTIVE_STORAGE_SERVICE: "s3_compatible",
    STORAGE_BUCKET_NAME: ref(chatwootFiles, "BUCKET"),
    STORAGE_REGION: ref(chatwootFiles, "REGION"),
    STORAGE_ENDPOINT: ref(chatwootFiles, "ENDPOINT"),
    STORAGE_ACCESS_KEY_ID: ref(chatwootFiles, "ACCESS_KEY_ID"),
    STORAGE_SECRET_ACCESS_KEY: ref(chatwootFiles, "SECRET_ACCESS_KEY"),

    RAILS_LOG_TO_STDOUT: "true",
    LOG_LEVEL: "info",

    // Mismo motivo que en Twenty: Puma arranca con `-p 3000` y Railway sondea
    // lo que diga PORT. Sin esto el healthcheck de `/api` no llega nunca.
    PORT: "3000",

    // Nadie se registra solo. Las cuentas las crea la app por Platform API, una
    // por workspace de Twenty.
    ENABLE_ACCOUNT_SIGNUP: "false",

    // La imagen -ce ya viene sin `enterprise/`. Cinturón y tirantes.
    DISABLE_ENTERPRISE: "true",

    // MENOS HILOS, MENOS RAM. 3 hilos de Puma y 5 de Sidekiq, los dos en el
    // mismo proceso (`infra/chatwoot-puma.rb`, que suma los dos para el pool de
    // la base). Sidekiq venía con 10 para un tráfico de unos pocos mensajes; 5
    // deja margen para varios workspaces, y si la cola se acumula, se sube aquí.
    // Puma, en modo single: con workers, cada uno arrancaría su Sidekiq.
    //
    // `MALLOC_ARENA_MAX` no sirve: la imagen es Alpine, con musl y no glibc.
    RAILS_MAX_THREADS: "3",
    SIDEKIQ_CONCURRENCY: "5",

    // `sidekiq_alive` monta un servidor HTTP de salud en el 7433, en un proceso
    // hijo de Sidekiq que se queda con ~100 MB propios. Nadie lo consulta: el
    // healthcheck es el `/api` de Puma.
    DISABLE_SIDEKIQ_ALIVE: "true",

    // `false` arranca Puma sin Sidekiq (`infra/chatwoot-puma.rb`): el modo sin
    // trabajos de arriba.
    SIDEKIQ_EMBEBIDO: chatwootSinSidekiq ? "false" : "true",

    // AQUÍ SE APAGA, y es la diferencia con el compose.
    //
    // En local vale `true` porque Chatwoot entrega el webhook a `twenty-server`,
    // un nombre de la red de Docker, y su filtro SSRF rechaza cualquier host que
    // no resuelva a IP pública. Con Twenty en un dominio público la excepción
    // sobra — y dejarla abierta no es inocuo: Chatwoot acepta URLs de webhook
    // puestas por el usuario en sus reglas de automatización.
    SAFE_FETCH_ALLOW_PRIVATE_NETWORK: "false",

    // Sin estas tres, los tokens de Twilio y Meta quedan en claro en la base.
    ACTIVE_RECORD_ENCRYPTION_PRIMARY_KEY: ctx.shared.CHATWOOT_AR_PRIMARY_KEY,
    ACTIVE_RECORD_ENCRYPTION_DETERMINISTIC_KEY: ctx.shared.CHATWOOT_AR_DETERMINISTIC_KEY,
    ACTIVE_RECORD_ENCRYPTION_KEY_DERIVATION_SALT: ctx.shared.CHATWOOT_AR_KEY_DERIVATION_SALT,
  };

  const chatwootRails = service("chatwoot-rails", {
    source: image(CHATWOOT_IMAGE),

    // La imagen de Chatwoot no trae ENTRYPOINT ni CMD —su Dockerfile acaba en
    // EXPOSE 3000— así que el compose los aporta él y aquí hay que aportarlos
    // también. Lo que NO se usa es `docker/entrypoints/rails.sh`: hace un
    // `bundle install` completo en cada arranque y un `pg_isready` en bucle que
    // no termina nunca si POSTGRES_HOST viene vacío. Con el pre-deploy ya
    // hecho, no aporta nada.
    //
    // SIDEKIQ CORRE AQUÍ DENTRO, no en un servicio aparte: era una segunda copia
    // de Rails en memoria (~380 MB). Por eso este servicio también envía, y en
    // el arranque va el último (runbook). El porqué y lo que hace falta, en
    // `infra/chatwoot-puma.rb`.
    start: "bundle exec puma -C config/puma_con_sidekiq.rb",

    // Esto es `chatwoot-prepare`, que en el compose es un job del que Rails
    // depende con `service_completed_successfully`. Railway no tiene esa
    // primitiva; tiene el pre-deploy, que corre antes del despliegue y **lo
    // bloquea si falla**, que es exactamente la semántica que hacía falta.
    //
    // Las tres partes son idempotentes, y por eso puede correr en cada
    // despliegue: `db_enhancements.rake` solo hace schema:load+seed si no
    // existe `ar_internal_metadata`, y si existe se limita a `db:migrate`.
    //
    //   1. Limpia la bandera de onboarding. Chatwoot la pone al instalar y solo
    //      la borra su propio asistente; mientras esté, CUALQUIER ruta del panel
    //      redirige allí, incluido el aterrizaje de un login SSO.
    //   2. Sube WEBHOOK_TIMEOUT de 5 a 30 s, respetando cualquier otro valor
    //      puesto a mano (#45). Chatwoot no reintenta los webhooks de cuenta, y
    //      el receptor hace entre 8 y 15 consultas por evento.
    // UNA SOLA INVOCACIÓN, y la lógica en `infra/chatwoot-prepare.sh`, dentro
    // de la imagen.
    //
    // Aquí hubo dos intentos fallidos que conviene no repetir. Primero un array
    // de cuatro comandos: Railway rechaza el patch entero si `preDeployCommand`
    // trae más de un elemento, y el CLI lo reporta como «✓ Applied». Después un
    // one-liner encadenado con `&&`: Railway **parsea** el comando en vez de
    // pasarlo a un shell, así que murió en 16 segundos con «Failed to parse
    // start command», sin ejecutar una línea.
    //
    // Un fichero resuelve las dos cosas, y encima se puede probar en local con
    // la misma imagen.
    preDeploy: "chatwoot-prepare.sh",

    healthcheck: "/api",
    healthcheckTimeout: 300,

    env: {
      ...chatwootComun,
      // Chatwoot graba la URL del webhook en el proveedor EN EL MOMENTO de
      // crear el inbox, sacándola de aquí. Que esto sea estable entre
      // reinicios es literalmente el problema que este despliegue resuelve.
      FRONTEND_URL: "https://${{RAILWAY_PUBLIC_DOMAIN}}",
    },
  });

  // -------------------------------------------------- copia de las bases (#64)
  //
  // Un `pg_dump` de cada base, cada día, a un bucket propio: `infra/backup-db.sh`.
  // Es la copia que el volumen de `chatwoot-db` no tiene —`backupSchedules` no
  // sobrevive al motor del CLI (arriba), y activarla a mano pide subir de plan—
  // y un volcado lógico de `twenty-db`, que la copia de Railway no es.
  //
  // A las 07:30 UTC, las 03:30 en Caracas: la hora más tranquila. Railway corre
  // el servicio a esa hora y espera a que salga; si una pasada sigue corriendo,
  // se salta la siguiente. `NEVER`: una copia que falla no se repite en bucle,
  // se ve como despliegue fallido y la de mañana vuelve a intentarlo.
  //
  // Si `railway config plan` no enseña el horario, el motor del CLI lo descartó
  // —como hizo con `backupSchedules`— y se pone a mano en el servicio (runbook).
  const backups = BACKUP_IMAGE
    ? (() => {
        const bucketDeCopias = bucket("db-backups", { region: "sjc" });

        return [
          bucketDeCopias,
          service("db-backup", {
            source: image(BACKUP_IMAGE),
            deploy: { cronSchedule: "30 7 * * *", restartPolicyType: "NEVER" },
            env: {
              BACKUP_DATABASES: "twenty chatwoot",
              TWENTY_DATABASE_URL: twentyDb.env.DATABASE_URL,
              // Chatwoot no expone una URL: se arma con su dominio privado, y la
              // contraseña va aparte para no meter un secreto dentro de otra
              // variable.
              CHATWOOT_DATABASE_URL:
                "postgresql://postgres@${{chatwoot-db.RAILWAY_PRIVATE_DOMAIN}}:5432/chatwoot_production",
              CHATWOOT_PGPASSWORD: ctx.shared.CHATWOOT_PG_PASSWORD,
              BACKUP_S3_ENDPOINT: ref(bucketDeCopias, "ENDPOINT"),
              BACKUP_S3_REGION: ref(bucketDeCopias, "REGION"),
              BACKUP_S3_BUCKET: ref(bucketDeCopias, "BUCKET"),
              BACKUP_S3_ACCESS_KEY_ID: ref(bucketDeCopias, "ACCESS_KEY_ID"),
              BACKUP_S3_SECRET_ACCESS_KEY: ref(bucketDeCopias, "SECRET_ACCESS_KEY"),
            },
          }),
        ];
      })()
    : [];

  return project("twenty-chatwoot-suite", {
    environments: esProduccion ? ["production"] : undefined,
    resources: [
      twentyFiles,
      chatwootFiles,
      twentyDb,
      twentyRedis,
      twentyServer,
      chatwootDb,
      chatwootRedis,
      chatwootRails,
      ...backups,
    ],
  });
});
