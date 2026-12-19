# twenty-redis: las colas de BullMQ que el worker procesaría al arrancar.
# Solo conteos, nombres de trabajo y, para un LogicFunctionTriggerJob, el id de la
# función (su nombre está en core."logicFunction"); nunca el payload.
# Un trabajo en `active` con el worker parado quedó a medias: BullMQ lo relanza.
export REDISCLI_AUTH="$REDIS_PASSWORD"
echo "dbsize $(redis-cli DBSIZE)"
for k in $(redis-cli --scan --pattern '*:meta' | sort); do
  q=${k%:meta}
  echo "$q wait=$(redis-cli LLEN $q:wait) active=$(redis-cli LLEN $q:active) paused=$(redis-cli LLEN $q:paused) delayed=$(redis-cli ZCARD $q:delayed) prioritized=$(redis-cli ZCARD $q:prioritized) failed=$(redis-cli ZCARD $q:failed) repeat=$(redis-cli ZCARD $q:repeat)"
  for id in $(redis-cli LRANGE $q:wait 0 200) $(redis-cli LRANGE $q:active 0 200) $(redis-cli ZRANGE $q:delayed 0 200) $(redis-cli ZRANGE $q:prioritized 0 200); do
    nombre=$(redis-cli HGET $q:$id name)
    funcion=$(redis-cli HGET $q:$id data | grep -oE '"logicFunctionId":"[^"]*"' | head -1)
    echo "    pendiente: $nombre $funcion"
  done | sort | uniq -c
done
