# chatwoot-db: la configuración que escribe a clientes sin que nadie pulse nada.
# En su primer ciclo, Sidekiq lanza las campañas únicas de los últimos tres días, las
# automatizaciones diferidas y el cierre automático (que puede llevar mensaje); una
# resolución con encuesta activa también escribe al cliente.
export PGPASSWORD="$POSTGRES_PASSWORD"
psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -P pager=off <<'SQL'
\echo '== reglas de automatización (solo el nombre de cada acción)'
SELECT id, account_id, active, event_name,
  (SELECT string_agg(a->>'action_name', ',') FROM jsonb_array_elements(CASE WHEN jsonb_typeof(actions) = 'array' THEN actions ELSE '[]'::jsonb END) a) AS acciones
FROM automation_rules ORDER BY id;
\echo '== ejecuciones diferidas de automatizaciones'
SELECT status, count(*), min(due_at) AS primera, max(due_at) AS ultima FROM automation_rule_pending_executions GROUP BY 1 ORDER BY 1;
\echo '== campañas (tipo 1 = única; estado 0 = activa)'
SELECT id, account_id, inbox_id, campaign_type, campaign_status, enabled, scheduled_at FROM campaigns ORDER BY id;
\echo '== cierre automático por cuenta'
SELECT id, status, auto_resolve_duration, settings->>'auto_resolve_after' AS resolver_tras_min,
  coalesce(settings->>'auto_resolve_message', '') <> '' AS con_mensaje_al_cerrar
FROM accounts ORDER BY id;
\echo '== bandejas: lo que responde solo'
SELECT id, account_id, channel_type, greeting_enabled AS saludo, working_hours_enabled AS horario,
  coalesce(out_of_office_message, '') <> '' AS fuera_de_horario, csat_survey_enabled AS encuesta,
  enable_auto_assignment AS autoasignar
FROM inboxes ORDER BY id;
\echo '== bots en bandejas'
SELECT inbox_id, status FROM agent_bot_inboxes ORDER BY 1;
\echo '== webhooks (solo el host)'
SELECT id, account_id, inbox_id, webhook_type, split_part(url, '/', 3) AS host FROM webhooks ORDER BY id;
SQL
