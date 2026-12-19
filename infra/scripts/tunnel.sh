#!/usr/bin/env bash
# Abre un túnel público hacia el Chatwoot local y lo deja configurado como su
# FRONTEND_URL.
#
# Hace falta porque los canales que entregan por webhook —Telegram, Meta,
# Twilio— no pueden alcanzar localhost. El túnel expone SOLO Chatwoot: Twenty
# se queda dentro, y el tráfico entre ambos va por la red interna de Docker.
#
# Chatwoot registra la URL del webhook en el proveedor **en el momento de crear
# el inbox**, tomándola de FRONTEND_URL. Si el túnel cambia de dominio, los
# inboxes ya creados siguen apuntando al viejo y dejan de recibir: hay que
# volver a guardarlos. Es la razón por la que esto es un entorno de desarrollo
# y no algo que se le enseñe a un cliente.
#
# Con --close lo cierra: mata el túnel, devuelve FRONTEND_URL a localhost y
# reinicia Chatwoot (#130). Sin eso, lo que llegaba después seguía naciendo con
# el dominio del túnel, que ya no existe: los adjuntos del espejo local se
# quedaban sin cargar. Lo espejado mientras estuvo abierto lo arregla
# rehost-attachments.sh.
set -euo pipefail

INFRA_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$INFRA_DIR/.env"
LOG_FILE="${TMPDIR:-/tmp}/chatwoot-tunnel.log"
PID_FILE="${TMPDIR:-/tmp}/chatwoot-tunnel.pid"
LOCAL_URL="http://localhost:3001"

set_frontend_url() {
  python3 - "$1" "$ENV_FILE" <<'PY'
import sys, pathlib
url, env_path = sys.argv[1], sys.argv[2]
p = pathlib.Path(env_path)
lines = p.read_text().splitlines()
p.write_text("\n".join(
    f"CHATWOOT_FRONTEND_URL={url}" if l.startswith("CHATWOOT_FRONTEND_URL=") else l
    for l in lines
) + "\n")
PY
}

restart_chatwoot() {
  docker compose --project-directory "$INFRA_DIR" --env-file "$ENV_FILE" \
    up -d chatwoot-rails
}

[ -f "$ENV_FILE" ] || {
  echo "No existe $ENV_FILE. Ejecuta antes ./infra/scripts/gen-secrets.sh" >&2
  exit 1
}

if [ "${1:-}" = "--close" ]; then
  if [ -f "$PID_FILE" ] && kill "$(cat "$PID_FILE")" 2>/dev/null; then
    echo "Túnel cerrado (pid $(cat "$PID_FILE"))."
  elif pkill -f "cloudflared tunnel --url $LOCAL_URL" 2>/dev/null; then
    echo "Túnel cerrado."
  else
    echo "No había ningún túnel abierto."
  fi
  rm -f "$PID_FILE"

  set_frontend_url "$LOCAL_URL"
  echo "FRONTEND_URL vuelve a $LOCAL_URL. Reiniciando Chatwoot para que lo tome…"
  restart_chatwoot

  cat <<EOF

Listo. Lo nuevo ya nace con $LOCAL_URL.

Los adjuntos que se espejaron con el túnel abierto siguen apuntando a su
dominio, que ya no existe. Para arreglarlos en el espejo local:

  ./infra/scripts/rehost-attachments.sh
EOF
  exit 0
fi

command -v cloudflared >/dev/null 2>&1 || {
  echo "Falta cloudflared. Instálalo con: brew install cloudflared" >&2
  exit 1
}

echo "Abriendo túnel hacia http://localhost:3001 …"
cloudflared tunnel --url "$LOCAL_URL" --no-autoupdate > "$LOG_FILE" 2>&1 &
TUNNEL_PID=$!
echo "$TUNNEL_PID" > "$PID_FILE"

URL=""
for _ in $(seq 1 30); do
  URL=$(grep -oE "https://[a-z0-9-]+\.trycloudflare\.com" "$LOG_FILE" | head -1 || true)
  [ -n "$URL" ] && break
  sleep 1
done

if [ -z "$URL" ]; then
  echo "El túnel no publicó una URL. Log en $LOG_FILE" >&2
  kill "$TUNNEL_PID" 2>/dev/null || true
  rm -f "$PID_FILE"
  exit 1
fi

echo "Túnel abierto: $URL (pid $TUNNEL_PID)"

set_frontend_url "$URL"

echo "FRONTEND_URL actualizado. Reiniciando Chatwoot para que lo tome…"
restart_chatwoot

cat <<EOF

Listo.

  Panel de Chatwoot:  $URL
  PID del túnel:      $TUNNEL_PID   (ciérralo con: ./infra/scripts/tunnel.sh --close)

Qué queda expuesto a internet: solo Chatwoot, con registro deshabilitado y
login obligatorio. Aun así, es un dominio público con una instancia real
detrás: no lo dejes abierto más de lo necesario. Al cerrarlo con --close,
FRONTEND_URL vuelve a localhost; si solo matas el proceso, Chatwoot sigue
escribiendo este dominio en lo que llega después.

Al crear un inbox de Telegram, Chatwoot registrará
  $URL/webhooks/telegram/<bot_token>
EOF
