#!/usr/bin/env bash
# Genera infra/.env con secretos nuevos. No sobrescribe uno existente.
set -euo pipefail

INFRA_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$INFRA_DIR/.env"
COMPOSE_FILE="$INFRA_DIR/docker-compose.yml"

# Los tags NO se escriben a mano aquí: se leen del compose, que es donde está el
# pin de verdad.
#
# Estuvieron duplicados, y se desincronizaron: este script fijaba v2.37.0
# mientras el compose iba por v2.39.1, así que CI llevaba semanas levantando una
# versión dos minors por detrás del repo. Nadie lo vio porque CI ya estaba rojo
# por otras causas, y porque un pin que solo se usa en CI no se mira nunca.
# Coge el valor por defecto de una variable en el compose, y **exige que sea uno
# solo**: si dos servicios declararan defaults distintos, quedarse con el primero
# elegiría en silencio, que es justo la forma en que este fichero se
# desincronizó la vez anterior.
tag_del_compose() {
  local valores cuantos
  valores="$(grep -oE "\\$\\{$1:-[^}]+\\}" "$COMPOSE_FILE" | sed -E "s/.*:-(.*)\\}/\\1/" | sort -u)"
  cuantos="$(printf '%s' "$valores" | grep -c . || true)"

  if [[ "$cuantos" -gt 1 ]]; then
    echo "En $COMPOSE_FILE, $1 tiene más de un valor por defecto:" >&2
    printf '  %s\n' $valores >&2
    return 1
  fi

  printf '%s' "$valores"
}

TWENTY_TAG_POR_DEFECTO="$(tag_del_compose TWENTY_TAG)"
CHATWOOT_TAG_POR_DEFECTO="$(tag_del_compose CHATWOOT_TAG)"

if [[ -z "$TWENTY_TAG_POR_DEFECTO" || -z "$CHATWOOT_TAG_POR_DEFECTO" ]]; then
  echo "No pude leer los tags por defecto de $COMPOSE_FILE" >&2
  exit 1
fi

if [[ -f "$ENV_FILE" ]]; then
  echo "Ya existe $ENV_FILE — no lo toco." >&2
  echo "Si querés regenerarlo, borralo primero (perderás acceso a los datos ya cifrados)." >&2
  exit 1
fi

cat > "$ENV_FILE" <<EOF
# Generado por infra/scripts/gen-secrets.sh el $(date -u +%Y-%m-%dT%H:%M:%SZ)
# Rotar cualquiera de estas claves invalida los datos ya cifrados. Ver docs/runbooks/local.md.

TWENTY_TAG=$TWENTY_TAG_POR_DEFECTO
CHATWOOT_TAG=$CHATWOOT_TAG_POR_DEFECTO

TWENTY_SERVER_URL=http://localhost:3000
TWENTY_PG_PASSWORD=$(openssl rand -hex 16)
TWENTY_APP_SECRET=$(openssl rand -base64 32)
TWENTY_ENCRYPTION_KEY=$(openssl rand -base64 32)

CHATWOOT_FRONTEND_URL=http://localhost:3001
CHATWOOT_PG_PASSWORD=$(openssl rand -hex 16)
CHATWOOT_SECRET_KEY_BASE=$(openssl rand -hex 64)
CHATWOOT_AR_PRIMARY_KEY=$(openssl rand -hex 16)
CHATWOOT_AR_DETERMINISTIC_KEY=$(openssl rand -hex 16)
CHATWOOT_AR_KEY_DERIVATION_SALT=$(openssl rand -hex 16)

CHATWOOT_PLATFORM_APP_TOKEN=
CHATWOOT_WEBHOOK_SECRET=$(openssl rand -hex 32)

OPS_SHARED_SECRET=$(openssl rand -hex 32)

# Solo para el perfil \`backup\` del compose (#64): las claves del S3 local.
BACKUP_S3_ACCESS_KEY_ID=$(openssl rand -hex 8)
BACKUP_S3_SECRET_ACCESS_KEY=$(openssl rand -hex 24)
EOF

chmod 600 "$ENV_FILE"
echo "Escrito $ENV_FILE (permisos 600)."
echo "Falta un paso manual: CHATWOOT_PLATFORM_APP_TOKEN se obtiene del super admin"
echo "de Chatwoot después del primer arranque. Ver docs/runbooks/local.md."
