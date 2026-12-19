# twenty-db: lo que el worker ejecutaría en su primer minuto, y la línea base.
# Solo nombres y conteos; los títulos de los avisos llevan nombres de clientes y no
# se imprimen.
export PGPASSWORD="$POSTGRES_PASSWORD"
psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -P pager=off <<'SQL'
\echo '== esquemas de workspace (se revisa el primero)'
SELECT table_schema FROM information_schema.tables WHERE table_name = 'workflowRun' ORDER BY 1;
SELECT table_schema AS ws FROM information_schema.tables WHERE table_name = 'workflowRun' ORDER BY 1 LIMIT 1 \gset
SET search_path TO :"ws", public;

\echo '== workflows con versión activa: disparador y pasos'
SELECT w.name, v.trigger->>'type' AS tipo, v.trigger->'settings'->>'eventName' AS evento,
  v.trigger->'settings'->'fields' AS campos,
  (SELECT string_agg(s->>'type' || coalesce(':' || lf.name, ''), ' > ')
     FROM jsonb_array_elements(v.steps) s
     LEFT JOIN core."logicFunction" lf ON lf.id::text = s->'settings'->'input'->>'logicFunctionId') AS pasos
FROM workflow w JOIN "workflowVersion" v ON v."workflowId" = w.id
WHERE w."deletedAt" IS NULL AND v."deletedAt" IS NULL AND v.status = 'ACTIVE' ORDER BY 1;

\echo '== pasos que pueden escribir hacia fuera, en cualquier versión no borrada (tiene que salir vacío)'
SELECT w.name, v.status, s->>'type' AS tipo, s->>'name' AS paso, lf.name AS funcion
FROM workflow w JOIN "workflowVersion" v ON v."workflowId" = w.id
CROSS JOIN LATERAL jsonb_array_elements(v.steps) s
LEFT JOIN core."logicFunction" lf ON lf.id::text = s->'settings'->'input'->>'logicFunctionId'
WHERE w."deletedAt" IS NULL AND v."deletedAt" IS NULL
  AND (s->>'type' IN ('SEND_EMAIL', 'DRAFT_EMAIL', 'HTTP_REQUEST', 'CODE', 'AI_AGENT') OR lf.name ~ '^chat-(notify|send)');

\echo '== ejecuciones de workflow: vivas y borradas, por estado'
SELECT status, count(*) FILTER (WHERE "deletedAt" IS NULL) AS vivas, count(*) FILTER (WHERE "deletedAt" IS NOT NULL) AS borradas,
  max("createdAt") AS ultima
FROM "workflowRun" GROUP BY 1 ORDER BY 1;

\echo '== ejecuciones sin terminar: paso por paso (FORM=PENDING es un formulario sin enviar)'
SELECT r."createdAt", w.name AS workflow,
  (SELECT string_agg((s->>'type') || coalesce(':' || lf.name, '') || '=' || coalesce(r.state->'stepInfos'->(s->>'id')->>'status', '?'), ' > ')
     FROM jsonb_array_elements(r.state->'flow'->'steps') s
     LEFT JOIN core."logicFunction" lf ON lf.id::text = s->'settings'->'input'->>'logicFunctionId') AS pasos
FROM "workflowRun" r LEFT JOIN workflow w ON w.id = r."workflowId"
WHERE r."deletedAt" IS NULL AND r.status IN ('NOT_STARTED', 'ENQUEUED', 'RUNNING', 'STOPPING')
ORDER BY r."createdAt";

\echo '== adjuntos de conversación sin estado de la última media hora (el evento y el cron de cada minuto los mandan al canal)'
SELECT count(*) AS adjuntos_por_enviar FROM attachment
WHERE "deletedAt" IS NULL AND "targetChatConversationId" IS NOT NULL
  AND "chatDeliveryStatus" IS NULL AND "createdAt" > now() - interval '30 minutes';

\echo '== suscripciones activas ya vencidas (el barrido las pasa a EXPIRED y eso dispara «Subscription expired»)'
SELECT count(*) AS activas_vencidas FROM "_subscription" WHERE "deletedAt" IS NULL AND status = 'ACTIVE' AND "expiresAt" < now();

\echo '== aprovisionamiento (solo nombres de clave; sin chatwoot.accountId el receptor rechaza los webhooks)'
SELECT key FROM core."keyValuePair" WHERE key = 'chatwoot.accountId' OR key LIKE 'chatwoot.account.%.webhookSecret';

\echo '== webhooks salientes de Twenty'
SELECT count(*) FILTER (WHERE "deletedAt" IS NULL) AS activos, count(*) AS total FROM core.webhook;

\echo '== conversaciones: estado y semáforo'
SELECT "displayId", status, "isLive", "slaState" FROM "_chatConversation" WHERE "deletedAt" IS NULL ORDER BY 1;

\echo '== avisos internos de las últimas seis horas, por tipo'
SELECT kind, count(*) FROM "_chatNotification" WHERE "createdAt" > now() - interval '6 hours' GROUP BY 1 ORDER BY 1;

\echo '== línea base'
SELECT (SELECT count(*) FROM "_chatMessage") AS chat_messages,
  (SELECT count(*) FROM "_chatConversation") AS conversaciones,
  (SELECT count(*) FROM "workflowRun") AS ejecuciones,
  (SELECT count(*) FROM "_chatNotification") AS avisos;
SQL
