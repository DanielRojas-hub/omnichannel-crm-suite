# Puma de Chatwoot CON SIDEKIQ DENTRO. Sustituye a `config/puma.rb` en el
# arranque (`bundle exec puma -C config/puma_con_sidekiq.rb`); no lo parchea.
#
# POR QUÉ
# Sidekiq en su propio servicio es una segunda copia entera de Rails en memoria
# (~380 MB) para un tráfico de unos pocos mensajes. Sidekiq 7 sabe correr dentro
# de otro proceso (`Sidekiq.configure_embed`), y ahí comparte la app ya cargada.
# El precio: un job lento le quita CPU a la web, y web y jobs se reinician juntos.
#
# LO QUE configure_embed SÍ HACE SOLO
# Repite los bloques `Sidekiq.configure_server` ya registrados: el Redis y el
# middleware de `config/initializers/sidekiq.rb` y los de sidekiq-cron, que al
# arrancar carga `config/schedule.yml`.
#
# LO QUE NO, y por eso está aquí
# Dentro de Puma `Sidekiq.server?` es falso, y `config/database.yml` iguala
# entonces el pool de la base a `RAILS_MAX_THREADS`, sin contar los hilos de
# Sidekiq: con los dos tirando de él, se agotaría. Se sube antes de cargar la app.
#
# Lo demás es lo de `config/puma.rb`, en modo single: los workers de Puma son
# procesos con fork, y cada uno arrancaría su propio Sidekiq. Sin `pidfile`: en
# un contenedor no sirve, y `tmp/pids` no existe (lo creaba `rails s`).

hilos_web = Integer(ENV.fetch('RAILS_MAX_THREADS', 3))
hilos_sidekiq = Integer(ENV.fetch('SIDEKIQ_CONCURRENCY', 5))

threads hilos_web, hilos_web
ENV['RAILS_MAX_THREADS'] = (hilos_web + hilos_sidekiq).to_s

bind "tcp://0.0.0.0:#{ENV.fetch('PORT', 3000)}"
environment ENV.fetch('RAILS_ENV', 'production')
workers 0
preload_app!

sidekiq = nil

# `SIDEKIQ_EMBEBIDO=false` arranca solo la web: es el modo sin trabajos del
# arranque en Railway (`.railway/railway.ts`), para revisar y aplicar antes de
# que salga nada. Los trabajos se encolan en Redis y esperan.
embebido = ENV.fetch('SIDEKIQ_EMBEBIDO', 'true') != 'false'

after_booted do
  next unless embebido

  sidekiq = Sidekiq.configure_embed do |config|
    # Las colas y su orden, de `config/sidekiq.yml`, que es de donde las lee el
    # Sidekiq de siempre. Sin pesos: orden estricto, como allí.
    yml = YAML.safe_load(ERB.new(File.read(Rails.root.join('config/sidekiq.yml'))).result, permitted_classes: [Symbol])
    config.queues = yml[:queues]
    config[:timeout] = yml[:timeout]
    config[:max_retries] = yml[:max_retries]
    config.concurrency = hilos_sidekiq
  end
  sidekiq.run
end

after_stopped do
  sidekiq&.stop
end
