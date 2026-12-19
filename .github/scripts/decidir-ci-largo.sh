#!/usr/bin/env bash
# ¿Hace falta el job largo `ci`? Escribe `largo=true|false` y `motivo=…` en
# $GITHUB_OUTPUT (o en la salida estándar, para probarlo a mano).
#
# POR QUÉ
# El repo es privado y cada minuto de Actions sale de la cuota de la cuenta. El
# job largo tarda unos 11 min, y el 2026-09-13 la cuota se agotó: el CI de un
# arreglo se quedó 24 h esperando un runner, hasta que GitHub lo canceló. Dos de
# los tres ahorros se deciden aquí; el tercero, cancelar la ejecución vieja de un
# PR cuando llega un commit nuevo, es el `concurrency` de ci.yml.
#
#   · Un cambio que solo toca documentación (`docs/` o `*.md`) no necesita
#     levantar el stack.
#   · Un push a main que es el merge de un PR no repite el CI largo si ese PR ya
#     lo pasó **y main no se movió entre medias**. La condición es que el main
#     de antes del merge esté dentro de la cabeza del PR: entonces el árbol
#     fusionado es exactamente el que probó el PR. Si main se movió —otro PR se
#     fusionó antes—, la combinación es nueva y el CI largo corre.
#
# Ante cualquier duda —evento desconocido, la API no contesta, demasiados
# ficheros para leerlos todos— corre. Saltarse el CI por un error sale más caro
# que once minutos.
#
# Entrada: EVENTO, REPO, y según el evento PR o SHA y ANTES. GH_TOKEN para `gh`.
set -uo pipefail

evento=${EVENTO:?falta EVENTO}
repo=${REPO:?falta REPO}
sha=${SHA:-}
antes=${ANTES:-}
pr=${PR:-}

decidir() {
  printf 'largo=%s\nmotivo=%s\n' "$1" "$2" >> "${GITHUB_OUTPUT:-/dev/stdout}"
  echo "CI largo: $1 · $2"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    echo "**CI largo: $1** · $2" >> "$GITHUB_STEP_SUMMARY"
  fi
  exit 0
}

# Lee nombres de fichero, uno por línea. Éxito solo si hay alguno y todos son
# documentación; una lista vacía o cortada no cuenta como «solo docs».
solo_docs() {
  local alguno=0 fichero
  while IFS= read -r fichero; do
    [ -z "$fichero" ] && continue
    alguno=1
    case "$fichero" in
      docs/* | *.md) ;;
      *) return 1 ;;
    esac
  done
  [ "$alguno" = 1 ]
}

# ¿Pasó el job largo en algún CI de pull_request sobre esta cabeza?
ci_largo_paso() {
  local cabeza=$1 run
  for run in $(gh api "repos/$repo/actions/runs?head_sha=$cabeza&event=pull_request&per_page=30" \
    --jq '.workflow_runs[] | select(.name == "ci") | .id' 2>/dev/null); do
    if gh api "repos/$repo/actions/runs/$run/jobs?per_page=50" \
      --jq '.jobs[] | select(.name == "ci" and .conclusion == "success") | .id' 2>/dev/null | grep -q .; then
      return 0
    fi
  done
  return 1
}

case "$evento" in
  pull_request)
    [ -n "$pr" ] || decidir true "pull_request sin número de PR"
    ficheros=$(gh api --paginate "repos/$repo/pulls/$pr/files?per_page=100" --jq '.[].filename') ||
      decidir true "no se pudo leer la lista de ficheros del PR #$pr"
    if printf '%s\n' "$ficheros" | solo_docs; then
      decidir false "el PR #$pr solo cambia documentación"
    fi
    decidir true "el PR #$pr cambia código"
    ;;

  push)
    [ -n "$sha" ] || decidir true "push sin commit"
    if [ -z "$antes" ] || [[ "$antes" =~ ^0+$ ]]; then
      decidir true "push sin commit anterior con el que comparar"
    fi

    pr_merge=$(gh api "repos/$repo/commits/$sha/pulls" \
      --jq "[.[] | select(.merge_commit_sha == \"$sha\")][0].number // empty" 2>/dev/null)

    if [ -n "$pr_merge" ]; then
      cabeza=$(gh api "repos/$repo/pulls/$pr_merge" --jq .head.sha 2>/dev/null)
      estado=$(gh api "repos/$repo/compare/$antes...$cabeza" --jq .status 2>/dev/null)

      if [ -n "$cabeza" ] && { [ "$estado" = ahead ] || [ "$estado" = identical ]; } && ci_largo_paso "$cabeza"; then
        decidir false "es el merge de #$pr_merge, que ya pasó el CI largo sobre ${cabeza:0:7}, y main no se movió entre medias"
      fi
    fi

    # La API de comparación devuelve como mucho 300 ficheros: con 300 no se sabe
    # si faltan, así que no cuenta como solo documentación.
    ficheros=$(gh api "repos/$repo/compare/$antes...$sha" \
      --jq '.files | if length >= 300 then "<<lista cortada>>" else .[].filename end') ||
      decidir true "no se pudo comparar ${antes:0:7} con ${sha:0:7}"
    if printf '%s\n' "$ficheros" | solo_docs; then
      decidir false "el push solo cambia documentación"
    fi

    if [ -n "$pr_merge" ]; then
      decidir true "el merge de #$pr_merge no está probado tal cual: main se movió, o su CI largo no pasó"
    fi
    decidir true "el push cambia código"
    ;;

  *)
    decidir true "evento $evento: corre siempre"
    ;;
esac
