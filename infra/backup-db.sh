#!/bin/sh
# COPIA DIARIA DE LAS DOS BASES (#64)
#
# Un `pg_dump` por base, en SQL comprimido con gzip, a un bucket propio. Es el
# mismo SQL que ya restauran `docs/runbooks/upgrade.md` y `rollback.md` —con
# `psql`, sin `pg_restore`—, pero una base por fichero, sin roles ni dueños:
# volcar no pide superusuario y restaurar tampoco.
#
# En Railway lo corre el cron `db-backup` una vez al día (`.railway/railway.ts`);
# en local, el perfil `backup` del compose. El formato es el mismo en los dos.
#
# Qué hace, por orden:
#   1. espera a cada base (`pg_isready`);
#   2. la vuelca a un fichero y lo comprueba: gzip entero, la marca de fin de
#      `pg_dump`, alguna tabla y un tamaño mínimo. Un volcado cortado a la
#      mitad sigue pareciendo un fichero grande;
#   3. lo sube como `<base>/<base>-<AAAA-MM-DD>T<HHMMSS>Z.sql.gz` y comprueba
#      que en el bucket pesa lo mismo;
#   4. solo si todo salió bien, poda: borra lo de más de BACKUP_RETENTION_DAYS
#      días, pero deja siempre los BACKUP_KEEP_MIN últimos de cada base. Solo
#      toca ficheros con ese nombre: lo demás del bucket no es suyo.
#
# Sale con 1 si una base se quedó sin copia (y entonces no poda nada), y con 2
# si falta configuración. Nunca imprime una contraseña ni una clave: no hay
# `set -x`, y ni `pg_dump` ni `rclone` escriben secretos en sus errores.
#
# Configuración, por variables de entorno:
#   BACKUP_DATABASES             nombres de las bases (por defecto «twenty chatwoot»)
#   <NOMBRE>_DATABASE_URL        conexión de cada una, p. ej. TWENTY_DATABASE_URL
#   <NOMBRE>_PGPASSWORD          opcional: la contraseña aparte, si la URL no la lleva
#   BACKUP_S3_ENDPOINT, BACKUP_S3_REGION, BACKUP_S3_BUCKET,
#   BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY   el bucket
#   BACKUP_RETENTION_DAYS        30
#   BACKUP_KEEP_MIN              7
#   BACKUP_MIN_BYTES             4096
#   BACKUP_WAIT_SECONDS          120
#   BACKUP_PRUNE_DRY_RUN         «true» dice qué borraría, sin borrar
set -eu

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
error() { log "ERROR: $*" >&2; }

: "${BACKUP_DATABASES:=twenty chatwoot}"
: "${BACKUP_RETENTION_DAYS:=30}"
: "${BACKUP_KEEP_MIN:=7}"
: "${BACKUP_MIN_BYTES:=4096}"
: "${BACKUP_WAIT_SECONDS:=120}"
: "${BACKUP_PRUNE_DRY_RUN:=false}"
: "${BACKUP_S3_REGION:=auto}"

integer() {
  case "$2" in
    '' | *[!0-9]*) error "$1 tiene que ser un número entero, y vale «$2»"; exit 2 ;;
  esac
}

integer BACKUP_RETENTION_DAYS "$BACKUP_RETENTION_DAYS"
integer BACKUP_KEEP_MIN "$BACKUP_KEEP_MIN"
integer BACKUP_MIN_BYTES "$BACKUP_MIN_BYTES"
integer BACKUP_WAIT_SECONDS "$BACKUP_WAIT_SECONDS"

for name in $BACKUP_DATABASES; do
  # El nombre acaba en el de una variable y en la ruta del bucket: solo
  # minúsculas, cifras, `_` y `-`.
  case "$name" in
    [a-z]*) ;;
    *) error "«$name» no vale como nombre de base"; exit 2 ;;
  esac
  case "$name" in
    *[!a-z0-9_-]*) error "«$name» no vale como nombre de base"; exit 2 ;;
  esac
done

for var in BACKUP_S3_ENDPOINT BACKUP_S3_BUCKET BACKUP_S3_ACCESS_KEY_ID BACKUP_S3_SECRET_ACCESS_KEY; do
  eval "value=\${$var:-}"
  if [ -z "$value" ]; then
    error "falta $var"
    exit 2
  fi
done

# rclone se configura solo por variables: ni fichero de configuración ni claves
# en la línea de órdenes, donde las vería un `ps`.
export RCLONE_CONFIG_BACKUPS_TYPE=s3
export RCLONE_CONFIG_BACKUPS_PROVIDER=Other
export RCLONE_CONFIG_BACKUPS_ENDPOINT="$BACKUP_S3_ENDPOINT"
export RCLONE_CONFIG_BACKUPS_REGION="$BACKUP_S3_REGION"
export RCLONE_CONFIG_BACKUPS_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY_ID"
export RCLONE_CONFIG_BACKUPS_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_ACCESS_KEY"
# Los buckets de Railway aceptan las dos formas de URL (probado el 2026-09-09);
# el S3 local solo la de ruta.
export RCLONE_CONFIG_BACKUPS_FORCE_PATH_STYLE=true
# El bucket ya existe: las claves de un bucket de Railway no tienen por qué
# poder crearlo, y sin esto rclone lo intenta antes de cada subida.
export RCLONE_CONFIG_BACKUPS_NO_CHECK_BUCKET=true
# Sin fichero de configuración, y sin el aviso de que no lo hay.
export RCLONE_CONFIG=/dev/null

