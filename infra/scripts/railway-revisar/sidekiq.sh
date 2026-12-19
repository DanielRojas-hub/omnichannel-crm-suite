# chatwoot-redis: lo que Sidekiq ejecutaría al arrancar. Solo conteos y clases.
# Un `SendReplyJob` pendiente es un mensaje que sale en cuanto Sidekiq arranca.
# `SidekiqAlive::Worker` en `schedule` es su propio latido: no manda nada.
export REDISCLI_AUTH="$REDIS_PASSWORD"
echo "dbsize $(redis-cli DBSIZE)"
for q in $(redis-cli SMEMBERS queues); do
  echo "queue:$q $(redis-cli LLEN queue:$q)"
  redis-cli LRANGE queue:$q 0 -1 | grep -o '"wrapped":"[^"]*"' | sort | uniq -c | sed 's/^/    /'
done
for z in schedule retry dead; do
  echo "$z $(redis-cli ZCARD $z)"
  redis-cli ZRANGE $z 0 -1 | grep -oE '"(wrapped|class)":"[^"]*"' | sort | uniq -c | sed 's/^/    /'
done
