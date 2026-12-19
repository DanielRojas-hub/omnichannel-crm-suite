#!/usr/bin/env bash
# Revisión de SOLO LECTURA de producción, para arrancar Railway sin que salga nada.
#
#   infra/scripts/railway-revisar/revisar.sh antes     # chatwoot-rails (con Sidekiq) y worker todavía apagados
#   infra/scripts/railway-revisar/revisar.sh despues   # ya encendidos: ¿salió algo?
#
# No escribe nada, y no imprime credenciales ni contenido de mensajes: solo conteos,
# nombres de clase, nombres de paso y banderas. Cada parte corre dentro de su servicio
# por `railway ssh`, con el cliente que trae la imagen (redis-cli, psql) y las
# variables del propio contenedor, así que la contraseña nunca pasa por aquí.
#
# El porqué de cada comprobación está en docs/runbooks/railway.md, «Arrancar después
# de un stop».
set -euo pipefail

aqui="$(cd "$(dirname "$0")" && pwd)"
# La raíz del repo, que es donde está enlazado el proyecto de Railway.
cd "$aqui/../../.."

correr() {
  local servicio="$1" parte="$2"

  printf '\n########## %s · %s\n' "$servicio" "$parte"
  railway ssh -s "$servicio" "$(cat "$aqui/$parte.sh")" 2>&1 \
    | grep -v -e 'newer Railway' -e 'railway upgrade' -e 'Using SSH key' || true
}

case "${1:-}" in
  antes)
    correr chatwoot-redis sidekiq
    correr twenty-redis bullmq
    correr chatwoot-db chatwoot-config
    correr chatwoot-db chatwoot-mensajes
    correr twenty-db twenty
    ;;
  despues)
    correr twenty-redis twenty-worker
    correr chatwoot-redis sidekiq
    correr chatwoot-db chatwoot-mensajes
    correr twenty-db twenty
    ;;
  *)
    echo "uso: $0 antes|despues" >&2
    exit 2
    ;;
esac
