# Runbook — actualizar los upstreams

Los pasos están probados en local. Lo que no está probado se marca como tal.

## Antes de nada: qué versión le toca a cada pieza

**La versión del SDK no es la de la plataforma.** Upstream no sube el SDK en
cada patch: el tag `twenty/v2.37.5` declara `twenty-sdk` 2.37.0, y en npm solo
están 2.37.0, 2.38.0 y 2.39.0 — ningún patch. Preguntar por `twenty-sdk@2.37.5`
no devuelve nada, y eso **no** significa que la versión esté rota.

La regla sale del propio submódulo:

```
versión de la plataforma  =  el tag
versión del SDK           =  la que ESE tag declara en packages/twenty-sdk
bloqueo                   =  falta la imagen, o esa versión no está en npm
```

Un comando la aplica, y de paso diffea las superficies por las que la app y la
plataforma se hablan:

```bash
node scripts/contrato-upstream.mjs twenty/vX.Y.Z   # Twenty
node scripts/contrato-upstream.mjs vX.Y.Z          # Chatwoot
```

El upstream se elige por la forma del tag. En Chatwoot no hay SDK que comprobar
—no publica ninguno—, así que el único bloqueo posible es que falte la imagen;
lo que sí diffea son **sus** superficies: las rutas de su API, la lista de
eventos de webhook, los presenters del payload, los `.jbuilder` de las
respuestas y los controladores de los endpoints que llamamos. Corrido contra el
salto 4.17.1 → 4.18.0 señala exactamente las tres que resultaron importar.

`upstream-watch` llama al mismo script, para que la regla del PR y la que corre
una persona no puedan divergir.

> **Esto corrige una regla anterior.** El runbook exigía `twenty-sdk@X.Y.Z` con
> el número exacto de la plataforma —la "regla del triplete"— y por eso dimos
> por indesplegable la línea 2.38 entera. Era falso: `v2.38.1` tiene tag, imagen
> y su SDK (2.38.0) publicado. Lo que sí valía de aquella nota es la otra mitad:
> **la imagen puede faltar**, y eso sigue bloqueando.

> **No mires los releases de GitHub para decidir la versión.** Twenty publica
> varios prefijos de tag en el mismo repositorio y su `releases/latest` devuelve
> a menudo un `sdk/*`; además existen tags sin release publicado. La fuente
> buena son los **tags**, filtrados por prefijo. `sdk/vX.Y.Z` y `twenty/vX.Y.Z`
> apuntan al **mismo commit**: son dos nombres del mismo release, no dos líneas.

### El rango que declara la app

`apps/chat-app/package.json` declara `engines.twenty`, hoy `>=2.42.0 <2.43.0` (en las dos apps).
Viaja al manifest como `requiredServerVersionRange` y el servidor lo contrasta
contra su versión de upgrade completada: si no encaja, `yarn twenty plan` sale
con código 1 y dice qué versión esperaba.

Los patches entran solos. **Un salto de minor exige editar el rango a mano**, y
eso es a propósito: el manifest cruza el cable como JSON opaco, sin versión de
formato ni validación, así que nada automático se entera si un campo cambia de
nombre. La edición del rango es el momento en que alguien mira.

## 1 · Backup, siempre

```bash
cd infra
mkdir -p ~/backups/$(date +%F)
docker compose --env-file .env exec -T twenty-db   pg_dumpall -U postgres > ~/backups/$(date +%F)/twenty.sql
docker compose --env-file .env exec -T chatwoot-db pg_dumpall -U postgres > ~/backups/$(date +%F)/chatwoot.sql
```

**Y comprobá que se puede restaurar**, en un Postgres desechable. Un backup que
nunca restauraste es una esperanza, no un backup:

```bash
docker run -d --name restore-test -e POSTGRES_PASSWORD=test pgvector/pgvector:pg16
until docker exec restore-test pg_isready -U postgres; do sleep 2; done
docker exec -i restore-test psql -U postgres -q < ~/backups/$(date +%F)/chatwoot.sql
docker exec restore-test psql -U postgres -d chatwoot_production -c \
  "SELECT count(*) FROM conversations;"
docker rm -f restore-test
```

Verás tres errores `already exists` (rol, base y funciones). **Son normales**:
`pg_dumpall` incluye los `CREATE` y la imagen ya los trae. Lo que importa es el
recuento de filas al final.

### En Railway, que no es lo mismo

El dump sale **de dentro del contenedor**, para que la contraseña no pase por acá —igual
que hace `infra/scripts/railway-revisar/`—. Y `railway ssh` escribe una línea suya al
conectar, que hay que quitar o se cuela dentro del `.sql`:

