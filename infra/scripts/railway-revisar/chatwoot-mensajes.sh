# chatwoot-db: la línea base de mensajes, para comparar antes y después. Sin contenido.
# Tipo 0 entrante, 1 saliente, 2 actividad, 3 plantilla. Una actividad o una nota
# privada nunca salen al canal; un saliente o una plantilla nuevos, sí.
export PGPASSWORD="$POSTGRES_PASSWORD"
psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -P pager=off <<'SQL'
\echo '== mensajes por tipo'
SELECT message_type, private, status, count(*), max(id) AS ultimo_id, max(created_at) AS ultimo
FROM messages GROUP BY 1, 2, 3 ORDER BY 1, 2, 3;
\echo '== los diez últimos (sin contenido)'
SELECT id, conversation_id, message_type, private, status, created_at FROM messages ORDER BY id DESC LIMIT 10;
\echo '== conversaciones por estado (0 abierta, 1 resuelta, 2 pendiente, 3 pospuesta)'
SELECT status, count(*), count(*) FILTER (WHERE snoozed_until < now()) AS pospuesta_vencida
FROM conversations GROUP BY 1 ORDER BY 1;
SQL
