#!/bin/sh
# Lo que en el compose hace el servicio `chatwoot-prepare`, para que en Railway
# lo pueda hacer el pre-deploy de `chatwoot-rails`.
#
# POR QUÉ ES UN FICHERO Y NO UN COMANDO EN EL IaC
# Railway **parsea** el comando de pre-deploy, no se lo pasa a un shell. Un
# encadenado con `until`, `$(( ))` y `&&` no falla al ejecutarse: falla al
# analizarse, con «Failed to parse start command», a los pocos segundos y sin
# ejecutar una sola línea. Además `preDeployCommand` solo admite un elemento.
#
# Con la lógica aquí, el IaC invoca una ruta y ya. De paso esto es legible,
# versionado y se puede probar en local con la misma imagen:
#
#   docker run --rm --platform linux/amd64 ... <imagen> chatwoot-prepare
#
# Las tres partes son idempotentes, y por eso puede correr en cada despliegue.
set -eu

# ------------------------------------------------------------------ 1. esperar
# Railway no tiene `depends_on`: los servicios despliegan en paralelo. Sin esto,
# en el primer despliegue el pre-deploy puede llegar antes que `chatwoot-db`, y
# un pre-deploy que falla bloquea el despliegue y NO se reintenta.
#
# Es la espera que hacía `docker/entrypoints/rails.sh`, que aquí no se usa
# porque hace un `bundle install` completo en cada arranque.
espera_maxima=300
limite=$(( $(date +%s) + espera_maxima ))

while ! pg_isready -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USERNAME" >/dev/null 2>&1; do
  if [ "$(date +%s)" -gt "$limite" ]; then
    echo "chatwoot-db no aceptó conexiones en ${espera_maxima} s" >&2
    exit 1
  fi
  echo "esperando a chatwoot-db…"
  sleep 3
done
echo "base accesible"

# ----------------------------------------------------------------- 2. migrar
# `db:chatwoot_prepare` solo hace schema:load + seed si no existe
# `ar_internal_metadata`; si existe, se limita a `db:migrate`.
bundle exec rails db:chatwoot_prepare

# ------------------------------------------------- 3. limpiar el onboarding
# Chatwoot pone esta bandera al instalar y solo la borra su propio asistente.
# Mientras esté, CUALQUIER ruta del panel redirige allí — incluido el aterrizaje
# de un login SSO—, así que una instalación aprovisionada por API queda atrapada.
bundle exec rails runner \
  '::Redis::Alfred.delete(::Redis::Alfred::CHATWOOT_INSTALLATION_ONBOARDING)'

# --------------------------------------------- 4. WEBHOOK_TIMEOUT a 30 s (#45)
# Chatwoot no reintenta los webhooks de cuenta, y con 5 s cualquier evento que
# pille a Twenty ocupado se pierde hasta el barrido de los quince minutos. El
# receptor hace entre 8 y 15 consultas por evento.
#
# Solo se toca si está sin poner o en el 5 por defecto: cualquier otro valor
# —incluido uno menor elegido a propósito en el super admin— se respeta.
bundle exec rails runner '
  c = InstallationConfig.find_or_initialize_by(name: "WEBHOOK_TIMEOUT")
  if c.value.blank? || c.value.to_i == 5
    c.value = 30
    c.save!
    puts "WEBHOOK_TIMEOUT subido a 30 s"
  else
    puts "WEBHOOK_TIMEOUT ya en #{c.value} s, se respeta"
  end
'

echo "preparación terminada"