```bash
mkdir -p ~/backups/$(date +%F)
railway ssh -s chatwoot-db 'export PGPASSWORD="$POSTGRES_PASSWORD"; pg_dumpall -U "$POSTGRES_USER"' \
  | grep -v -e 'Using SSH key' -e 'newer Railway' \
  > ~/backups/$(date +%F)/chatwoot-railway.sql
```

**Comprobá que terminó entero** antes de confiar en él: un dump cortado a la mitad sigue
pareciendo un fichero grande.

```bash
grep -c 'PostgreSQL database cluster dump complete' ~/backups/$(date +%F)/chatwoot-railway.sql   # 1
```

La restauración de prueba es la misma de arriba, apuntando a ese fichero. Hecho el
2026-09-22 antes de subir a Chatwoot 4.18.0: 326 KB, y al restaurar salieron 4
conversaciones, 15 mensajes, 4 contactos y 2 bandejas, que es lo que tenía producción.

### La copia diaria no sustituye a esto

Con la copia diaria activada (#64, runbook de Railway, «Copias de las bases»), en el bucket
`db-backups` hay un volcado de cada base de cada día. **No basta para una actualización:**
puede tener casi un día, y lo que entró desde entonces se perdería al volver atrás. Antes de
una ventana, el volcado de arriba, hecho en ese momento. La copia diaria es para lo que se
rompe sin avisar.

Sus ficheros no son de `pg_dumpall`: son de `pg_dump`, **una base por fichero**, sin roles
ni dueños. Se restauran con `gunzip -c <fichero> | psql -d <base> -q` en una base vacía, y
sin los tres `already exists` de arriba. En Postgres 16 sale un solo error, el de
`transaction_timeout`, y es normal.

## 2 · Mover el pin

Normalmente lo hace `upstream-watch` en un PR. A mano:

```bash
git -C vendor/twenty fetch --depth 1 origin refs/tags/twenty/vX.Y.Z:refs/tags/twenty/vX.Y.Z
git -C vendor/twenty checkout twenty/vX.Y.Z
git add vendor/twenty
```

Y alineá lo que va con esa versión:

- `infra/.env`, `infra/env/.env.example` y el default de `infra/docker-compose.yml`
  → `TWENTY_TAG` / `CHATWOOT_TAG`
- `apps/chat-app/package.json` → `twenty-sdk` y `twenty-client-sdk`, **solo si el
  tag nuevo declara otra versión**. En un patch no cambian: el script lo dice.
- `engines.twenty`, **solo si el salto cambia de minor**

## 3 · Tests de contrato

```bash
TWENTY_API_KEY=<tu-api-key> node tests/contract/run.mjs
```

Comprueban **las suposiciones que hacemos sobre las APIs ajenas**, no nuestra
lógica: son las que se rompen en silencio al subir de versión. Si alguno se pone
rojo, el mensaje dice qué suposición dejó de valer.

## 4 · Levantar la versión nueva

```bash
cd infra
docker compose --env-file .env pull
docker compose --env-file .env up -d --wait
```

- **Twenty** corre sus migraciones al arrancar y admite saltos de varias
  versiones desde la v1.23.
- **Chatwoot** no migra al arrancar: lo hace el job `chatwoot-prepare`, que el
  compose ejecuta antes de `chatwoot-rails`. El mismo job deja `WEBHOOK_TIMEOUT`
  en 30 s si sigue en el valor por defecto de 5; si en el super admin hay otro
  valor puesto a mano, lo respeta. Comprobarlo después de subir de versión, por
  si el upstream resiembra la configuración:

  ```bash
  docker compose --env-file .env exec -T chatwoot-rails \
    bundle exec rails runner 'puts GlobalConfig.get_value("WEBHOOK_TIMEOUT")'
  ```

## 5 · Volver a sincronizar la app

```bash
cd apps/chat-app
nvm use 24.5.0
yarn install
yarn twenty dev:generate-client   # imprescindible si cambió la versión del SDK
yarn twenty plan                  # revisá el diff antes de aplicar
yarn twenty apply
```

> **Ese `dev:generate-client` no es opcional cuando el SDK cambia de versión**, y
> costó un `plan` en rojo descubrirlo. `twenty-client-sdk` que baja de npm trae un
> esquema generado genérico; el bueno lo genera el servidor contra **nuestro**
> workspace, y vive dentro de `node_modules`. Al reinstalar, `yarn` lo pisa con el
> genérico y el typecheck se cae con ~20 errores que parecen nuestros y no lo son:
>
> ```
> Namespace '…/twenty-client-sdk/dist/core/generated/schema' has no exported
> member 'ChatMessageDeliveryStatusEnum'.
> ```
>
> Regenerar el cliente los arregla todos de golpe. Si `plan` falla justo después
> de un `yarn install`, mirá esto antes que nada.

Después, lo mismo en `apps/subscriptions-app`, y **siempre en ese orden**: desde el
2026-09-26 Subscriptions cuelga widgets de la ficha de la conversación de Chat (desde
el 2026-09-27, de su pestaña «Cliente»), y su apply falla si Chat no está
(`subscriptions.md`, «Requisitos»).

Un `plan` sano tras subir de SDK cambia **solo checksums**: los bundles se
reconstruyen porque el código del SDK va inlineado en ellos. Si aparece algo que
no sea `checksum` o `builtComponentChecksum` —y sobre todo si hay algo en
`to destroy`—, pará y miralo.

> **Excepción conocida, de 2.39 a 2.41:** Subscriptions sale con `29 to add, 29 to
> destroy`. Son sus 28 `objectPermission` y su `fieldPermission`, idénticos campo a
> campo: los roles no les dan identificador propio y el SDK 2.41 lo calcula distinto.
> Se aplica **con borrado** (`apply -f`, sin `--no-delete`); con `--no-delete` quedarían
> los viejos junto a los nuevos. Después, `plan` da «No changes». Comprobado en local el
> 2026-09-17.

### De 2.41 a 2.42.6 (en local el 2026-09-26)

- **El plan quedó sano:** solo checksums, 63 en Chat y 28 en Subscriptions, sin borrados.
- **`twenty-ui` 2.42 cambió de forma.** Varias piezas se movieron a
  `twenty-ui/components` con otra API, otras dejaron de publicarse, y sus tooltips de
  base-ui tiran el componente dentro del sandbox. El porqué y lo que se hizo están en
  [front-sonda-componentes.md](../front-sonda-componentes.md), §8. Al subir de
  `twenty-ui`:
  - el typecheck dice qué falta;
  - `sin-tooltips-de-base-ui.test.ts` dice qué no se puede usar;
  - hay que mirar la pantalla **con textos largos y el puntero encima**, porque el
    fallo no sale con textos cortos.
- **Server primero, como en 2.41.** Se para el worker y se levanta el server nuevo, que
  migra solo al arrancar: 38 migraciones de 2.42, todas `completed`. Después, el worker.
- **La subida borra para siempre las vistas que están en la papelera**
  (`PurgeSoftDeletedViewsCommand`: 4 en local) y los predicados de permisos por fila
  borrados en blando. Si alguna vista de la papelera importa, hay que restaurarla
  **antes** de subir.
- **La capa del SDK de las funciones:** tras aplicar las apps, borrar
  `/tmp/logic-function-executor-tmpdir/sdk` en el server y en el worker. Los dos la
  habían construido con el cliente de antes
  ([upstream/twenty-capa-sdk-obsoleta.md](../upstream/twenty-capa-sdk-obsoleta.md)).
- **El rol de la app necesita VIEWS** (#310). En 2.42, cambiar una vista que la app no
  creó pide el permiso VIEWS de quien escribe, y cuando escribe la app es su propio
  rol. Sin él, Arrange pages, Install y «Crear las vistas» fallan con «You do not have
  permission to modify this view», pero **solo cuando hay algo que colocar**: en local
  no salió hasta forzarlo. Se vio en producción el día de la subida.
- **Los bucles se reconstruyen** (#139), pero hizo falta un cambio en el instalador:
  2.42 valida cada escritura, y el instalador nombraba el primer paso del bucle antes de
  crearlo. Reinstalado por clave «Subscription expiring soon»: ACTIVE, cinco pasos y el
  bucle cerrado.
- **SELECT «IS» compara por igualdad** (#196): `isMatchingSelectFilter` con
  `in.includes(value)`. Comprobado en el código de 2.42.6; ningún workflow nuestro
  dependía de lo contrario.
- **`docker pull` colgado:** ver `local.md`, «La copia de Railway, en local». Era el
  ayudante de credenciales de Docker Desktop.

## 6 · Comprobar de verdad

Que los contenedores estén verdes no prueba que el circuito funcione.

- [ ] `docker compose --env-file .env ps` — todos sanos
- [ ] `node tests/contract/run.mjs` — en verde
- [ ] Abrir **Bandeja** y ver las conversaciones
- [ ] **Mandar un mensaje real por un canal** y verlo llegar

El último es el único que prueba el circuito entero. Los otros prueban partes.

## Si algo sale mal

Ver [rollback.md](rollback.md).
