# Chatwoot con los parches de `patches/` aplicados.
#
# POR QUÉ ESTO EXISTE
# La imagen oficial no lleva un arreglo que necesitamos —ver `patches/README.md`
# para cuál y por qué—. La alternativa era aplicarlo a mano dentro del contenedor,
# y eso es estado invisible: desaparece al recrearlo y lo que se rompe se rompe
# en silencio. Aquí la desviación está versionada y se ve en el `git log`.
#
# El tag entra por argumento para que siga saliendo de `CHATWOOT_TAG`, y no haya
# dos sitios donde fijar la versión.
ARG CHATWOOT_TAG=v4.18.0-ce
FROM chatwoot/chatwoot:${CHATWOOT_TAG}

USER root

# Nuestros scripts de arranque, que NO son parches: no modifican Chatwoot, se
# suman. Van aquí porque Railway parsea el comando de pre-deploy en vez de
# pasarlo a un shell, así que cualquier lógica de varios pasos tiene que estar
# en un fichero y no en la definición de infraestructura. Ver
# `docs/runbooks/railway.md`.
COPY infra/chatwoot-prepare.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/chatwoot-prepare.sh

# El Puma con Sidekiq dentro. Junto al `config/puma.rb` de Chatwoot, que se
# queda como está.
COPY infra/chatwoot-puma.rb /app/config/puma_con_sidekiq.rb

COPY patches/*.patch /tmp/patches/

# `--forward` para que reaplicar sea idempotente, y **sin** `--force`: si el
# contexto no coincide —porque el upstream cambió— el build tiene que caerse
# aquí, ruidosamente, en vez de arrancar con un parche a medias.
RUN set -eu; \
    for p in /tmp/patches/*.patch; do \
      echo "Aplicando $(basename "$p")"; \
      patch -p1 --forward --directory=/app < "$p"; \
    done; \
    rm -rf /tmp/patches