REMOTE="backups:$BACKUP_S3_BUCKET"
FILE_PATTERN='[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z'

WORKDIR="$(mktemp -d)"
trap 'rm -rf "$WORKDIR"' EXIT

upper() { printf '%s' "$1" | tr 'a-z-' 'A-Z_'; }

# La contraseña aparte solo se exporta si la hay: un PGPASSWORD vacío taparía
# la ausencia de contraseña con una contraseña vacía.
with_password() {
  password="$1"
  shift

  if [ -n "$password" ]; then
    PGPASSWORD="$password" "$@"
  else
    "$@"
  fi
}

wait_for() {
  url="$1"
  waited=0

  until pg_isready -q -t 5 -d "$url"; do
    if [ "$waited" -ge "$BACKUP_WAIT_SECONDS" ]; then
      return 1
    fi
    sleep 5
    waited=$((waited + 5))
  done
}

backup_one() {
  name="$1"
  prefix="$(upper "$name")"
  eval "url=\${${prefix}_DATABASE_URL:-}"
  eval "password=\${${prefix}_PGPASSWORD:-}"

  if [ -z "$url" ]; then
    error "$name: falta ${prefix}_DATABASE_URL"
    return 1
  fi

  if ! wait_for "$url"; then
    error "$name: la base no responde tras ${BACKUP_WAIT_SECONDS} s"
    return 1
  fi

  stamp="$(date -u +%Y-%m-%dT%H%M%SZ)"
  file="$WORKDIR/$name-$stamp.sql.gz"

  # Sin dueños ni permisos: el volcado se restaura con cualquier usuario, en
  # una base del nombre que sea (en Railway la de Twenty se llama `railway`,
  # en local `default`).
  if ! with_password "$password" pg_dump --dbname="$url" --format=plain --no-owner --no-privileges \
    --compress=gzip:6 --file="$file"; then
    error "$name: pg_dump falló"
    return 1
  fi

  size="$(wc -c <"$file" | tr -d ' ')"

  if [ "$size" -lt "$BACKUP_MIN_BYTES" ]; then
    error "$name: el volcado pesa $size bytes, menos de $BACKUP_MIN_BYTES"
    return 1
  fi
  if ! gzip -t "$file" 2>/dev/null; then
    error "$name: el gzip del volcado está roto"
    return 1
  fi
  if ! gzip -dc "$file" | tail -n 20 | grep -q 'PostgreSQL database dump complete'; then
    error "$name: al volcado le falta la marca de fin de pg_dump"
    return 1
  fi

  tables="$(gzip -dc "$file" | grep -c '^CREATE TABLE ' || true)"

  if [ "$tables" -eq 0 ]; then
    error "$name: el volcado no tiene ninguna tabla"
    return 1
  fi

  key="$name/$name-$stamp.sql.gz"

  if ! rclone copyto --retries 3 --low-level-retries 5 "$file" "$REMOTE/$key"; then
    error "$name: no se pudo subir $key"
    return 1
  fi

  uploaded="$(rclone lsf --format s "$REMOTE/$key" 2>/dev/null || true)"

  if [ "$uploaded" != "$size" ]; then
    error "$name: en el bucket, $key pesa «$uploaded» y no $size bytes"
    return 1
  fi

  rm -f "$file"
  log "$name: $key, $size bytes, $tables tablas"
}

prune_one() {
  name="$1"
  cutoff="$(date -u -d "@$(($(date -u +%s) - BACKUP_RETENTION_DAYS * 86400))" +%Y%m%d)"

  if ! listing="$(rclone lsf --files-only "$REMOTE/$name/")"; then
    error "$name: no se pudo listar el bucket para podar"
    return 1
  fi

  # Del más nuevo al más viejo: el nombre lleva la fecha, así que ordenar por
  # nombre es ordenar por fecha.
  ours="$(printf '%s\n' "$listing" | grep -x "$name-${FILE_PATTERN}\.sql\.gz" | sort -r || true)"
  seen=0
  pruned=0

  for file in $ours; do
    seen=$((seen + 1))

    if [ "$seen" -le "$BACKUP_KEEP_MIN" ]; then
      continue
    fi

    day="$(printf '%s' "$file" | sed "s/^$name-\([0-9]\{4\}\)-\([0-9]\{2\}\)-\([0-9]\{2\}\)T.*/\1\2\3/")"

    if [ "$day" -ge "$cutoff" ]; then
      continue
    fi

    if [ "$BACKUP_PRUNE_DRY_RUN" = "true" ]; then
      log "$name: se borraría $name/$file (simulacro)"
    elif rclone deletefile "$REMOTE/$name/$file"; then
      log "$name: borrado $name/$file"
    else
      error "$name: no se pudo borrar $name/$file"
      return 1
    fi

    pruned=$((pruned + 1))
  done

  if [ "$BACKUP_PRUNE_DRY_RUN" = "true" ]; then
    log "$name: $seen copias en el bucket; se borrarían $pruned de más de $BACKUP_RETENTION_DAYS días (simulacro)"
  else
    log "$name: $seen copias en el bucket; borradas $pruned de más de $BACKUP_RETENTION_DAYS días"
  fi
}

failed=""

for name in $BACKUP_DATABASES; do
  if ! backup_one "$name"; then
    failed="$failed $name"
  fi
done

if [ -n "$failed" ]; then
  error "sin copia hoy:$failed. No se poda nada."
  exit 1
fi

for name in $BACKUP_DATABASES; do
  if ! prune_one "$name"; then
    exit 1
  fi
done

log "hecho"
