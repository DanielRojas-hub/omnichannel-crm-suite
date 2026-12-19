#!/usr/bin/env bash
# Devuelve los adjuntos del espejo local al Chatwoot de ahora (#130).
#
# Chatwoot construye la URL de cada adjunto con su FRONTEND_URL, y el espejo
# la guarda tal cual. En local, FRONTEND_URL es un túnel rápido de Cloudflare
# mientras está abierto (tunnel.sh), y ese dominio muere al cerrarlo: lo
# espejado entonces deja de cargar —`net::ERR_NAME_NOT_RESOLVED`—.
#
# Esto reescribe el host de `dataUrl` y `thumbUrl` en el `chatAttachment` de
# cada workspace local por el FRONTEND_URL actual de infra/.env. Solo toca las
# URL de un túnel rápido (*.trycloudflare.com) o de localhost:3001: ninguna
# otra dirección, y nada que ya esté bien. Pulsarlo dos veces no hace nada más.
#
# Solo para el entorno local: en Railway el dominio no cambia.
set -euo pipefail

INFRA_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$INFRA_DIR/.env"

[ -f "$ENV_FILE" ] || {
  echo "No existe $ENV_FILE. Ejecuta antes ./infra/scripts/gen-secrets.sh" >&2
  exit 1
}

TARGET="$(grep -E '^CHATWOOT_FRONTEND_URL=' "$ENV_FILE" | head -1 | cut -d= -f2- | sed -E 's#/+$##')"

[ -n "$TARGET" ] || {
  echo "CHATWOOT_FRONTEND_URL está vacío en $ENV_FILE" >&2
  exit 1
}

echo "Adjuntos del espejo local → $TARGET"

docker compose --project-directory "$INFRA_DIR" --env-file "$ENV_FILE" \
  exec -T twenty-db psql -U postgres -d default -v ON_ERROR_STOP=1 -v target="$TARGET" <<'SQL'
select set_config('rehost.target', :'target', false);

do $$
declare
  schema_name text;
  target text := current_setting('rehost.target');
  -- Un túnel rápido o el Chatwoot local por su puerto: nada más se toca.
  old_host text := '^https?://([a-z0-9-]+\.trycloudflare\.com|localhost:3001|127\.0\.0\.1:3001)/';
  data_rows integer;
  thumb_rows integer;
begin
  for schema_name in
    select table_schema from information_schema.tables where table_name = '_chatAttachment'
  loop
    execute format(
      'update %I."_chatAttachment" set "dataUrl" = regexp_replace("dataUrl", ''^https?://[^/]+'', %L)
        where "dataUrl" ~ %L and left("dataUrl", %s) <> %L',
      schema_name, target, old_host, length(target) + 1, target || '/');
    get diagnostics data_rows = row_count;

    execute format(
      'update %I."_chatAttachment" set "thumbUrl" = regexp_replace("thumbUrl", ''^https?://[^/]+'', %L)
        where "thumbUrl" ~ %L and left("thumbUrl", %s) <> %L',
      schema_name, target, old_host, length(target) + 1, target || '/');
    get diagnostics thumb_rows = row_count;

    raise notice '%: % adjunto(s) y % miniatura(s) apuntan ahora a %', schema_name, data_rows, thumb_rows, target;
  end loop;
end $$;
SQL
