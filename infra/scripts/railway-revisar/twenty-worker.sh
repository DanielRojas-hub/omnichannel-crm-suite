# twenty-redis: ¿hay un worker de Twenty consumiendo? Desde 2026-10 el worker corre
# dentro del proceso de twenty-server (`--require ./dist/queue-worker/queue-worker`),
# un uso que Twenty no prueba: si una versión nueva lo rompe, el servidor responde y
# los crones dejan de correr en silencio. BullMQ nombra cada conexión de un worker
# `bull:<cola en base64>`. Solo nombres de cola y conteos.
export REDISCLI_AUTH="$REDIS_PASSWORD"
conectadas=$(redis-cli CLIENT LIST | grep -oE 'name=bull:[^ ]+' | sed 's/name=bull://' | while read -r b; do echo "$b" | base64 -d 2>/dev/null; echo; done)
for cola in cron-queue workflow-queue logic-function-queue trigger-queue entity-events-to-db-queue; do
  if echo "$conectadas" | grep -qx "$cola"; then estado=con-worker; else estado=SIN-WORKER; fi
  echo "$cola $estado wait=$(redis-cli LLEN "bull:$cola:wait")"
done
