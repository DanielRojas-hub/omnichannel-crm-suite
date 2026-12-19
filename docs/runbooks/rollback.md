# Runbook — volver atrás

Ordenado de menos a más destructivo. Empezá por arriba.

## 1 · Volver la versión de las imágenes

Si el problema apareció al subir de versión y **las migraciones no corrieron**
—o corrieron y son compatibles hacia atrás—, basta con bajar el tag:

```bash
cd infra
sed -i '' 's/^TWENTY_TAG=.*/TWENTY_TAG=v2.37.5/' .env   # la versión anterior a la actual
docker compose --env-file .env up -d --wait
```

> **Cuidado.** Si las migraciones ya corrieron, el esquema es de la versión
> nueva y la vieja puede no entenderlo. Twenty no garantiza migraciones
> reversibles. Cuando haya dudas, restaurá la base (paso 3).
>
> **Cuánto vale este paso depende del salto**, y se sabe antes de darlo:
>
> ```bash
> git -C vendor/twenty diff --name-status <tag-viejo> <tag-nuevo> -- \
>   packages/twenty-server/src/database/commands/upgrade-version-command | grep -c '^A'
> ```
>
> · **De v2.37.0 a v2.37.5 daba 0.** No corrió nada, y bajar el tag bastaba.
> · **De v2.37.5 a v2.39.1 da 102** (78 de la línea 2-38, 24 de la 2-39), tres de
>   ellos sobre las tablas de aplicaciones. Ahí este paso **no** alcanza: hay que ir
>   al 3.

## 2 · Volver el pin del submódulo

```bash
git -C vendor/twenty checkout twenty/v2.37.5
git add vendor/twenty && git commit -m "revertir pin de twenty"
```

Y volvé a sincronizar la app, que quedó construida contra el SDK nuevo. Si al
bajar cambia también la versión del SDK, hay que devolverla en
`apps/chat-app/package.json` —incluido `engines.twenty`, o el servidor viejo
rechazará el sync— y **regenerar el cliente**, porque `yarn install` deja el
esquema genérico de npm:

```bash
cd apps/chat-app
yarn install
yarn twenty dev:generate-client
yarn twenty apply
```

## 3 · Restaurar las bases

Lo destructivo: **descarta todo lo ocurrido desde el backup**. Mensajes que
entraron mientras tanto se pierden en Twenty —en Chatwoot siguen, porque él es
la fuente de verdad del canal, pero el espejo queda atrasado.

```bash
cd infra
docker compose --env-file .env down
docker volume rm twenty-chatwoot-suite_twenty-db-data twenty-chatwoot-suite_chatwoot-db-data
docker compose --env-file .env up -d twenty-db chatwoot-db --wait

docker compose --env-file .env exec -T twenty-db   psql -U postgres -q < ~/backups/<fecha>/twenty.sql
docker compose --env-file .env exec -T chatwoot-db psql -U postgres -q < ~/backups/<fecha>/chatwoot.sql

docker compose --env-file .env up -d --wait
```

Los errores `already exists` de rol, base y funciones son normales.

**Desde la copia diaria** (#64: el perfil `backup` en local, el bucket `db-backups` en
Railway), cada fichero es una base, sin roles ni dueños. Con los mismos volúmenes vacíos,
cambian las dos líneas del medio:

```bash
gunzip -c twenty-<fecha>.sql.gz   | docker compose --env-file .env exec -T twenty-db   psql -U postgres -d default -q
gunzip -c chatwoot-<fecha>.sql.gz | docker compose --env-file .env exec -T chatwoot-db psql -U postgres -d chatwoot_production -q
```

Aquí no sale ningún `already exists`. Sale un solo error, el de `transaction_timeout`, y es
normal: lo escribe `pg_dump` 18 y Postgres 16 no lo conoce. Probado el 2026-09-26: las dos
bases, restauradas, dieron las mismas filas que las vivas, tabla a tabla.

**Las claves de cifrado tienen que ser las mismas.** Si restaurás una base
cifrada con una `ENCRYPTION_KEY` o unas `ACTIVE_RECORD_ENCRYPTION_*` distintas
de las actuales, los datos vuelven pero **los secretos quedan ilegibles**: los
tokens de Twilio y Meta dejan de funcionar sin ningún error visible hasta que
un mensaje no sale. `infra/.env` va con el backup, no aparte.

## 4 · Después de restaurar, revisar los webhooks

Restaurar la base **no** restaura lo que hay configurado en los proveedores.
Comprobá:

- [ ] **Telegram** — `getWebhookInfo` apunta a tu dominio actual
- [ ] **Twilio** — el `inbound_request_url` del Messaging Service, no el del
      sender: el del servicio manda y el del sender revierte solo
- [ ] **Chatwoot → Twenty** — el webhook de la cuenta sigue existiendo, y su
      secreto sigue registrado en el key-value del workspace

Si el secreto del webhook no coincide, los eventos llegan y se rechazan por
firma inválida. Se ve en los logs de Twenty, no en la interfaz de Chatwoot.

## Qué NO restaura un backup de base

| Cosa | Dónde vive | Cómo se recupera |
|---|---|---|
| Webhooks en Telegram, Twilio, Meta | En el proveedor | Volver a guardar el inbox, o reapuntar a mano |
| Variables de la app en Twenty | En la base, **cifradas** | Vuelven, si la clave de cifrado es la misma |
| Secretos de `infra/.env` | Solo en tu disco | **No hay copia.** Guardalo con el backup |

Ese último es el que deja a gente sin sistema: la base vuelve entera y no hay
manera de descifrarla.
