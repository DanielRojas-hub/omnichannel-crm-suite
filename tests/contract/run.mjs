#!/usr/bin/env node
//
// Tests de contrato entre Twenty y Chatwoot.
//
// No prueban nuestra lógica —para eso está el código— sino **las suposiciones
// que hacemos sobre las APIs de los dos upstreams**. Son las que se rompen en
// silencio al subir de versión, y las que costaron horas cada vez que fallaron.
//
// Cada test comprueba algo que ya nos mordió una vez. Si alguno se pone rojo
// tras mover un pin, el mensaje dice qué suposición dejó de valer.
//
// Uso:  node tests/contract/run.mjs
// Requiere el stack levantado y las variables de infra/.env.

import { readFileSync } from 'node:fs';
import { createHmac, randomUUID } from 'node:crypto';

const env = Object.fromEntries(
  readFileSync(new URL('../../infra/.env', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line.includes('=') && !line.startsWith('#'))
    .map((line) => {
      const index = line.indexOf('=');
      return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
    }),
);

const TWENTY = process.env.TWENTY_URL ?? 'http://localhost:3000';
const CHATWOOT = process.env.CHATWOOT_URL ?? 'http://localhost:3001';
const PLATFORM_TOKEN = env.CHATWOOT_PLATFORM_APP_TOKEN;
const TWENTY_KEY = process.env.TWENTY_API_KEY;

const results = [];
let failures = 0;

// `--solo <texto>` corre solo las sondas cuyo nombre lo contenga. Existe para
// poder apuntar UNA sonda a otra instancia sin ejecutar las otras cuarenta y
// cinco contra ella. Sin el flag, corren todas.
const SOLO = (() => {
  const index = process.argv.indexOf('--solo');

  return index === -1 ? null : process.argv[index + 1]?.toLowerCase();
})();

const test = async (name, assumption, fn) => {
  if (SOLO && !name.toLowerCase().includes(SOLO)) return;

  try {
    const detail = await fn();
    results.push({ ok: true, name, detail });
  } catch (error) {
    failures += 1;
    results.push({ ok: false, name, assumption, detail: error.message });
  }
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

// Ejecuta un comando donde corre el worker, que no siempre ve lo mismo que el
// host. Desde 2026-10 el worker corre dentro del proceso del servidor, así que
// es su contenedor.
const inWorker = async (command) => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');

  const { stdout } = await promisify(execFile)('docker', [
    'exec',
    'twenty-chatwoot-suite-twenty-server-1',
    'sh',
    '-c',
    command,
  ]);

  return { status: stdout.trim() };
};

// Lo mismo, pero en el contenedor del servidor: es quien decide qué rutas
// sirve, y lee su configuración del entorno.
const inServer = async (command) => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');

  const { stdout } = await promisify(execFile)('docker', [
    'exec',
    'twenty-chatwoot-suite-twenty-server-1',
    'sh',
    '-c',
    command,
  ]);

  return { status: stdout.trim() };
};

// Consulta la base de Twenty. Hay cosas del estado de la app —quién es dueño de
// la registración, por ejemplo— que la API no expone y que deciden si el
// siguiente `yarn twenty apply` va a funcionar.
const enLaBase = async (sql) => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');

  const { stdout } = await promisify(execFile)('docker', [
    'exec',
    'twenty-chatwoot-suite-twenty-db-1',
    'psql',
    '-U',
    'postgres',
    '-d',
    'default',
    '-t',
    '-A',
    '-c',
    sql,
  ]);

  return { stdout };
};

// Ejecuta Ruby dentro de Chatwoot con `rails runner`. Es para lo que su API no
// expone: qué hace Chatwoot con lo que le mandamos antes de hablar con el
// proveedor. Arrancar Rails cuesta unos veinte segundos.
const enChatwoot = async (ruby) => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');

  const { stdout } = await promisify(execFile)(
    'docker',
    ['exec', 'twenty-chatwoot-suite-chatwoot-rails-1', 'bundle', 'exec', 'rails', 'runner', ruby],
    { timeout: 180_000, maxBuffer: 4 * 1024 * 1024 },
  );

  return { stdout };
};

const json = async (url, options = {}) => {
  const response = await fetch(url, options);
  const text = await response.text();
  let body;

  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }

  return { status: response.status, ok: response.ok, body };
};

// ── Chatwoot ───────────────────────────────────────────────────────────────

await test(
  'Chatwoot responde y expone su API',
  'El servicio está arriba en el puerto esperado',
  async () => {
    const { status } = await json(`${CHATWOOT}/api`);
    assert(status === 200, `esperaba 200, llegó ${status}`);

    return `HTTP ${status}`;
  },
);

await test(
  'La Platform API acepta el token de plataforma',
  'Existe un platform app y su token sigue siendo válido',
  async () => {
    assert(PLATFORM_TOKEN, 'falta CHATWOOT_PLATFORM_APP_TOKEN en infra/.env');
    const { status } = await json(`${CHATWOOT}/platform/api/v1/accounts`, {
      headers: { api_access_token: PLATFORM_TOKEN },
    });
    assert(status === 200, `esperaba 200, llegó ${status}`);

    return `HTTP ${status}`;
  },
);

await test(
  'Crear un usuario exige contraseña compleja',
  'Un hex plano se rechaza con 422 — si dejara de rechazarse, el aprovisionamiento podría relajar su generador',
  async () => {
    const { status } = await json(`${CHATWOOT}/platform/api/v1/users`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', api_access_token: PLATFORM_TOKEN },
      body: JSON.stringify({
        name: 'contract test',
        email: `contract-${Date.now()}@test.local`,
        password: 'abcdef0123456789',
      }),
    });
    assert(status === 422, `esperaba 422 por contraseña débil, llegó ${status}`);

    return 'rechaza contraseñas débiles';
  },
);

await test(
  'El controlador genérico de inboxes NO acepta el tipo twilio',
  'Twilio va por /channels/twilio_channel. Si esto empezara a aceptarse, podríamos simplificar manage-inbox',
  async () => {
    const accounts = await json(`${CHATWOOT}/platform/api/v1/accounts`, {
      headers: { api_access_token: PLATFORM_TOKEN },
    });
    const account = Array.isArray(accounts.body) ? accounts.body[0] : null;
    assert(account, 'no hay ninguna cuenta de Chatwoot para probar');

    const { status } = await json(
      `${CHATWOOT}/api/v1/accounts/${account.id}/inboxes`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', api_access_token: PLATFORM_TOKEN },
        body: JSON.stringify({ name: 'x', channel: { type: 'twilio' } }),
      },
    );
    assert(status !== 200, 'el tipo twilio pasó por el controlador genérico');

    return `sigue rechazándolo (HTTP ${status})`;
  },
);

await test(
  'Chatwoot le pasa a Twilio los parámetros de plantilla planos, y a Meta los lee de `body`',
  'Twilio::TemplateProcessorService hace de cada clave de primer nivel de processed_params una variable de contenido, y Whatsapp::TemplateProcessorService lee processed_params.body. buildTemplateParams manda a cada proveedor su forma; si Chatwoot cambia esto, los avisos por plantilla salen con los valores de ejemplo',
  async () => {
    // Canales sin guardar: no toca la base, así que corre igual en CI.
    const ruby = `
      twilio = Channel::TwilioSms.new(medium: :whatsapp, content_templates: { 'templates' => [{
        'friendly_name' => 'sonda_contrato', 'language' => 'es', 'status' => 'approved',
        'template_type' => 'text', 'content_sid' => 'HXsonda', 'body' => 'Hola {{customer_name}}, pago de {{amount}}'
      }] })
      params = { 'name' => 'sonda_contrato', 'language' => 'es' }
      _, plano = Twilio::TemplateProcessorService.new(channel: twilio, template_params: params.merge('processed_params' => { 'customer_name' => 'Ana', 'amount' => '40' })).call
      _, anidado = Twilio::TemplateProcessorService.new(channel: twilio, template_params: params.merge('processed_params' => { 'body' => { 'customer_name' => 'Ana' } })).call
      meta = Channel::Whatsapp.new(provider: 'whatsapp_cloud', message_templates: [{
        'name' => 'sonda_contrato', 'language' => 'es', 'status' => 'APPROVED', 'category' => 'UTILITY',
        'parameter_format' => 'POSITIONAL', 'components' => [{ 'type' => 'BODY', 'text' => 'Hola {{1}}, pago de {{2}}' }]
      }])
      _, _, _, componentes = Whatsapp::TemplateProcessorService.new(channel: meta, template_params: params.merge('processed_params' => { 'body' => { '2' => '40', '1' => 'Ana' } })).call
      puts 'SONDA ' + { plano: plano, anidado: anidado, meta: componentes }.to_json
    `;
    const { stdout } = await enChatwoot(ruby);
    const line = stdout.split('\n').find((entry) => entry.startsWith('SONDA '));

    assert(line, `rails runner no devolvió resultado: ${stdout.slice(-300)}`);

    const { plano, anidado, meta } = JSON.parse(line.slice('SONDA '.length));

    assert(
      plano?.customer_name === 'Ana' && plano?.amount === '40',
      `Twilio ya no toma los parámetros planos: ${JSON.stringify(plano)}`,
    );

    const texts = (meta ?? [])
      .find((component) => component.type === 'body')
      ?.parameters?.map((parameter) => parameter.text);

    assert(
      JSON.stringify(texts) === JSON.stringify(['Ana', '40']),
      `Meta ya no lee processed_params.body en orden: ${JSON.stringify(meta)}`,
    );

    return `Twilio plano ${JSON.stringify(plano)} · anidado daría ${JSON.stringify(anidado)} · Meta ${texts.join(', ')}`;
  },
);

// La sesión de la cuenta aprovisionada, leída del kv de la app en la base de
// Twenty: el token de plataforma no vale para la API de cuenta (la sonda del
// controlador de inboxes, arriba, da 401). Sin docker o sin workspace
// aprovisionado —CI—, `null`, y las sondas que la usan se omiten.
const sesionDeChatwoot = async () => {
  // Con las tres variables puestas no se mira la base: es como se apunta una
  // sonda a otra instancia —producción, por ejemplo— desde esta máquina.
  if (process.env.CHATWOOT_ACCOUNT_ID && process.env.CHATWOOT_AGENT_TOKEN) {
    const base = `${CHATWOOT}/api/v1/accounts/${process.env.CHATWOOT_ACCOUNT_ID}`;
    const token = process.env.CHATWOOT_AGENT_TOKEN;

    return {
      cuenta: (path) => json(`${base}${path}`, { headers: { api_access_token: token } }),
      enviar: (path, body = {}) =>
        json(`${base}${path}`, {
          method: 'POST',
          headers: { api_access_token: token, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }),
    };
  }

  try {
    const { stdout } = await enLaBase(
      `SELECT key, value #>> '{}' FROM core."keyValuePair" WHERE type = 'APPLICATION_VARIABLE' AND key IN ('chatwoot.accountId', 'chatwoot.agentToken');`,
    );
    const valores = Object.fromEntries(
      stdout
        .split('\n')
        .map((linea) => linea.trim())
        .filter((linea) => linea.includes('|'))
        .map((linea) => {
          const separador = linea.indexOf('|');

          return [linea.slice(0, separador), linea.slice(separador + 1)];
        }),
    );
    const accountId = Number(valores['chatwoot.accountId']);
    const token = valores['chatwoot.agentToken'];

    if (!Number.isFinite(accountId) || accountId <= 0 || !token) return null;

    const base = `${CHATWOOT}/api/v1/accounts/${accountId}`;

    return {
      cuenta: (path) => json(`${base}${path}`, { headers: { api_access_token: token } }),
      enviar: (path, body = {}) =>
        json(`${base}${path}`, {
          method: 'POST',
          headers: { api_access_token: token, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }),
    };
  } catch {
    return null;
  }
};

const chatwoot = await sesionDeChatwoot();

/** La lista de una respuesta de Chatwoot, venga como venga envuelta. */
const payloadDe = (body) =>
  Array.isArray(body)
    ? body
    : Array.isArray(body?.payload)
      ? body.payload
      : Array.isArray(body?.data?.payload)
        ? body.data.payload
        : [];

const esWhatsapp = (inbox) =>
  inbox.channel_type === 'Channel::Whatsapp' ||
  (inbox.channel_type === 'Channel::TwilioSms' && inbox.medium === 'whatsapp');

await test(
  'Chatwoot dice la ventana en `GET /conversations/{id}`: `can_reply` booleano e `inbox_id`',
  'sendMessage pregunta la ventana antes de responder, y sendConversationTemplate compara la bandeja por inbox_id (_conversation.json.jbuilder). Si dejaran de venir, el freno dejaría pasar todo sin decir nada y cada plantilla se rechazaría por «otra bandeja»',
  async () => {
    if (!chatwoot) return 'omitido: sin workspace aprovisionado o sin acceso a la base';

    const primera = payloadDe((await chatwoot.cuenta('/conversations?status=all')).body)[0];

    if (!primera) return 'omitido: la cuenta no tiene conversaciones';

    const { status, body } = await chatwoot.cuenta(`/conversations/${primera.id}`);

    assert(status === 200, `GET /conversations/${primera.id} dio ${status}`);
    assert(typeof body?.can_reply === 'boolean', `can_reply no es booleano: ${JSON.stringify(body?.can_reply)}`);
    assert(typeof body?.inbox_id === 'number', `inbox_id no es un número: ${JSON.stringify(body?.inbox_id)}`);

    return `#${primera.id}: can_reply=${body.can_reply}, inbox_id=${body.inbox_id}`;
  },
);

await test(
  'En WhatsApp, `can_reply` es «última entrante + 24 h»',
  'La bandeja cierra la ventana desde el hilo con esa misma regla (reply-window.ts). Si Chatwoot la cambiara, la bandeja ofrecería texto libre que el proveedor rechaza, o bloquearía lo que sí saldría',
  async () => {
    if (!chatwoot) return 'omitido: sin workspace aprovisionado o sin acceso a la base';

    const bandejas = payloadDe((await chatwoot.cuenta('/inboxes')).body).filter(esWhatsapp);

    for (const bandeja of bandejas) {
      const conversaciones = payloadDe(
        (await chatwoot.cuenta(`/conversations?status=all&inbox_id=${bandeja.id}`)).body,
      );

      for (const conversacion of conversaciones) {
        const entrantes = payloadDe((await chatwoot.cuenta(`/conversations/${conversacion.id}/messages`)).body)
          // La REST da `message_type` como número y el webhook como texto.
          .filter((mensaje) => mensaje.message_type === 0 || mensaje.message_type === 'incoming')
          .map((mensaje) => Number(mensaje.created_at));

        if (entrantes.length === 0) continue;

        const ultima = Math.max(...entrantes);
        const { body } = await chatwoot.cuenta(`/conversations/${conversacion.id}`);
        const esperado = Date.now() / 1000 < ultima + 24 * 3600;
        const cuando = new Date(ultima * 1000).toISOString();

        assert(
          body?.can_reply === esperado,
          `#${conversacion.id}: can_reply=${body?.can_reply} con la última entrante de ${cuando}`,
        );

        return `#${conversacion.id} en «${bandeja.name}»: can_reply=${body.can_reply}, última entrante de ${cuando}`;
      }
    }

    return 'omitido: ninguna conversación de WhatsApp con entrantes en su última página';
  },
);

await test(
  '`POST …/unread` contesta con la conversación: `unread_count` y la última lectura un segundo antes del último entrante',
  'Marcar como no leída no dispara webhook (`update_columns`), así que chat-mark-unread escribe el espejo con esta respuesta (read-state.ts). Si dejara de traer el contador, el espejo se quedaría con el viejo sin decir nada hasta el barrido',
  async () => {
    if (!chatwoot) return 'omitido: sin workspace aprovisionado o sin acceso a la base';

    for (const conversacion of payloadDe((await chatwoot.cuenta('/conversations?status=all')).body)) {
      const entrantes = payloadDe((await chatwoot.cuenta(`/conversations/${conversacion.id}/messages`)).body)
        .filter((mensaje) => mensaje.message_type === 0 || mensaje.message_type === 'incoming')
        .map((mensaje) => Number(mensaje.created_at));

      if (entrantes.length === 0) continue;

      const ultima = Math.max(...entrantes);
      const { status, body } = await chatwoot.enviar(`/conversations/${conversacion.id}/unread`);

      // Y se deja leída antes de comprobar nada, para que un fallo no la deje
      // marcada. No escribe mensajes ni avisa a nadie: solo mueve la lectura.
      await chatwoot.enviar(`/conversations/${conversacion.id}/update_last_seen`);

      assert(status === 200, `POST /conversations/${conversacion.id}/unread dio ${status}`);
      assert(
        typeof body?.unread_count === 'number' && body.unread_count >= 1,
        `unread_count no es un número positivo: ${JSON.stringify(body?.unread_count)}`,
      );
      // `(created_at - 1.second).to_i`, y los mensajes dan `created_at.to_i`.
      assert(
        body?.agent_last_seen_at === ultima - 1,
        `agent_last_seen_at=${JSON.stringify(body?.agent_last_seen_at)} con el último entrante en ${ultima}`,
      );

      return `#${conversacion.id}: unread_count=${body.unread_count}, leída hasta ${new Date(body.agent_last_seen_at * 1000).toISOString()}`;
    }

    return 'omitido: ninguna conversación con entrantes en su última página';
  },
);

await test(
  '`POST /conversations/filter` devuelve las abiertas de un contacto en una bandeja',
  'findOrCreateConversation busca así la conversación a la que escribe un aviso (outbound.ts, openConversationsFilter). Antes pedía GET /contacts/{id}/conversations, que tapa en 25 sin página: una abierta más vieja no salía y se abría otra encima (#169). Si Chatwoot cambia las claves del filtro, cómo encadena las condiciones o la forma de la respuesta, la búsqueda se quedaría vacía y se abriría una conversación nueva cada vez. Es una lectura, aunque vaya por POST',
  async () => {
    if (!chatwoot) return 'omitido: sin workspace aprovisionado o sin acceso a la base';

    const abierta = payloadDe((await chatwoot.cuenta('/conversations?status=open')).body).find(
      (conversacion) => typeof conversacion.meta?.sender?.id === 'number' && typeof conversacion.inbox_id === 'number',
    );

    if (!abierta) return 'omitido: ninguna conversación abierta con su contacto';

    const contactoId = abierta.meta.sender.id;
    const bandejaId = abierta.inbox_id;
    // El mismo filtro que openConversationsFilter: la última condición, sin operador.
    const { status, body } = await chatwoot.enviar('/conversations/filter', {
      payload: [
        { attribute_key: 'contact_id', filter_operator: 'equal_to', values: [contactoId], query_operator: 'and' },
        { attribute_key: 'inbox_id', filter_operator: 'equal_to', values: [bandejaId], query_operator: 'and' },
        { attribute_key: 'status', filter_operator: 'not_equal_to', values: ['resolved'] },
      ],
    });

    assert(status === 200, `POST /conversations/filter dio ${status}: ${JSON.stringify(body).slice(0, 200)}`);

    const filas = payloadDe(body);

    assert(filas.some((fila) => fila.id === abierta.id), `no devolvió la #${abierta.id}, que está abierta`);
    assert(
      filas.every((fila) => fila.inbox_id === bandejaId && fila.status !== 'resolved' && fila.meta?.sender?.id === contactoId),
      `devolvió filas que no casan: ${JSON.stringify(filas.map((fila) => [fila.id, fila.inbox_id, fila.status, fila.meta?.sender?.id]))}`,
    );

    return `contacto ${contactoId}, bandeja ${bandejaId}: ${filas.length} abierta(s), entre ellas la #${abierta.id}`;
  },
);

await test(
  '`POST …/toggle_priority` vacía con `null`, y rechaza «none»',
  'chat-set-priority manda `priority ?? null` (operations.ts:384). Chatwoot 4.18.0 valida contra `Conversation.priorities`, donde «none» no existe —el swagger de 4.17.1 sí lo documentaba—: si alguien cambiara nuestro null por «none», vaciar la prioridad sería un 422 y no se vaciaría nunca (#167)',
  async () => {
    if (!chatwoot) return 'omitido: sin workspace aprovisionado o sin acceso a la base';

    const conversacion = payloadDe((await chatwoot.cuenta('/conversations?status=all')).body)[0];

    if (!conversacion) return 'omitido: la cuenta no tiene conversaciones';

    const previa = conversacion.priority ?? null;

    const vaciada = await chatwoot.enviar(`/conversations/${conversacion.id}/toggle_priority`, { priority: null });
    const rechazada = await chatwoot.enviar(`/conversations/${conversacion.id}/toggle_priority`, { priority: 'none' });

    // Se devuelve como estaba antes de comprobar nada, para que un fallo no la
    // deje movida. Mover la prioridad no manda mensajes ni avisa a nadie.
    if (previa) await chatwoot.enviar(`/conversations/${conversacion.id}/toggle_priority`, { priority: previa });

    assert(vaciada.status === 200, `con null dio ${vaciada.status}`);
    assert(rechazada.status >= 400, `con «none» dio ${rechazada.status}: ya no lo rechaza, y el swagger viejo lo daba por bueno`);

    const { body } = await chatwoot.cuenta(`/conversations/${conversacion.id}`);

    assert(
      (body?.priority ?? null) === previa,
      `la prioridad quedó en ${JSON.stringify(body?.priority)} y era ${JSON.stringify(previa)}`,
    );

    return `#${conversacion.id}: null → 200, «none» → ${rechazada.status}`;
  },
);

await test(
  'El JSON de bandeja declara la URL que Chatwoot le escribiría al remitente de Twilio',
  'Desde 4.18.0 el alta de un canal de Twilio registra el webhook también con medium whatsapp, y eso reescribe el remitente en la cuenta de Twilio. La guarda de createInbox lee ese origen de `callback_webhook_url` y lo compara con CHATWOOT_PUBLIC_URL antes de crear (twilio-sender.ts, #165). Si el campo dejara de venir, la guarda se volvería ciega y dejaría pasar todo',
  async () => {
    if (!chatwoot) return 'omitido: sin workspace aprovisionado o sin acceso a la base';

    const twilio = payloadDe((await chatwoot.cuenta('/inboxes')).body).find(
      (inbox) => inbox.channel_type === 'Channel::TwilioSms',
    );

    if (!twilio) return 'omitido: la cuenta no tiene bandejas de Twilio';

    assert(
      typeof twilio.callback_webhook_url === 'string' && twilio.callback_webhook_url.endsWith('/twilio/callback'),
      `callback_webhook_url no es la ruta esperada: ${JSON.stringify(twilio.callback_webhook_url)}`,
    );

    // Y que el servicio que la escribe tenga de verdad rama de WhatsApp, que es
    // lo que hace falta proteger. Solo introspección: no se toca Twilio.
    const { stdout } = await enChatwoot(
      'puts (Twilio::WebhookSetupService.private_instance_methods(false) + Twilio::WebhookSetupService.instance_methods(false)).include?(:update_whatsapp_sender)',
    );

    assert(
      stdout.includes('true'),
      'Twilio::WebhookSetupService ya no tiene update_whatsapp_sender: el alta volvió a dejar el remitente en paz, o cambió de nombre',
    );

    return `${new URL(twilio.callback_webhook_url).origin} · el servicio sí apunta remitentes de WhatsApp`;
  },
);

await test(
  'Las plantillas de Twilio traen `template_type`',
  'Es lo que decide si Twenty puede mandarlas (twilioSendLimitation): Chatwoot solo rellena variables de texto en text, quick_reply y call_to_action. Sin el campo, una plantilla multimedia se ofrecería en el `/` y saldría sin su fichero',
  async () => {
    if (!chatwoot) return 'omitido: sin workspace aprovisionado o sin acceso a la base';

    const bandejas = payloadDe((await chatwoot.cuenta('/inboxes')).body).filter(
      (inbox) => inbox.channel_type === 'Channel::TwilioSms' && inbox.medium === 'whatsapp',
    );
    const tipos = new Set();

    for (const bandeja of bandejas) {
      for (const fila of payloadDe((await chatwoot.cuenta(`/inboxes/${bandeja.id}/message_templates`)).body)) {
        assert(
          typeof fila.template_type === 'string' && fila.template_type !== '',
          `«${fila.friendly_name}» no trae template_type`,
        );
        tipos.add(fila.template_type);
      }
    }

    return tipos.size === 0
      ? 'omitido: ninguna bandeja de WhatsApp por Twilio con plantillas'
      : `tipos vistos: ${[...tipos].join(', ')}`;
  },
);

// ── Twenty ─────────────────────────────────────────────────────────────────

await test(
  'Twenty responde en /healthz',
  'El servidor está arriba',
  async () => {
    const { status } = await json(`${TWENTY}/healthz`);
    assert(status === 200, `esperaba 200, llegó ${status}`);

    return `HTTP ${status}`;
  },
);

await test(
  'El worker alcanza SERVER_URL',
  'Las funciones disparadas por cron o por un paso de workflow corren en el worker y hablan con la API por SERVER_URL. Si el worker no la alcanza, mueren en el primer fetch — y el trabajo se marca completado igual, porque LogicFunctionTriggerJob se traga el error sin registrarlo',
  async () => {
    const serverUrl = env.TWENTY_SERVER_URL ?? 'http://localhost:3000';
    const { status } = await inWorker(
      `curl -s -o /dev/null -w '%{http_code}' --max-time 5 ${serverUrl}/healthz`,
    );

    assert(
      status === '200',
      `el worker recibió "${status}" desde ${serverUrl}. Sin esto, el barrido de SLA y la reconciliación dejan de correr sin que nada se ponga rojo. Ver docs/pendientes.md`,
    );

    return `el worker ve ${serverUrl} (HTTP 200)`;
  },
);

// El worker de Twenty corre dentro del proceso del servidor (`--require
// ./dist/queue-worker/queue-worker`, desde 2026-10), y eso es un uso que Twenty
// no prueba. Si una versión nueva lo rompe, el servidor sigue respondiendo y
// los crones dejan de correr sin que nada se ponga rojo. BullMQ nombra cada
// conexión de un worker `bull:<cola en base64>`: si está, alguien la consume.
const COLAS_DEL_WORKER = [
  'cron-queue',
  'workflow-queue',
  'logic-function-queue',
  'trigger-queue',
  'entity-events-to-db-queue',
];

await test(
  'El worker de Twenty consume sus colas',
  'El worker arranca dentro del servidor con --require y se conecta a cada cola; sin él, crones, workflows y disparadores se quedan en wait',
  async () => {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const redis = async (...args) =>
      (
        await promisify(execFile)('docker', [
          'exec',
          'twenty-chatwoot-suite-twenty-redis-1',
          'redis-cli',
          ...args,
        ])
      ).stdout.trim();

    const conectadas = new Set(
      [...(await redis('CLIENT', 'LIST')).matchAll(/name=bull:(\S+)/g)].map(
        ([, b64]) => Buffer.from(b64, 'base64').toString(),
      ),
    );
    const sinWorker = COLAS_DEL_WORKER.filter((c) => !conectadas.has(c));

    assert(
      sinWorker.length === 0,
      `sin worker conectado: ${sinWorker.join(', ')}. En el registro de twenty-server tiene que salir «QueueWorkerModule dependencies initialized»; si no sale, el --require dejó de cargar el worker (o está en modo sin trabajos)`,
    );

    const esperando = [];
    for (const cola of COLAS_DEL_WORKER) {
      const n = Number(await redis('LLEN', `bull:${cola}:wait`));
      if (n > 20) esperando.push(`${cola}=${n}`);
    }

    assert(
      esperando.length === 0,
      `colas que se acumulan con el worker conectado: ${esperando.join(', ')}`,
    );

    return `${COLAS_DEL_WORKER.length} colas con worker, ninguna acumulada`;
  },
);

/**
 * Una ruta ausente NO es una firma aceptada.
 *
 * Las dos sondas de firma de abajo miraban solo `body.ok === false` y
 * descartaban el estado HTTP. Con la app sin desplegar, la ruta responde 404 y
 * el cuerpo no trae `ok`, así que la comprobación fallaba **con el mensaje de
 * una brecha de seguridad**: «aceptó una firma inválida». Estuvo así días, en un
 * CI que nunca instalaba la app.
 *
 * El día que la verificación HMAC se rompa de verdad hay que poder distinguirlo
 * de un problema de despliegue, así que el estado se mira primero y se dice.
 */
const assertRutaViva = (status, ruta) => {
  assert(
    status !== 404,
    `la ruta ${ruta} no existe (404): la app no está desplegada en este workspace. ` +
      'Esto NO dice nada sobre la verificación de firma',
  );
};

/**
 * Con qué cuenta y con qué secreto firmar un webhook sintético.
 *
 * Cada cuenta de Chatwoot firma con el secreto que Chatwoot generó al crear el
 * webhook, y ese vive en el key-value del workspace; el de `infra/.env` es solo
 * la salida para instalaciones sin aprovisionar. Y desde #48 el receptor
 * rechaza un evento de una cuenta que no es la del workspace, así que una sonda
 * que firme «cuenta 1 con el secreto del entorno» ya no mide nada en una
 * instalación aprovisionada —y antes tampoco medía lo que decía: entraba por
 * el fallback, que es justo lo que #34 señalaba—. Se lee de la base, como hace
 * `sin-confirmar.mjs`. Sin acceso a la base, o sin cuenta, se cae al entorno.
 */
const firmaDeWebhook = async () => {
  const fallback = {
    accountId: 1,
    secret: env.CHATWOOT_WEBHOOK_SECRET,
    provisioned: false,
  };

  try {
    const { stdout } = await enLaBase(
      `SELECT key, value #>> '{}' FROM core."keyValuePair" WHERE type = 'APPLICATION_VARIABLE' AND (key = 'chatwoot.accountId' OR key LIKE 'chatwoot.account.%.webhookSecret');`,
    );

    const valores = Object.fromEntries(
      stdout
        .split('\n')
        .map((linea) => linea.trim())
        .filter((linea) => linea.includes('|'))
        .map((linea) => {
          const separador = linea.indexOf('|');

          return [linea.slice(0, separador), linea.slice(separador + 1)];
        }),
    );

    const accountId = Number(valores['chatwoot.accountId']);
    const secret = valores[`chatwoot.account.${accountId}.webhookSecret`];

    if (Number.isFinite(accountId) && accountId > 0 && secret) {
      return { accountId, secret, provisioned: true };
    }
  } catch {
    // Sin docker a mano —o sin la base—: vale el entorno.
  }

  return fallback;
};

/** Manda un webhook sintético firmado como lo firma Chatwoot. */
const postSignedWebhook = async (payloadObject, secret) => {
  const payload = JSON.stringify(payloadObject);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`)
    .digest('hex');

  return json(`${TWENTY}/s/chatwoot/webhook`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Chatwoot-Timestamp': timestamp,
      'X-Chatwoot-Signature': `sha256=${signature}`,
    },
    body: payload,
  });
};

await test(
  'La ruta del webhook rechaza una firma inválida',
  'La verificación HMAC sigue activa. Si esto pasara, cualquiera podría inyectar conversaciones',
  async () => {
    const body = JSON.stringify({
      event: 'message_created',
      conversation: { id: 999999 },
      account: { id: 1 },
    });
    const { status, body: result } = await json(`${TWENTY}/s/chatwoot/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-Chatwoot-Timestamp': String(Math.floor(Date.now() / 1000)),
        'X-Chatwoot-Signature': 'sha256=invalida',
      },
      body,
    });

    assertRutaViva(status, '/s/chatwoot/webhook');
    assert(result?.ok === false, 'aceptó una firma inválida');

    return result.error;
  },
);

await test(
  'La firma se calcula sobre "<timestamp>.<body>", no sobre el cuerpo',
  'Es el formato de Chatwoot. Verificar solo el cuerpo aceptaría repeticiones de un webhook capturado',
  async () => {
    const { accountId, secret } = await firmaDeWebhook();
    assert(secret, 'falta el secreto del webhook: ni en el key-value ni en infra/.env');

    const body = JSON.stringify({
      event: 'message_created',
      conversation: { id: 999999 },
      account: { id: accountId },
    });
    const timestamp = String(Math.floor(Date.now() / 1000));

    // Firma del cuerpo a secas: debe rechazarse.
    const bodyOnly = createHmac('sha256', secret).update(body).digest('hex');
    const { status, body: wrong } = await json(`${TWENTY}/s/chatwoot/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-Chatwoot-Timestamp': timestamp,
        'X-Chatwoot-Signature': `sha256=${bodyOnly}`,
      },
      body,
    });

    assertRutaViva(status, '/s/chatwoot/webhook');
    assert(wrong?.ok === false, 'aceptó una firma calculada solo sobre el cuerpo');

    return 'exige timestamp + cuerpo';
  },
);

await test(
  'El receptor rechaza un evento bien firmado de otra cuenta',
  'Cada workspace es una cuenta de Chatwoot, y el receptor cruza `account.id` con la suya. Antes no lo hacía: un evento de otra cuenta firmado con el secreto del entorno se espejaba aquí como propio (#48). Es la puerta del escenario multi-workspace de #42',
  async () => {
    const firma = await firmaDeWebhook();

    if (!firma.provisioned) {
      return 'omitido: sin cuenta aprovisionada no hay contra qué cruzar';
    }

    const secret = env.CHATWOOT_WEBHOOK_SECRET;

    assert(secret, 'falta CHATWOOT_WEBHOOK_SECRET en infra/.env');

    // Una cuenta que no existe, firmada con el secreto del entorno: es
    // exactamente el camino del fallback, y tiene que cerrarse por la cuenta,
    // no por la firma.
    const { status, body } = await postSignedWebhook(
      {
        event: 'conversation_updated',
        account: { id: firma.accountId + 1000 },
        id: 999999,
        status: 'open',
        created_at: 1,
      },
      secret,
    );

    assertRutaViva(status, '/s/chatwoot/webhook');
    assert(body?.ok === false, 'espejó un evento de otra cuenta');

    // Sin secreto de respaldo en la app, el receptor corta antes del cruce y esto
    // no dice nada de él. Antes salía en verde igual, porque «sin secreto de
    // webhook para esta cuenta» también contiene «cuenta»; en CI pasaba así hasta
    // que el aprovisionamiento puso el secreto.
    if (/no webhook secret/.test(body?.error ?? '')) {
      return 'omitido: la app no tiene CHATWOOT_WEBHOOK_SECRET, así que el evento no llega al cruce de cuenta';
    }

    assert(
      /^the event is of Chatwoot account \d+ and this workspace is \d+$/.test(body?.error ?? ''),
      `rechazó por otro motivo: ${body?.error}`,
    );

    return body.error;
  },
);

// ── El contrato entre el SDK y la plataforma ───────────────────────────────
//
// Estos dos existen porque la app y la plataforma pueden ir en versiones
// distintas —y van: el tag twenty/v2.37.5 declara twenty-sdk 2.37.0— y lo que
// las une no lo comprueba nadie más.

await test(
  'Las tres consultas de kv que el SDK lleva congeladas siguen valiendo',
  'El código de twenty-sdk va INLINEADO en cada bundle, con estos documentos GraphQL escritos a mano dentro. No se regeneran al actualizar el servidor: si la plataforma renombra un campo o el enum, todas nuestras logic functions dejan de leer su configuración a la vez, y el fallo aparece en runtime, no al construir',
  async () => {
    // Sin credenciales a propósito. Un documento que ya no case con el esquema
    // se rechaza al validarlo ("Cannot query field…"), antes de mirar quién
    // llama; uno que sí case llega hasta el guard y muere en el token. O sea
    // que "solo falla la autenticación" es exactamente la prueba de que el
    // contrato sigue en pie, y no hace falta un token de app para saberlo.
    const documentos = {
      'kv.get':
        'query GetAppKeyValue($key: String!, $scope: AppKeyValueScope) { appKeyValue(key: $key, scope: $scope) { key value scope } }',
      'kv.set':
        'mutation SetAppKeyValue($input: SetAppKeyValueInput!) { setAppKeyValue(input: $input) { key value scope } }',
      'kv.delete':
        'mutation DeleteAppKeyValue($key: String!, $scope: AppKeyValueScope) { deleteAppKeyValue(key: $key, scope: $scope) }',
    };

    for (const [nombre, query] of Object.entries(documentos)) {
      const { body } = await json(`${TWENTY}/metadata`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          query,
          variables: {
            key: 'sonda-de-contrato',
            scope: 'WORKSPACE',
            input: { key: 'sonda-de-contrato', value: '1', scope: 'WORKSPACE' },
          },
        }),
      });

      const mensajes = (body?.errors ?? []).map((error) => error.message);
      const deEsquema = mensajes.filter(
        (mensaje) =>
          mensaje.includes('Cannot query field') ||
          mensaje.includes('Unknown type') ||
          mensaje.includes('Unknown argument') ||
          mensaje.includes('is not defined by operation'),
      );

      assert(
        deEsquema.length === 0,
        `${nombre} ya no case con el esquema del servidor: ${deEsquema.join(' · ')}`,
      );
    }

    return 'appKeyValue, setAppKeyValue y deleteAppKeyValue intactos';
  },
);

await test(
  'Las acciones de aviso y los barridos no tienen ruta HTTP',
  'Con una ruta con isAuthRequired bastaba tener sesión: cualquiera mandaba un WhatsApp o una plantilla a cualquier persona con teléfono, o lanzaba un barrido con graceDays 0 sobre todos los clientes, desde la consola del navegador (#218). Los workflows y los crons las llaman sin ruta. Se mira en la base y no llamando a la ruta: si siguiera viva, la llamada actuaría',
  async () => {
    const funciones = [
      'chat-notify-message',
      'chat-notify-template',
      'funnel-stale-leads',
      'funnel-churn',
      'sweep-subscriptions',
      'remind-commissions',
      'mark-reminder-sent',
    ];
    const { stdout } = await enLaBase(
      `SELECT name || '|' || COALESCE("httpRouteTriggerSettings"->>'path', '-') || '|' ||
              (("workflowActionTriggerSettings" IS NOT NULL) OR ("cronTriggerSettings" IS NOT NULL))::text
         FROM core."logicFunction"
        WHERE "deletedAt" IS NULL AND name IN (${funciones.map((nombre) => `'${nombre}'`).join(', ')});`,
    );

    const filas = new Map(
      stdout
        .split('\n')
        .map((linea) => linea.trim().split('|'))
        .filter((partes) => partes.length === 3)
        .map(([nombre, ruta, disparada]) => [nombre, { ruta, disparada }]),
    );

    for (const nombre of funciones) {
      const fila = filas.get(nombre);

      assert(fila, `${nombre} no está desplegada: la app no está sincronizada en este workspace`);
      assert(fila.ruta === '-', `${nombre} sigue con ruta HTTP (${fila.ruta})`);
      assert(fila.disparada === 'true', `${nombre} se quedó sin workflow ni cron que la llame`);
    }

    return `${funciones.length} funciones, ninguna con ruta`;
  },
);

await test(
  'Ningún workflow activo escribe a un cliente',
  'Desde el 2026-09-11 los pasos de aviso a clientes están quitados a propósito (CLAUDE.md): avisos de prueba llegaron a desconocidos. Un Reinstall con una bandeja o una plantilla elegida, o un workflow hecho a mano, los devolvería sin que nada lo dijera. Se mira en la base, en las versiones activas: pasos que llaman a chat-notify-* y pasos nativos que escriben fuera (correo y petición HTTP)',
  async () => {
    const { stdout: esquemas } = await enLaBase(
      `SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'workspace\\_%';`,
    );
    const fuera = [];
    let pasos = 0;

    for (const esquema of esquemas.split('\n').map((linea) => linea.trim()).filter(Boolean)) {
      const { stdout } = await enLaBase(
        `SELECT w.name || '|' || (paso->>'type') || '|' || COALESCE(f.name, '-')
           FROM "${esquema}"."workflowVersion" v
           JOIN "${esquema}".workflow w ON w.id = v."workflowId"
           CROSS JOIN LATERAL jsonb_array_elements(COALESCE(v.steps::jsonb, '[]'::jsonb)) AS paso
           LEFT JOIN core."logicFunction" f ON f.id::text = paso->'settings'->'input'->>'logicFunctionId'
          WHERE v."deletedAt" IS NULL AND w."deletedAt" IS NULL AND v.status = 'ACTIVE';`,
      );

      for (const linea of stdout.split('\n').map((texto) => texto.trim()).filter(Boolean)) {
        const [workflow, tipo, funcion] = linea.split('|');

        pasos += 1;
        if (funcion.startsWith('chat-notify') || tipo === 'SEND_EMAIL' || tipo === 'HTTP_REQUEST') {
          fuera.push(`${workflow}: ${tipo === 'LOGIC_FUNCTION' ? funcion : tipo}`);
        }
      }
    }

    assert(pasos > 0, 'ningún paso activo: la consulta no lee lo que debería');
    assert(fuera.length === 0, `pasos que escriben fuera: ${fuera.join(' · ')}`);

    return `${pasos} pasos activos, ninguno escribe a un cliente`;
  },
);

await test(
  'Ningún workflow que solo avisa corre sin poder avisar',
  '«Trial ending» corría cada cinco minutos sin nada que mandar, y «Trial started» con cada pago: sus pasos de aviso se quitaron a propósito y los workflows siguieron, en verde y en vacío (#242). El catálogo ya no los crea sin una bandeja o una plantilla; aquí se mira que no quede ninguno activo sin un paso de aviso. Con los avisos quitados, eso es que no quede ninguno activo: en producción, los borra el dueño. Se mira en la base',
  async () => {
    const soloAvisan = ['Trial ending', 'Trial started', 'Trial ended', 'Welcome new customer'].map((nombre) => `Subscriptions · ${nombre}`);
    const { stdout: esquemas } = await enLaBase(
      `SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'workspace\\_%';`,
    );
    const mudos = [];

    for (const esquema of esquemas.split('\n').map((linea) => linea.trim()).filter(Boolean)) {
      const { stdout } = await enLaBase(
        `SELECT w.name || '|' || COUNT(f.id)
           FROM "${esquema}".workflow w
           JOIN "${esquema}"."workflowVersion" v ON v."workflowId" = w.id AND v."deletedAt" IS NULL AND v.status = 'ACTIVE'
           LEFT JOIN LATERAL jsonb_array_elements(COALESCE(v.steps::jsonb, '[]'::jsonb)) AS paso ON true
           LEFT JOIN core."logicFunction" f ON f.id::text = paso->'settings'->'input'->>'logicFunctionId' AND f.name LIKE 'chat-notify%'
          WHERE w."deletedAt" IS NULL AND w.name IN (${soloAvisan.map((nombre) => `'${nombre}'`).join(', ')})
          GROUP BY w.name;`,
      );

      for (const linea of stdout.split('\n').map((texto) => texto.trim()).filter(Boolean)) {
        const [workflow, avisos] = linea.split('|');

        if (Number(avisos) === 0) mudos.push(workflow);
      }
    }

    assert(mudos.length === 0, `activos sin nada que mandar: ${mudos.join(' · ')}`);

    return 'ninguno activo sin un paso de aviso';
  },
);

await test(
  'Una venta sin comisión se ve y se recupera a nombre de quien vendió',
  'La comisión que no se podía registrar solo dejaba un paso rojo dentro de una ejecución verde, y relanzarla por su ruta se la daba a quien relanzaba (#226). Ahora el pago guarda el motivo (el Agent lo lee y no lo cambia), la comisión no tiene ruta y poner «Registrado por» la decide otra vez. Pagar al equipo tiene su ruta desde #227 —el formulario del dueño, en lugar del workflow manual, que ya no existe— y decide con los permisos de quien llama: lo mira «Pagar al equipo sin una persona detrás se rechaza». Se mira en la base, sin crear pagos',
  async () => {
    const { stdout: funciones } = await enLaBase(
      `SELECT name || '|' || COALESCE("httpRouteTriggerSettings"->>'path', '-') || '|' ||
              COALESCE("databaseEventTriggerSettings"->>'updatedFields', '-')
         FROM core."logicFunction"
        WHERE "deletedAt" IS NULL AND name IN ('accrue-commission', 'commission-follow-method', 'pay-team', 'pay-team-commissions');`,
    );
    const porNombre = new Map(
      funciones
        .split('\n')
        .map((linea) => linea.trim().split('|'))
        .filter((partes) => partes.length === 3)
        .map(([nombre, ruta, campos]) => [nombre, { ruta, campos }]),
    );
    const comision = porNombre.get('accrue-commission');
    const seguir = porNombre.get('commission-follow-method');
    const pagar = porNombre.get('pay-team');

    assert(comision && seguir && pagar, 'la app no está sincronizada en este workspace');
    assert(comision.ruta === '-', `accrue-commission sigue con ruta HTTP (${comision.ruta}): relanzarla le da la venta a quien la llama`);
    assert(pagar.ruta === '/subscriptions/pay-team', `pay-team no tiene la ruta del formulario (${pagar.ruta})`);
    assert(!porNombre.has('pay-team-commissions'), 'sigue la función del workflow manual de pagar al equipo (#227)');
    assert(seguir.campos.includes('"employeeId"'), `commission-follow-method no mira «Registrado por» (${seguir.campos})`);

    const { stdout: permiso } = await enLaBase(
      `SELECT r.label || '|' || fp."canReadFieldValue" || '|' || fp."canUpdateFieldValue"
         FROM core."fieldPermission" fp
         JOIN core.role r ON r.id = fp."roleId"
         JOIN core."fieldMetadata" f ON f.id = fp."fieldMetadataId"
        WHERE f.name = 'commissionIssue' AND r.label = 'Agent';`,
    );

    assert(permiso.trim() !== '', 'el pago no tiene «Problema de comisión», o el Agent no tiene permiso sobre él');
    assert(permiso.trim() === 'Agent|true|false', `el Agent debería leerlo y no cambiarlo (${permiso.trim()})`);

    return 'motivo en el pago, comisión sin ruta, pago al equipo solo por su formulario y «Registrado por» vigilado';
  },
);

await test(
  'Un reembolso anula la comisión pendiente',
  'Pasar un pago a REFUNDED no cambiaba nada más: su comisión PENDING entraba en el siguiente pago al equipo (#195). settle-refund tiene que escuchar el cambio de estado del pago, y sin ruta. Se mira en la base, sin reembolsar nada',
  async () => {
    const { stdout } = await enLaBase(
      `SELECT COALESCE("databaseEventTriggerSettings"->>'eventName', '-') || '|' ||
              COALESCE("databaseEventTriggerSettings"->>'updatedFields', '-') || '|' ||
              COALESCE("httpRouteTriggerSettings"->>'path', '-')
         FROM core."logicFunction"
        WHERE "deletedAt" IS NULL AND name = 'settle-refund';`,
    );
    const [evento, campos, ruta] = stdout.trim().split('|');

    assert(stdout.trim() !== '', 'settle-refund no está desplegada: la app no está sincronizada en este workspace');
    assert(evento === 'payment.updated' && campos.includes('"status"'), `settle-refund no escucha el estado del pago (${stdout.trim()})`);
    assert(ruta === '-', `settle-refund tiene ruta HTTP (${ruta})`);

    return 'escucha payment.updated [status], sin ruta';
  },
);

await test(
  'Un cambio de etapa cierra las tareas de la app sobre la etapa que se dejó',
  'El lead cotizado seguía con su «Follow up» automático al lado del que escribió el agente, y el cliente que pagaba, con su «Win back» abierto (#229). sync-person-stage las cierra con cada cambio de etapa: tiene que escuchar person.updated [customerStatus], y sin ruta. Si el disparador cambiara —`person.upserted` nunca corre en 2.41—, dejarían de cerrarse sin un solo error. Se mira en la base, sin mover a nadie',
  async () => {
    const { stdout } = await enLaBase(
      `SELECT COALESCE("databaseEventTriggerSettings"->>'eventName', '-') || '|' ||
              COALESCE("databaseEventTriggerSettings"->>'updatedFields', '-') || '|' ||
              COALESCE("httpRouteTriggerSettings"->>'path', '-')
         FROM core."logicFunction"
        WHERE "deletedAt" IS NULL AND name = 'sync-person-stage';`,
    );
    const [evento, campos, ruta] = stdout.trim().split('|');

    assert(stdout.trim() !== '', 'sync-person-stage no está desplegada: la app no está sincronizada en este workspace');
    assert(evento === 'person.updated' && campos.includes('"customerStatus"'), `sync-person-stage no escucha el cambio de etapa (${stdout.trim()})`);
    assert(ruta === '-', `sync-person-stage tiene ruta HTTP (${ruta})`);

    return 'escucha person.updated [customerStatus], sin ruta';
  },
);

await test(
  'Un pago que llega ya aplicado recibe su neto',
  'Un pago importado con appliedAt no recibe ninguna actualización que sync-payment-net mire, y se quedaba sin comisión ni neto: las sumas del dueño no cuadraban (#230). sync-payment-net-on-create lo calcula al nacer. Se mira en la base, sin crear pagos',
  async () => {
    const { stdout } = await enLaBase(
      `SELECT COALESCE("databaseEventTriggerSettings"->>'eventName', '-')
         FROM core."logicFunction"
        WHERE "deletedAt" IS NULL AND name = 'sync-payment-net-on-create';`,
    );

    assert(stdout.trim() !== '', 'sync-payment-net-on-create no está desplegada: la app no está sincronizada en este workspace');
    assert(stdout.trim() === 'payment.created', `sync-payment-net-on-create no escucha payment.created (${stdout.trim()})`);

    return 'escucha payment.created';
  },
);

await test(
  'La registración de la app pertenece al workspace desde el que sincronizamos',
  'Desde v2.37.5 `syncApplication` exige que ownerWorkspaceId sea el del workspace (findOwnedApplicationRegistrationOrThrow). Si la registración quedara sin dueño —como están las preinstaladas de npm—, `yarn twenty apply` empezaría a fallar con FORBIDDEN y no habría forma de sincronizar la app',
  async () => {
    const { stdout } = await enLaBase(
      `SELECT COALESCE(r."workspaceId"::text, 'sin-dueño') FROM core."applicationRegistration" r WHERE r."sourceType" = 'local';`,
    );

    const duenos = stdout
      .split('\n')
      .map((linea) => linea.trim())
      .filter((linea) => linea !== '');

    assert(duenos.length > 0, 'no hay ninguna registración local: la app no está sincronizada');
    assert(
      !duenos.includes('sin-dueño'),
      'hay una registración local sin workspace dueño. Reclamala antes de subir de versión, o el apply dejará de funcionar',
    );

    const { stdout: workspaces } = await enLaBase('SELECT id::text FROM core.workspace;');
    const conocidos = workspaces.split('\n').map((linea) => linea.trim());

    for (const dueno of duenos) {
      assert(
        conocidos.includes(dueno),
        `la registración apunta a un workspace que no existe (${dueno})`,
      );
    }

    return `${duenos.length} registración(es) local(es), todas con dueño`;
  },
);

if (TWENTY_KEY) {
  /**
   * La primera conversación del espejo que cumple lo que pide la sonda.
   *
   * `?limit=1` cogía la que REST devolviera primero, y si esa no tenía id de
   * Chatwoot la sonda se omitía aunque hubiera otras once que sí valían. Es el
   * mismo fallo que ya se arregló en `aliveConversation`, que no llegó a estas.
   */
  const conversacionEspejada = async (cumple) => {
    const { body } = await json(`${TWENTY}/rest/chatConversations?limit=20`, {
      headers: { Authorization: `Bearer ${TWENTY_KEY}` },
    });

    return (body?.data?.chatConversations ?? []).find(cumple) ?? null;
  };

  await test(
    'El objeto espejo existe y es legible por REST',
    'La app está instalada y sus objetos sincronizados',
    async () => {
      const { status, body } = await json(
        `${TWENTY}/rest/chatConversations?limit=1`,
        { headers: { Authorization: `Bearer ${TWENTY_KEY}` } },
      );
      assert(status === 200, `esperaba 200, llegó ${status}`);
      assert(body?.data?.chatConversations !== undefined, 'no devolvió chatConversations');

      return `${body.data.chatConversations.length} conversación(es)`;
    },
  );

  await test(
    'manage-inbox no deja borrar un canal sin el permiso de Aplicaciones',
    'Una API key no es un miembro del workspace, así que no puede tener el permiso de Aplicaciones, y sin él no se tocan canales. Antes solo `ssoLink` lo comprobaba y `deleteInbox` pasaba con tener sesión: cualquiera con una clave podía borrar un inbox y, con él, todas sus conversaciones en Chatwoot (#41)',
    async () => {
      // El id es inventado a propósito: si la puerta estuviera abierta, esta
      // sonda no puede ser la que borre un canal de verdad. Con un id que no
      // existe, un guard roto daría un 404 de Chatwoot, y eso también se
      // distingue abajo: el rechazo tiene que ser por permiso, no por otra cosa.
      const { status, body } = await json(`${TWENTY}/s/chatwoot/manage-inbox`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${TWENTY_KEY}`,
        },
        body: JSON.stringify({ operation: 'deleteInbox', inboxId: 999999999 }),
      });

      assertRutaViva(status, '/s/chatwoot/manage-inbox');
      assert(body?.ok === false, 'aceptó borrar un canal sin permiso');
      assert(
        // Por su código: el texto está en inglés desde #194, y la página lo dice en el idioma de quien mira.
        body?.code === 'ADMIN_ONLY',
        `rechazó, pero por otro motivo: ${JSON.stringify(body).slice(0, 160)}`,
      );

      return 'rechaza por permiso antes de mirar la cuenta';
    },
  );

  await test(
    'manage-inbox no deja listar los canales sin el permiso de Aplicaciones',
    'listInboxes pasaba con tener sesión y devolvía la respuesta entera de Chatwoot, que al token compartido le trae los secretos de cada canal: el auth_token de Twilio, las contraseñas de correo, el provider_config de WhatsApp Cloud (#217). Ahora pide el mismo permiso que borrar o crear, y lo que devuelve pasa por una lista blanca',
    async () => {
      const { status, body } = await json(`${TWENTY}/s/chatwoot/manage-inbox`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${TWENTY_KEY}`,
        },
        body: JSON.stringify({ operation: 'listInboxes' }),
      });

      assertRutaViva(status, '/s/chatwoot/manage-inbox');
      assert(body?.ok === false, 'listó los canales sin permiso');
      assert(
        // Por su código: el texto está en inglés desde #194, y la página lo dice en el idioma de quien mira.
        body?.code === 'ADMIN_ONLY',
        `rechazó, pero por otro motivo: ${JSON.stringify(body).slice(0, 160)}`,
      );
      assert(body?.data === undefined, 'el rechazo trae datos');

      return 'rechaza por permiso, sin datos';
    },
  );

  await test(
    'crear etiquetas del chat pide el permiso de Aplicaciones',
    'El Inicio del admin crea en Chatwoot las etiquetas del embudo y de las plataformas que faltan (#282), con el token compartido, que es administrador. Una API key no es un miembro, así que no puede tener el permiso: tiene que rechazarse antes de tocar Chatwoot. El título de la prueba no puede quedar creado',
    async () => {
      const titulo = 'sonda-282-no-debe-existir';
      const { status, body } = await json(`${TWENTY}/s/chat/create-labels`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${TWENTY_KEY}`,
        },
        body: JSON.stringify({ labels: [{ title: titulo, description: 'sonda de contrato' }] }),
      });

      assertRutaViva(status, '/s/chat/create-labels');
      assert(body?.ok === false, 'creó etiquetas sin permiso');
      assert(body?.code === 'ADMIN_ONLY', `rechazó, pero por otro motivo: ${JSON.stringify(body).slice(0, 160)}`);

      return 'rechaza por permiso, sin tocar Chatwoot';
    },
  );

  await test(
    'noteTarget enlaza por relación morph',
    'El campo es targetOpportunityId. Si volviera a ser opportunityId, la acción de crear oportunidad fallaría',
    async () => {
      const { body } = await json(`${TWENTY}/graphql`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` },
        body: JSON.stringify({
          query: '{ __type(name:"NoteTargetCreateInput"){ inputFields { name } } }',
        }),
      });
      const fields = (body?.data?.__type?.inputFields ?? []).map((f) => f.name);
      assert(
        fields.includes('targetOpportunityId'),
        `no existe targetOpportunityId; campos: ${fields.join(', ')}`,
      );

      return 'targetOpportunityId presente';
    },
  );

  // ── suposiciones del latido por agregados (fase 1 de latencia) ────────────

  const gql = async (query) =>
    json(`${TWENTY}/graphql`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: `Bearer ${TWENTY_KEY}`,
      },
      body: JSON.stringify({ query }),
    });

  const pulseOf = async (filter = '{}') => {
    const { body } = await gql(`{
      chatConversations(filter: ${filter}) {
        totalCount
        maxUpdatedAt
        maxLastMessageAt
        sumUnreadCount
      }
    }`);

    return body?.data?.chatConversations ?? null;
  };

  await test(
    'La conexión sirve agregados sin traer filas',
    'El latido de la bandeja pide totalCount/maxUpdatedAt/sumUnreadCount en una sola operación con dos campos raíz. Si el servidor dejara de servirlos, la bandeja volvería a pedir páginas enteras cada segundo',
    async () => {
      const startedAt = Date.now();
      const { status, body } = await gql(`{
        chatConversations(filter: {}) {
          totalCount
          maxUpdatedAt
          maxLastMessageAt
          sumUnreadCount
        }
        chatMessages(filter: {}) {
          totalCount
          maxUpdatedAt
          maxChatwootMessageId
        }
      }`);
      const elapsed = Date.now() - startedAt;

      assert(status === 200, `esperaba 200, llegó ${status}`);
      assert(!body?.errors, `GraphQL devolvió errores: ${JSON.stringify(body?.errors)}`);

      const list = body?.data?.chatConversations;
      const thread = body?.data?.chatMessages;

      assert(list && thread, 'faltó uno de los dos campos raíz');
      assert(
        typeof list.totalCount === 'number',
        `totalCount no es un número: ${JSON.stringify(list.totalCount)}`,
      );

      // El número que importa no es el verde: es el tiempo. Un MAX(updatedAt)
      // sin índice es un recorrido de tabla, y a un latido por segundo eso se
      // nota. Si esto sube de ~200 ms, hay que bajar la cadencia o poner índice.
      return `${elapsed} ms · ${list.totalCount} conversaciones, ${thread.totalCount} mensajes`;
    },
  );

  await test(
    'El agregado se mueve cuando el dato cambia de verdad',
    'Es la mitad obvia del latido: sin esto, la bandeja no se enteraría de nada',
    async () => {
      const { body } = await json(`${TWENTY}/rest/chatConversations?limit=1`, {
        headers: { Authorization: `Bearer ${TWENTY_KEY}` },
      });
      const row = body?.data?.chatConversations?.[0];

      if (!row) return 'omitido: no hay ninguna conversación espejada';

      const before = await pulseOf();
      const restore = row.title ?? null;

      const patch = async (title) =>
        json(`${TWENTY}/rest/chatConversations/${row.id}`, {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            Authorization: `Bearer ${TWENTY_KEY}`,
          },
          body: JSON.stringify({ title }),
        });

      await patch(`SONDA DE LATIDO ${Date.now()}`);

      const after = await pulseOf();

      await patch(restore);

      assert(
        after?.maxUpdatedAt !== before?.maxUpdatedAt,
        `maxUpdatedAt no se movió: ${before?.maxUpdatedAt} → ${after?.maxUpdatedAt}`,
      );

      return `${before?.maxUpdatedAt} → ${after?.maxUpdatedAt}`;
    },
  );

  await test(
    'Y NO se mueve cuando el webhook no cambia nada',
    'Es la mitad que se salta todo el mundo. La garantiza `onlyChanged`, que compara antes de escribir; sin ella el latido dispararía una relectura completa por cada webhook repetido y la fase entera saldría más cara que el poll de cinco segundos',
    async () => {
      const { accountId, secret } = await firmaDeWebhook();

      assert(secret, 'falta el secreto del webhook: ni en el key-value ni en infra/.env');

      const row = await conversacionEspejada((fila) => !!fila.chatwootConversationId);

      if (!row) {
        return 'omitido: no hay ninguna conversación espejada con id de Chatwoot';
      }

      // El payload repite los valores que la fila **ya tiene**. `created_at`
      // se manda con el valor actual por costumbre y ya no hace falta: desde
      // #43 un evento de conversación no escribe `lastMessageAt`, que era lo
      // que hacía que esta sonda pudiera salir roja por un motivo ajeno a lo
      // que mide. Se deja porque un payload real lo trae, y porque si alguien
      // vuelve a escribirlo desde aquí, esta sonda es la que lo va a ver.
      const payload = JSON.stringify({
        event: 'conversation_updated',
        account: { id: accountId },
        id: row.chatwootConversationId,
        created_at: row.lastMessageAt,
        status: row.status,
        priority: row.priority ? row.priority.toLowerCase() : null,
      });

      const send = async () => {
        const timestamp = String(Math.floor(Date.now() / 1000));
        const signature = createHmac('sha256', secret)
          .update(`${timestamp}.${payload}`)
          .digest('hex');

        return json(`${TWENTY}/s/chatwoot/webhook`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'X-Chatwoot-Timestamp': timestamp,
            'X-Chatwoot-Signature': `sha256=${signature}`,
          },
          body: payload,
        });
      };

      // El primero puede mover algo si la fila estaba desalineada; el que mide
      // es el segundo, que es idéntico al primero.
      await send();

      const before = await pulseOf();

      await send();

      const after = await pulseOf();

      assert(
        after?.maxUpdatedAt === before?.maxUpdatedAt,
        `un webhook idéntico movió maxUpdatedAt: ${before?.maxUpdatedAt} → ${after?.maxUpdatedAt}`,
      );

      return `estable en ${after?.maxUpdatedAt}`;
    },
  );

  await test(
    'Un evento de conversación NO retrocede lastMessageAt',
    'En un evento de conversación `created_at` es la fecha de creación de la conversación, no la de ningún mensaje. Escribirla como `lastMessageAt` mandaba la fila al fondo de la lista al asignar o resolver (#43). Solo el mensaje que de verdad es el último puede mover esa fecha',
    async () => {
      const { accountId, secret } = await firmaDeWebhook();

      assert(secret, 'falta el secreto del webhook: ni en el key-value ni en infra/.env');

      const row = await conversacionEspejada(
        (fila) => !!fila.chatwootConversationId && !!fila.lastMessageAt,
      );

      if (!row) {
        return 'omitido: no hay conversación espejada con fecha de último mensaje';
      }

      // Se cambia la prioridad para forzar una escritura de verdad —si el evento
      // no cambiara nada, `onlyChanged` no escribiría y la sonda no mediría
      // nada— y se manda un `created_at` de 2001, que es lo que hacía retroceder
      // la fila.
      const otraPrioridad = row.priority === 'LOW' ? 'high' : 'low';

      const send = async (priority) => {
        const payload = JSON.stringify({
          event: 'conversation_updated',
          account: { id: accountId },
          id: row.chatwootConversationId,
          created_at: 1000000000,
          status: row.status,
          priority,
        });
        const timestamp = String(Math.floor(Date.now() / 1000));
        const signature = createHmac('sha256', secret)
          .update(`${timestamp}.${payload}`)
          .digest('hex');

        return json(`${TWENTY}/s/chatwoot/webhook`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'X-Chatwoot-Timestamp': timestamp,
            'X-Chatwoot-Signature': `sha256=${signature}`,
          },
          body: payload,
        });
      };

      await send(otraPrioridad);

      const { body: despues } = await json(
        `${TWENTY}/rest/chatConversations/${row.id}`,
        { headers: { Authorization: `Bearer ${TWENTY_KEY}` } },
      );
      const fila = despues?.data?.chatConversation;

      // Se restaura antes de afirmar nada, para no dejar la prioridad cambiada
      // si la comprobación falla.
      await send(row.priority ? row.priority.toLowerCase() : null);

      assert(fila, 'no se pudo releer la conversación');
      assert(
        fila.priority === otraPrioridad.toUpperCase(),
        `el evento no escribió (prioridad ${fila.priority}); la sonda no midió nada`,
      );
      assert(
        Date.parse(fila.lastMessageAt) === Date.parse(row.lastMessageAt),
        `lastMessageAt retrocedió: ${row.lastMessageAt} → ${fila.lastMessageAt}`,
      );

      return `estable en ${row.lastMessageAt}`;
    },
  );

  // ── el espejo no duplica: ni por borrado en suave ni por carrera ───────────

  await test(
    'Un filtro sin deletedAt NO devuelve las filas borradas en suave',
    'Es la suposición debajo de #29: Twenty esconde lo borrado salvo que el filtro mencione `deletedAt`. El espejo busca incluyéndolas a propósito; si Twenty cambiara esto, la búsqueda vería lo borrado sin pedirlo y el `or` redundante dejaría de serlo',
    async () => {
      const { body: borradas } = await json(
        `${TWENTY}/rest/chatConversations?limit=50&filter=deletedAt[is]:NOT_NULL`,
        { headers: { Authorization: `Bearer ${TWENTY_KEY}` } },
      );
      const ids = (borradas?.data?.chatConversations ?? []).map((row) => row.id);

      if (ids.length === 0) return 'omitido: no hay conversaciones borradas en suave';

      const { body: visibles } = await json(`${TWENTY}/rest/chatConversations?limit=200`, {
        headers: { Authorization: `Bearer ${TWENTY_KEY}` },
      });
      const coladas = (visibles?.data?.chatConversations ?? [])
        .map((row) => row.id)
        .filter((id) => ids.includes(id));

      assert(coladas.length === 0, `${coladas.length} borrada(s) aparecen sin pedirlas`);

      return `${ids.length} borrada(s), ninguna visible sin pedirla`;
    },
  );

  await test(
    'Las claves de Chatwoot llevan índice único en Postgres',
    'Es el cerrojo de #44: sin él, dos webhooks casi simultáneos crean la misma conversación dos veces. `apply` puede salir en verde sin hacer nada, así que se mira la base y no el manifiesto',
    async () => {
      const { stdout } = await enLaBase(
        `SELECT tablename || '.' || (regexp_match(indexdef, '\\("([A-Za-z]+)"\\)'))[1] FROM pg_indexes WHERE schemaname LIKE 'workspace_%' AND indexdef LIKE 'CREATE UNIQUE INDEX%' AND indexdef LIKE '%chatwoot%Id%' ORDER BY 1;`,
      );

      const indices = stdout
        .split('\n')
        .map((linea) => linea.trim())
        .filter((linea) => linea !== '');

      const esperados = [
        '_chatAttachment.chatwootAttachmentId',
        '_chatContact.chatwootContactId',
        '_chatConversation.chatwootConversationId',
        '_chatInbox.chatwootInboxId',
        '_chatLabel.chatwootLabelId',
        '_chatMessage.chatwootMessageId',
        '_chatTeam.chatwootTeamId',
      ];
      const faltan = esperados.filter((esperado) => !indices.includes(esperado));

      assert(faltan.length === 0, `sin índice único: ${faltan.join(', ')}`);

      return `${esperados.length} índices únicos en la base`;
    },
  );

  await test(
    'Las rutas /s/… siguen sin fecha de corte en el servidor',
    'Twenty v2.39.1 trata /s/ como ruta legacy: con LOGIC_FUNCTION_LEGACY_ROUTE_CUTOFF puesta, rechaza ahí toda logic function creada después de esa fecha con «This endpoint has moved». Las treinta rutas de la app y el webhook registrado en Chatwoot van por /s/, así que el día que upstream fije la fecha esto tiene que salir en rojo antes de que lo note un cliente (#42)',
    async () => {
      const { status: cutoff } = await inServer(
        'printenv LOGIC_FUNCTION_LEGACY_ROUTE_CUTOFF || true',
      );

      if (cutoff === '') {
        return 'sin LOGIC_FUNCTION_LEGACY_ROUTE_CUTOFF en el entorno del servidor: /s/ sirve todas las rutas';
      }

      const { stdout } = await enLaBase(
        `SELECT count(*) FROM core."logicFunction" WHERE "createdAt" > '${cutoff.replace(/'/g, "''")}'::timestamptz;`,
      );
      const posteriores = Number(stdout.trim());

      assert(
        posteriores === 0,
        `fecha de corte ${cutoff} y ${posteriores} logic function(s) creadas después: sus rutas /s/ ya no se sirven`,
      );

      return `fecha de corte ${cutoff}, ninguna función posterior a ella`;
    },
  );

  await test(
    'Una conversación de WhatsApp por Twilio se lee como WhatsApp, no como SMS',
    'Channel::TwilioSms sirve SMS y WhatsApp y el webhook no trae `medium`, así que el espejo guarda el crudo y es la bandeja reconciliada la que sabe cuál es. La interfaz lee el canal por la relación chatInbox (#31): si la relación no está poblada, o GraphQL dejara de servirla anidada, volvería a leerse SMS y a apagarse Enviar a los 320 caracteres',
    async () => {
      const { body } = await json(`${TWENTY}/graphql`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` },
        body: JSON.stringify({
          query:
            '{ chatConversations(filter: { channel: { eq: "Channel::TwilioSms" } }, first: 20) { edges { node { displayId chatInbox { name channelType } } } } }',
        }),
      });

      assert(!body?.errors, `GraphQL: ${JSON.stringify(body?.errors)?.slice(0, 200)}`);

      const rows = (body?.data?.chatConversations?.edges ?? []).map((edge) => edge.node);

      if (rows.length === 0) return 'no hay conversaciones por Twilio en el espejo: no se puede medir';

      const sinBandeja = rows.filter((row) => !row.chatInbox);

      assert(
        sinBandeja.length === 0,
        `${sinBandeja.length} conversación(es) Twilio sin bandeja enlazada: #${sinBandeja.map((row) => row.displayId).join(', #')}`,
      );

      const raras = rows.filter((row) => !['WHATSAPP', 'SMS'].includes(row.chatInbox.channelType));

      assert(
        raras.length === 0,
        `bandeja Twilio con canal ${raras.map((row) => row.chatInbox.channelType).join(', ')}`,
      );

      const whatsapp = rows.filter((row) => row.chatInbox.channelType === 'WHATSAPP');

      return `${rows.length} conversación(es) Twilio, ${whatsapp.length} resuelta(s) a WhatsApp por su bandeja`;
    },
  );

  // ── el estado de entrega viene por REST, no por webhook ──────────────────

  const pedirMensajes = async (conversationId, extra = {}) => {
    const { body } = await json(`${TWENTY}/s/chat/list-messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: `Bearer ${TWENTY_KEY}`,
      },
      body: JSON.stringify({ conversationId, ...extra }),
    });

    return body;
  };

  /**
   * Una conversación del espejo que **sigue existiendo en Chatwoot**.
   *
   * Antes se cogía la primera que devolviera `limit=1`, y en la instancia local
   * esa es una que Chatwoot ya no tiene (#33): tres sondas salían «omitidas» y
   * la de adjuntos salía roja por un 404 que no medía lo que decía medir. Se
   * pregunta a Chatwoot por cada candidata hasta dar con una viva. `null` si no
   * hay ninguna, y entonces las sondas que la necesitan se omiten con motivo.
   */
  let conversacionViva;

  const aliveConversation = async () => {
    if (conversacionViva !== undefined) return conversacionViva;

    const { body } = await json(`${TWENTY}/rest/chatConversations?limit=20`, {
      headers: { Authorization: `Bearer ${TWENTY_KEY}` },
    });

    conversacionViva = null;

    for (const row of body?.data?.chatConversations ?? []) {
      if (!row.chatwootConversationId) continue;

      const respuesta = await pedirMensajes(row.chatwootConversationId);

      if (respuesta?.ok !== false && Array.isArray(respuesta?.data?.payload)) {
        conversacionViva = row;
        break;
      }
    }

    return conversacionViva;
  };

  // Solo leen. Sacan la conversación del propio espejo, así que no necesitan
  // que nadie les pase un id.
  const listMessages = async (extra = {}) => {
    const row = await aliveConversation();

    if (!row) return null;

    const body = await pedirMensajes(row.chatwootConversationId, extra);

    return body?.data?.payload ?? null;
  };

  await test(
    'El endpoint REST de mensajes devuelve `status`',
    'Es la afirmación central del estado de entrega: `status` NO está entre las trece claves de Message#webhook_data, pero sí en el jbuilder de la API. Si dejara de venir, no habría forma de saber si un mensaje llegó al cliente',
    async () => {
      const messages = await listMessages();

      if (!messages) return 'omitido: no hay conversación espejada con id de Chatwoot';
      if (messages.length === 0) return 'omitido: la conversación no tiene mensajes';

      const valid = ['sent', 'delivered', 'read', 'failed'];
      const bad = messages.filter((message) => !valid.includes(message.status));

      assert(
        bad.length === 0,
        `${bad.length} mensaje(s) con status inesperado: ${JSON.stringify(
          bad.slice(0, 3).map((message) => message.status),
        )}`,
      );

      const seen = [...new Set(messages.map((message) => message.status))];

      return `${messages.length} mensajes, estados vistos: ${seen.join(', ')}`;
    },
  );

  await test(
    'Chatwoot ignora `limit` y tapa en 20 sin cursores',
    'Los topes de MessageFinder están fijos en el código y no hay parámetro para cambiarlos. Antes mandábamos ?limit=50 y Chatwoot lo tiraba, así que la herramienta le prometía a la IA una página que no recibía',
    async () => {
      const messages = await listMessages();

      if (!messages) return 'omitido: no hay conversación espejada con id de Chatwoot';

      // El número EXACTO, no solo el techo.
      //
      // Antes esto era `<= 20`, y solo cazaba que el tope subiera. Bajar es la
      // dirección peligrosa: el relleno del espejo recorre los mensajes hacia
      // atrás y para cuando una página viene incompleta, así que un tope menor
      // le haría cortar antes de tiempo y dejar mensajes sin reponer **sin
      // decir nada**. Ver `CHATWOOT_MESSAGE_PAGE_SIZE` en handlers/chatwoot/backfill.ts.
      //
      // Solo se puede exigir cuando hay de sobra: con menos de veintiuno, una
      // página corta significa «no hay más», no un tope distinto.
      if (messages.length < 20) {
        return `${messages.length} mensajes: la conversación no llega al tope, no se puede medir`;
      }

      assert(
        messages.length === 20,
        `devolvió ${messages.length}, esperaba exactamente 20`,
      );

      return `${messages.length} mensajes (tope exacto de 20)`;
    },
  );

  await test(
    '`after` + `before` acotan a un mensaje concreto',
    'Es lo que permite pedir SOLO el mensaje del que avisa un webhook, en vez de la ventana entera. Sin esto, una ráfaga de «marcado como leído» traería veinte mensajes por cada uno de los cincuenta avisos',
    async () => {
      const messages = await listMessages();

      if (!messages || messages.length === 0) {
        return 'omitido: no hay mensajes que acotar';
      }

      const target = messages[messages.length - 1];
      const ranged = await listMessages({
        after: target.id - 1,
        before: target.id + 1,
      });

      assert(Array.isArray(ranged), 'el rango no devolvió una lista');
      assert(
        ranged.length <= 2,
        `el rango devolvió ${ranged.length} mensajes, esperaba 2 como mucho`,
      );
      assert(
        ranged.some((message) => message.id === target.id),
        `el rango no incluyó el mensaje ${target.id}`,
      );

      return `id ${target.id} acotado a ${ranged.length} mensaje(s)`;
    },
  );

  await test(
    'Un `message_updated` sin cambios dispara la lectura del estado, y converge',
    'Es el mecanismo entero del estado de entrega: el webhook avisa de que algo cambió pero no dice qué, así que la señal es indirecta —un evento que no cambia nada de lo espejado es casi siempre un cambio de estado—. Si `mirrorMessage` escribiera de más, la señal sería ruido y saldríamos a Chatwoot en cada webhook. Y si la escritura no convergiera, escribiríamos en cada pasada para siempre',
    async () => {
      // Se elige la conversación a partir del mensaje y no al revés: hace falta
      // una que tenga un **saliente** espejado, porque en un entrante el camino
      // sale antes por diseño y la sonda no probaría la escritura.
      const [{ body: mirrored }, { body: rows }] = await Promise.all([
        json(`${TWENTY}/rest/chatMessages?limit=200`, {
          headers: { Authorization: `Bearer ${TWENTY_KEY}` },
        }),
        json(`${TWENTY}/rest/chatConversations?limit=200`, {
          headers: { Authorization: `Bearer ${TWENTY_KEY}` },
        }),
      ]);

      const byId = new Map(
        (rows?.data?.chatConversations ?? [])
          .filter((entry) => entry.chatwootConversationId)
          .map((entry) => [entry.id, entry]),
      );

      const message = (mirrored?.data?.chatMessages ?? [])
        .filter(
          (entry) =>
            entry.chatwootMessageId > 0 &&
            byId.has(entry.chatConversationId) &&
            ['OUTGOING', 'TEMPLATE'].includes(entry.messageType),
        )
        .sort((left, right) => right.chatwootMessageId - left.chatwootMessageId)[0];

      if (!message) return 'omitido: no hay ningún saliente espejado';

      const row = byId.get(message.chatConversationId);

      const { accountId, secret } = await firmaDeWebhook();

      assert(secret, 'falta el secreto del webhook: ni en el key-value ni en infra/.env');

      // Los adjuntos del mensaje, leídos de Chatwoot: el espejo no los guarda en
      // el mensaje, y un `message_updated` real sí los trae
      // (`Message#webhook_data`). Sin ellos esta sonda **era** el bug de #34: su
      // payload decía que la nota de voz de la conversación no tenía nada, el
      // receptor le creía, y cada vez que corría la suite completa la vista
      // previa pasaba de «Nota de voz» a «Sin contenido». Sin sesión de Chatwoot
      // para leerlos, mejor no mandar nada que mandar un payload que miente.
      if (!chatwoot) return 'omitido: sin sesión de Chatwoot para leer los adjuntos del mensaje';

      const { body: hilo } = await chatwoot.cuenta(
        `/conversations/${row.displayId ?? row.chatwootConversationId}/messages`,
      );
      const enChatwoot = payloadDe(hilo).find((entry) => entry.id === message.chatwootMessageId);

      if (!enChatwoot) {
        return `omitido: el mensaje ${message.chatwootMessageId} no salió en la página de Chatwoot, y sin él no se saben sus adjuntos`;
      }

      // Reproduce lo que Chatwoot manda de verdad, no un mínimo cómodo.
      //
      // `content_attributes: {}` va a propósito: es lo que trae casi todo
      // `message_updated` real, y omitirlo fue el punto ciego que dejó pasar un
      // bug entero. El espejo guardaba ese `{}` como `null`, la comparación los
      // veía distintos en cada evento, `changed` se quedaba en true para siempre
      // y **la señal del estado de entrega no disparaba nunca**. Se descubrió con
      // un WhatsApp real que Twilio confirmó como `read` mientras el espejo
      // seguía en `SENT`; esta sonda, tal como estaba antes, salía verde.
      const payload = JSON.stringify({
        event: 'message_updated',
        account: { id: accountId },
        id: message.chatwootMessageId,
        content: message.content,
        private: message.isPrivate === true,
        message_type: message.messageType.toLowerCase(),
        content_attributes: {},
        ...(Array.isArray(enChatwoot.attachments) && enChatwoot.attachments.length > 0
          ? { attachments: enChatwoot.attachments }
          : {}),
        created_at: row.lastMessageAt,
        conversation: { id: row.chatwootConversationId },
      });

      const send = async () => {
        const timestamp = String(Math.floor(Date.now() / 1000));
        const signature = createHmac('sha256', secret)
          .update(`${timestamp}.${payload}`)
          .digest('hex');
        const { body } = await json(`${TWENTY}/s/chatwoot/webhook`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'X-Chatwoot-Timestamp': timestamp,
            'X-Chatwoot-Signature': `sha256=${signature}`,
          },
          body: payload,
        });

        return body;
      };

      const first = await send();

      assert(
        first?.delivery !== undefined,
        `la señal no llegó al camino del estado: ${JSON.stringify(first)}`,
      );

      const second = await send();

      assert(
        second?.delivery === 'sin cambios',
        `la segunda pasada volvió a escribir: ${JSON.stringify(second?.delivery)}`,
      );

      return `señal ok, converge (${first.delivery} → ${second.delivery})`;
    },
  );

  // ── un barrido sin cambios no escribe ────────────────────────────────────

  await test(
    'Dos barridos seguidos: el segundo no reescribe bandejas, conversaciones ni contactos',
    'El espejo solo escribe lo que cambió (`onlyChanged`). Si la comparación ve distinto lo que es igual —el `null` que el espejo quiere escribir frente al `\'\'` o el `[]` que la API de Twenty devuelve por un nulo, o dos objetos con las claves en otro orden—, cada barrido reescribe filas idénticas y nunca converge (#111). Supone una instancia en reposo: un webhook de verdad entre los dos barridos también movería un `updatedAt`',
    async () => {
      const barrer = async () =>
        (
          await json(`${TWENTY}/s/chat/reconcile`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` },
            body: '{}',
          })
        ).body;

      const marcas = async () => {
        const leer = async (objeto) =>
          (
            await json(`${TWENTY}/rest/${objeto}?limit=200`, {
              headers: { Authorization: `Bearer ${TWENTY_KEY}` },
            })
          ).body?.data?.[objeto] ?? [];
        const filas = {};

        for (const objeto of ['chatInboxes', 'chatConversations', 'chatContacts']) {
          for (const fila of await leer(objeto)) filas[`${objeto}:${fila.id}`] = fila.updatedAt;
        }

        return filas;
      };

      const primero = await barrer();

      // Sin Chatwoot aprovisionado —es lo que pasa en CI— el barrido contesta
      // `ok: false` antes de tocar nada, y no hay espejo que comparar. Se omite con
      // su motivo, como el resto de sondas que necesitan Chatwoot.
      if (primero?.ok === false) {
        return `omitido: el barrido no corre (${String(primero.error ?? 'sin motivo').slice(0, 80)}); en CI no se aprovisiona Chatwoot`;
      }

      const antes = await marcas();
      const segundo = await barrer();
      const despues = await marcas();

      assert(segundo?.ok !== false, `el segundo barrido falló: ${JSON.stringify(segundo).slice(0, 200)}`);
      assert(
        segundo?.inboxes?.updated === 0,
        `el segundo barrido reescribió ${segundo?.inboxes?.updated} bandeja(s) sin cambios`,
      );

      const reescritas = Object.keys(despues).filter((clave) => clave in antes && antes[clave] !== despues[clave]);

      assert(
        reescritas.length === 0,
        `el segundo barrido reescribió filas sin cambios: ${reescritas.slice(0, 6).join(', ')}`,
      );

      return `${Object.keys(antes).length} filas, ninguna reescrita`;
    },
  );

  // ── adjuntar: la pestaña «Adjuntos» y chat-send-attachments (2026-09-26) ──

  await test(
    'Los adjuntos traen su URL firmada y los campos de entrega de Chat',
    'De eso depende el envío de adjuntos (2026-09-26): una logic function NO puede firmar un token de fichero —el guard de /files exige un JWT del servidor—, así que la única URL descargable es la que Twenty firma al leer el adjunto. Y el estado de cada uno vive en dos campos de esta app sobre el `attachment` de Twenty: sin ellos no hay forma de no mandar dos veces',
    async () => {
      const { body } = await json(
        `${TWENTY}/rest/attachments?limit=20&order_by=createdAt[DescNullsLast]`,
        { headers: { Authorization: `Bearer ${TWENTY_KEY}` } },
      );
      const rows = body?.data?.attachments;

      assert(Array.isArray(rows), `la lista de adjuntos no se pudo leer: ${JSON.stringify(body).slice(0, 200)}`);

      if (rows.length === 0) return 'omitido: no hay adjuntos en el workspace';

      assert('chatDeliveryStatus' in rows[0] && 'chatDeliveryError' in rows[0], 'faltan chatDeliveryStatus / chatDeliveryError: ¿se aplicó el manifiesto?');

      const conFichero = rows.find((row) => Array.isArray(row.file) && row.file.length > 0);

      if (!conFichero) return 'los campos existen; ningún adjunto reciente trae fichero para mirar la URL';

      assert(/^https?:\/\//.test(conFichero.file[0].url ?? ''), `el fichero no trae una URL firmada: ${JSON.stringify(conFichero.file[0]).slice(0, 200)}`);

      return 'los campos existen y el fichero trae su URL firmada';
    },
  );

  await test(
    'La ruta de adjuntos responde, y no manda nada de una conversación que no existe',
    '`chat-send-attachments` tiene tres puertas: el evento `attachment.created`, que es quien manda; un cron por minuto que recoge lo que el evento no mandó; y esta ruta, para relanzar una conversación a mano. Se le pasa una conversación que no existe: tiene que contestar sin leer ni mandar nada. No se barre desde aquí: el barrido mandaría lo pendiente de verdad, y eso ya lo hace el cron',
    async () => {
      const { status, body } = await json(`${TWENTY}/s/chat/send-attachments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` },
        body: JSON.stringify({ chatConversationId: '00000000-0000-4000-8000-000000000000' }),
      });

      assert(status === 200 && body?.ok === true, `la ruta falló: ${status} ${JSON.stringify(body).slice(0, 200)}`);
      assert(body.sent === 0 && typeof body.skipped === 'string', `con una conversación que no existe no tendría que hacer nada: ${JSON.stringify(body)}`);

      return `responde: ${body.skipped}`;
    },
  );

  // Sonda con efectos: manda un mensaje de verdad, así que solo corre si se le
  // da una conversación a propósito.
  //   CHAT_PROBE_CONVERSATION_ID=4 node tests/contract/run.mjs
  if (process.env.CHAT_PROBE_CONVERSATION_ID) {
    await test(
      'send-message devuelve el mensaje creado con su id',
      'De ese id depende el eco optimista de la bandeja: es lo que permite casar la burbuja local con la fila que trae el webhook, en vez de adivinar por contenido. Si dejara de venir, dos mensajes idénticos seguidos podrían colapsar en una sola burbuja',
      async () => {
        const { body } = await json(`${TWENTY}/s/chat/send-message`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            Authorization: `Bearer ${TWENTY_KEY}`,
          },
          body: JSON.stringify({
            conversationId: Number(process.env.CHAT_PROBE_CONVERSATION_ID),
            content: `sonda de contrato ${Date.now()}`,
          }),
        });

        assert(body?.ok !== false, `la operación falló: ${body?.error}`);
        assert(
          typeof body?.data?.id === 'number',
          `data.id no es un número: ${JSON.stringify(body?.data)?.slice(0, 200)}`,
        );

        return `id ${body.data.id}`;
      },
    );
  }

  // ── F12: plantillas de WhatsApp y respuestas rápidas ───────────────────────
  //
  // Estas dos hablan con Chatwoot a través de la app, y la app solo sabe
  // llegar si el workspace tiene su conexión configurada (CHATWOOT_BASE_URL y
  // el token de la cuenta, que en una instalación real deja el
  // aprovisionamiento). CI levanta Chatwoot y le crea una cuenta por Platform
  // API, pero nunca aprovisiona la app: en CI se omiten con motivo, en local
  // con la app conectada corren enteras.
  const SIN_CONEXION = 'omitido: la app no tiene conexión con Chatwoot configurada (CHATWOOT_BASE_URL); en CI no se aprovisiona';
  const sinConexionConChatwoot = (body) =>
    body?.ok === false && /sin configurar|not configured/i.test(String(body?.error ?? ''));


  await test(
    'La reconciliación espeja plantillas de WhatsApp y respuestas rápidas',
    'GET /inboxes/{id}/message_templates devuelve { payload, meta } y GET /canned_responses una lista; el barrido los lee y los espeja en chatWhatsappTemplate y chatCannedResponse',
    async () => {
      const { status, body } = await json(`${TWENTY}/s/chat/reconcile`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` },
        body: '{}',
      });

      assertRutaViva(status, '/s/chat/reconcile');
      if (sinConexionConChatwoot(body)) return SIN_CONEXION;
      assert(body?.ok === true, `la reconciliación falló: ${JSON.stringify(body).slice(0, 200)}`);
      assert(
        typeof body?.templates?.checked === 'number' && typeof body?.cannedResponses?.checked === 'number',
        `faltan los contadores nuevos: ${JSON.stringify(body).slice(0, 200)}`,
      );

      return `plantillas: ${body.templates.checked} en ${body.templates.inboxes} bandeja(s) · respuestas rápidas: ${body.cannedResponses.checked}`;
    },
  );

  await test(
    'Una respuesta rápida creada en el CRM llega a Chatwoot y se va al borrarla',
    'POST /canned_responses devuelve { id, short_code, content }, DELETE /canned_responses/{id} responde 200; los eventos created/deleted/destroyed del objeto los empujan',
    async () => {
      const shortCode = `sonda${Date.now() % 100000}`;
      const headers = { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` };

      // Sin conexión no hay adónde empujar; crear la fila dejaría basura en el CRM.
      const listado = await json(`${TWENTY}/s/chat/list-canned-responses`, { method: 'POST', headers, body: '{}' });

      if (sinConexionConChatwoot(listado.body)) return SIN_CONEXION;

      const created = await json(`${TWENTY}/rest/chatCannedResponses`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ shortCode, content: 'sonda de contrato' }),
      });
      const id = created.body?.data?.createChatCannedResponse?.id;

      assert(id, `no se creó la fila: ${JSON.stringify(created.body).slice(0, 200)}`);

      const inChatwoot = async () => {
        const { body } = await json(`${TWENTY}/s/chat/list-canned-responses`, { method: 'POST', headers, body: '{}' });
        const rows = Array.isArray(body?.data) ? body.data : (body?.data?.payload ?? []);

        return rows.some((row) => row.short_code === shortCode);
      };

      const until = async (expected, label) => {
        for (let attempt = 0; attempt < 10; attempt += 1) {
          if ((await inChatwoot()) === expected) return;
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
        throw new Error(`${label}: Chatwoot no reflejó el cambio en 10 s`);
      };

      // Borrado por API = destruido; es la puerta `destroyed`, distinta de la del botón.
      const destroy = () => json(`${TWENTY}/rest/chatCannedResponses/${id}`, { method: 'DELETE', headers });
      let destroyed = false;

      try {
        await until(true, 'alta');

        // El id se escribe en la fila después de crearla en Chatwoot: en ese
        // hueco la respuesta ya se ve allí y la fila todavía no lo tiene. Se
        // espera como el alta, no se lee una vez (2026-09-25: falló dos veces
        // seguidas justo después de un apply, con el id llegando un poco después).
        let chatwootId;

        for (let attempt = 0; attempt < 10 && typeof chatwootId !== 'number'; attempt += 1) {
          if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 1000));

          const { body: row } = await json(`${TWENTY}/rest/chatCannedResponses/${id}`, { headers });

          chatwootId = row?.data?.chatCannedResponse?.chatwootCannedResponseId;
        }

        assert(typeof chatwootId === 'number', 'la fila no recibió su id de Chatwoot en 10 s');

        await destroy();
        destroyed = true;
        await until(false, 'borrado');
      } finally {
        // Si algo falló antes del borrado, la fila de la sonda no se queda en el CRM.
        if (!destroyed) await destroy().catch(() => {});
      }

      return 'alta y borrado de ida y vuelta';
    },
  );

  await test(
    'Company desactivada sigue respondiendo por GraphQL',
    'El schema builder del workspace no filtra objetos por isActive: desactivar Company desde Data model lo saca de la interfaz pero `companies { … }` sigue resolviendo. De eso depende que el espejo del chat no se caiga en el workspace de suscripciones, donde Company se desactiva',
    async () => {
      const headers = { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` };
      const meta = async (query, variables) => {
        const { body } = await json(`${TWENTY}/metadata`, { method: 'POST', headers, body: JSON.stringify({ query, variables }) });

        if (body?.errors?.length) throw new Error(body.errors.map((e) => e.message).join('; '));

        return body.data;
      };
      const listado = await meta('{ objects(paging: { first: 200 }) { edges { node { id nameSingular isActive } } } }');
      const company = (listado?.objects?.edges ?? []).map((edge) => edge.node).find((row) => row.nameSingular === 'company');

      assert(company, 'no aparece el objeto company en /metadata');
      if (!company.isActive) return 'omitido: Company ya estaba desactivada; no se toca';

      const setActive = (isActive) =>
        meta('mutation($input: UpdateOneObjectInput!) { updateOneObject(input: $input) { id isActive } }', {
          input: { id: company.id, update: { isActive } },
        });

      await setActive(false);
      try {
        const { status, body } = await json(`${TWENTY}/graphql`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ query: '{ companies(first: 1) { totalCount } }' }),
        });

        assert(status === 200 && typeof body?.data?.companies?.totalCount === 'number', `companies no respondió con Company desactivada: ${JSON.stringify(body).slice(0, 200)}`);

        return `desactivada: totalCount ${body.data.companies.totalCount}`;
      } finally {
        await setActive(true);
      }
    },
  );

  await test(
    'El campo que Chat pone dentro de Company sobrevive al objeto desactivado',
    'chat-app le añade a Company el campo inverso `chatConversations` (fields/conversations-on-company.field.ts), y Company está desactivada en los dos workspaces. Es el único sitio donde escribimos metadatos dentro de un objeto inactivo: si Twenty empezara a rechazarlos o a limpiarlos, el apply de Chat se caería entero y nos enteraríamos por el despliegue (#155)',
    async () => {
      const headers = { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` };
      const { body } = await json(`${TWENTY}/metadata`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: '{ objects(paging: { first: 200 }) { edges { node { nameSingular isActive fields(paging: { first: 400 }) { edges { node { name isActive universalIdentifier } } } } } } }',
        }),
      });

      if (body?.errors?.length) throw new Error(body.errors.map((e) => e.message).join('; '));

      const company = (body.data?.objects?.edges ?? []).map((edge) => edge.node).find((row) => row.nameSingular === 'company');

      assert(company, 'no aparece el objeto company en /metadata');

      const nuestro = (company.fields?.edges ?? [])
        .map((edge) => edge.node)
        .find((field) => field.universalIdentifier === 'c542f7cd-2192-4268-a0a0-1e14c82807bc');

      assert(nuestro, 'el campo chatConversations ya no está dentro de Company');
      assert(nuestro.isActive !== false, 'el campo chatConversations quedó desactivado dentro de Company');

      return `Company ${company.isActive ? 'activa' : 'desactivada'}, y su campo chatConversations sigue ahí`;
    },
  );

  await test(
    'createWorkflow con API key es Forbidden',
    'Los resolvers de workflows están tras UserAuthGuard: un workflow solo se puede crear con una persona detrás. De eso depende que las automatizaciones se instalen desde un botón y no desde un cron',
    async () => {
      const { body } = await json(`${TWENTY}/graphql`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` },
        body: JSON.stringify({
          query: 'mutation { createWorkflowVersionStep(input: { workflowVersionId: "00000000-0000-0000-0000-000000000000", stepType: "EMPTY" }) { __typename } }',
        }),
      });
      const message = body?.errors?.[0]?.message ?? '';

      assert(
        /forbidden|unauthori|not allowed|permission/i.test(message),
        `esperaba una negativa por falta de persona, llegó: ${JSON.stringify(body).slice(0, 200)}`,
      );

      return `rechazado: ${message.slice(0, 60)}`;
    },
  );

  // ── roles (docs/layout-y-roles.md) ──

  const rolesMeta = async (query) => {
    const { body } = await json(`${TWENTY}/metadata`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` },
      body: JSON.stringify({ query }),
    });

    if (body?.errors?.length) throw new Error(body.errors.map((e) => e.message).join('; '));

    return body.data;
  };

  await test(
    'Los roles Agent y Owner guardan la matriz de permisos',
    'Los roles de Subscriptions se construyen desde src/constants/role-matrix.ts y Ajustes no puede cambiar sus permisos, así que lo guardado tiene que ser la matriz: el agente no ve comisiones, payouts, equipos ni dashboards ni la tasa de comisión, no gestiona ajustes ni workflows, no exporta ni manda a la papelera clientes, suscripciones ni pagos (#234), y nadie destruye',
    async () => {
      const data = await rolesMeta(`{
        getRoles {
          universalIdentifier label canSoftDeleteAllObjectRecords canDestroyAllObjectRecords
          permissionFlags { flag }
          objectPermissions { objectMetadataId canReadObjectRecords canSoftDeleteObjectRecords canDestroyObjectRecords }
          fieldPermissions { fieldMetadataId canReadFieldValue }
        }
        objects(paging: { first: 200 }) { edges { node { id nameSingular fields(paging: { first: 400 }) { edges { node { id name } } } } } }
      }`);
      const objects = data.objects.edges.map((edge) => edge.node);
      const objectName = new Map(objects.map((object) => [object.id, object.nameSingular]));
      const fieldName = new Map(
        objects.flatMap((object) => object.fields.edges.map((field) => [field.node.id, `${object.nameSingular}.${field.node.name}`])),
      );
      const role = (uid) => data.getRoles.find((row) => row.universalIdentifier === uid);
      const agent = role('e1f689a2-66a2-5dfd-b7c2-af23b165ad7a');
      const owner = role('135c6d27-6cd3-569c-8308-ed1e033459b2');

      assert(agent && owner, `faltan roles: Agent ${Boolean(agent)}, Owner ${Boolean(owner)}`);

      const unseen = new Set(
        agent.objectPermissions.filter((row) => !row.canReadObjectRecords).map((row) => objectName.get(row.objectMetadataId)),
      );

      for (const name of ['commission', 'payout', 'team', 'dashboard']) assert(unseen.has(name), `el agente ve ${name}`);

      const rate = agent.fieldPermissions.find((row) => fieldName.get(row.fieldMetadataId) === 'platform.commissionRate');

      assert(rate && rate.canReadFieldValue === false, 'el agente lee platform.commissionRate');

      const agentFlags = agent.permissionFlags.map((row) => row.flag).sort().join(',');

      assert(agentFlags === 'AI,DOWNLOAD_FILE,PROFILE_INFORMATION,UPLOAD_FILE', `flags del agente: ${agentFlags}`);

      const trashable = agent.objectPermissions
        .filter((row) => row.canSoftDeleteObjectRecords)
        .map((row) => objectName.get(row.objectMetadataId));

      for (const name of ['person', 'subscription', 'subscriptionAccess', 'payment']) assert(!trashable.includes(name), `el agente manda ${name} a la papelera`);

      const ownerFlags = new Set(owner.permissionFlags.map((row) => row.flag));

      for (const flag of ['WORKSPACE_MEMBERS', 'ROLES']) assert(ownerFlags.has(flag), `al dueño le falta ${flag}`);
      assert(!ownerFlags.has('APPLICATIONS'), 'el dueño puede instalar apps');
      // Pagar al equipo es un formulario de la app (#227): sin WORKFLOWS no edita
      // ni borra los automatismos, pasos de aviso incluidos (#234).
      assert(!ownerFlags.has('WORKFLOWS'), 'el dueño puede editar los workflows');

      for (const row of [agent, owner]) {
        assert(!row.canSoftDeleteAllObjectRecords && !row.canDestroyAllObjectRecords, `${row.label} borra en general`);
        assert(!row.objectPermissions.some((permission) => permission.canDestroyObjectRecords), `${row.label} destruye algún objeto`);
      }

      return `el agente no ve ${[...unseen].sort().join(', ')}; el dueño lleva ${ownerFlags.size} flags`;
    },
  );

  await test(
    'Quien entra por invitación recibe el rol Agent',
    'El rol por defecto de Twenty es Member, que puede escribir todos los objetos: quien acababa de aceptar una invitación veía el dinero del negocio y la carpeta Negocio entera (#216). El código ya no le da el dinero a Member, pero la carpeta sí se ve por sus permisos: el rol por defecto tiene que ser Agent en cada workspace (docs/layout-y-roles.md), y esto lo vigila',
    async () => {
      const { stdout } = await enLaBase(
        `SELECT r.label || '|' || COALESCE(r."universalIdentifier"::text, '-')
           FROM core.workspace w JOIN core.role r ON r.id = w."defaultRoleId";`,
      );
      const filas = stdout
        .split('\n')
        .map((linea) => linea.trim())
        .filter((linea) => linea !== '');

      assert(filas.length > 0, 'no hay workspaces con rol por defecto');

      for (const fila of filas) {
        const [etiqueta, identificador] = fila.split('|');

        assert(
          identificador === 'e1f689a2-66a2-5dfd-b7c2-af23b165ad7a',
          `el rol por defecto es ${etiqueta}, no Agent: Ajustes → General → pestaña Security → Default Role`,
        );
      }

      return `${filas.length} workspace(s) con Agent por defecto`;
    },
  );

  await test(
    'Los roles de función de las apps no se asignan a nadie',
    'Sin canBeAssignedTo* explícito el servidor los pone a true, y el rol con el que corren las funciones —leer, escribir y borrar todo— salía en el selector de roles de los miembros',
    async () => {
      const data = await rolesMeta(`{
        getRoles {
          universalIdentifier label canBeAssignedToUsers canBeAssignedToAgents canBeAssignedToApiKeys
          workspaceMembers { id } apiKeys { id } agents { id }
        }
      }`);
      const functionRoles = data.getRoles.filter((row) =>
        ['71aee71f-1da9-59a7-82db-b68a8f9eb385', 'eadf12d0-3854-4222-95f4-0d2be8ba581e'].includes(row.universalIdentifier),
      );

      assert(functionRoles.length > 0, 'no aparece ningún rol de función');

      for (const row of functionRoles) {
        assert(
          !row.canBeAssignedToUsers && !row.canBeAssignedToAgents && !row.canBeAssignedToApiKeys,
          `${row.label} se puede asignar (personas ${row.canBeAssignedToUsers}, agentes ${row.canBeAssignedToAgents}, keys ${row.canBeAssignedToApiKeys})`,
        );
        assert(
          row.workspaceMembers.length + row.apiKeys.length + row.agents.length === 0,
          `${row.label} está asignado a alguien`,
        );
      }

      return functionRoles.map((row) => row.label).join(' · ');
    },
  );

  await test(
    'Sembrar sin una persona detrás se rechaza',
    'La ruta de instalación decide con los permisos de quien llama (handlers/caller.ts): una API key no es una persona, así que nunca pasa. La comisión de una venta no tiene ruta (#226): lo mira «Una venta sin comisión se ve…»',
    async () => {
      const headers = { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` };
      const seed = await json(`${TWENTY}/s/subscriptions/seed-examples`, { method: 'POST', headers, body: '{}' });

      assert(seed.body?.ok === false && /administrator/.test(seed.body?.error ?? ''), `sembrar: ${JSON.stringify(seed.body).slice(0, 200)}`);

      return 'la ruta responde que no';
    },
  );

  await test(
    'Pagar al equipo sin una persona detrás se rechaza',
    'El formulario «Pay the team» paga por su ruta (#227), y el comando solo esconde el botón: la ruta es del dueño y del administrador por su rol, en el servidor (handlers/caller.ts). Una API key no es una persona, así que nunca pasa. Se pide pagar a un equipo que no existe: si el guardia fallara, la respuesta sería NOT_FOUND y tampoco se pagaría nada',
    async () => {
      const headers = { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` };
      const pago = await json(`${TWENTY}/s/subscriptions/pay-team`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ team: '00000000-0000-4000-8000-000000000000', apply: true }),
      });

      assert(pago.body?.ok === false && pago.body?.code === 'NOT_ALLOWED', `pagar: ${JSON.stringify(pago.body).slice(0, 200)}`);

      return 'la ruta responde NOT_ALLOWED';
    },
  );

  await test(
    'Los valores de una plantilla salen del cliente y no envían nada',
    'Al elegir una plantilla aprobada, la bandeja de Chat pide sus valores a Subscriptions (2026-09-26): las variables con nombre por su significado, las numeradas por el orden que sugiere la plantilla. La ruta solo lee. Se mira que sin persona se rechace, que una persona desconocida no dé nada, y, con un cliente que haya pagado, que el nombre llegue por significado y por posición y que un nombre raro se quede vacío',
    async () => {
      const headers = { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` };
      const valores = (cuerpo) =>
        json(`${TWENTY}/s/subscriptions/template-values`, { method: 'POST', headers, body: JSON.stringify(cuerpo) });

      const sinPersona = await valores({ variableNames: ['1'] });

      assert(
        sinPersona.body?.ok === false && sinPersona.body?.errorMessage?.code === 'REQUIRED',
        `sin persona: ${JSON.stringify(sinPersona.body).slice(0, 200)}`,
      );

      const desconocida = await valores({ personId: '00000000-0000-4000-8000-000000000000', variableNames: ['1'] });

      assert(
        desconocida.body?.ok === true && JSON.stringify(desconocida.body?.values) === '{}',
        `persona desconocida: ${JSON.stringify(desconocida.body).slice(0, 200)}`,
      );

      const { body } = await json(`${TWENTY}/graphql`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: `{ payments(filter: { status: { eq: CONFIRMED }, personId: { is: NOT_NULL } }, first: 1) { edges { node { person { id name { firstName lastName } } } } } }`,
        }),
      });
      const persona = body?.data?.payments?.edges?.[0]?.node?.person;

      if (!persona) return 'rechaza sin persona y no inventa nada; no hay pagos confirmados para mirar el relleno';

      const nombre = [persona.name?.firstName, persona.name?.lastName].map((parte) => parte?.trim() ?? '').filter(Boolean).join(' ');
      const conCliente = await valores({
        personId: persona.id,
        templateName: 'payment_received',
        bodyText: 'Hola {{customer_name}}: recibimos tu pago de {{2}}. {{whatever}}',
        variableNames: ['customer_name', '1', 'monto', 'whatever'],
      });
      const puestos = conCliente.body?.values ?? {};

      assert(conCliente.body?.ok === true, `con cliente: ${JSON.stringify(conCliente.body).slice(0, 200)}`);
      assert(puestos.customer_name === nombre && puestos['1'] === nombre, `el nombre no llegó: ${JSON.stringify(puestos)}`);
      assert(typeof puestos.monto === 'string' && /^\d+(\.\d{2})?$/.test(puestos.monto), `el monto no es una cifra: ${JSON.stringify(puestos)}`);
      assert(!('whatever' in puestos), 'un nombre que no se entiende se rellenó');

      return `rechaza sin persona, no inventa nada, y rellena ${Object.keys(puestos).join(', ')}`;
    },
  );

  await test(
    'Poner en marcha sin una persona detrás se rechaza',
    'Los pasos de «Equipo y plataformas» del Inicio (#240) crean empleados, les cambian el nombre y crean vistas compartidas: son del dueño y del administrador, por su rol y en el servidor (handlers/caller.ts). Una API key no es una persona, así que nunca pasa. Se pide el empleado de un miembro que no existe: si el guardia fallara, la respuesta sería NOT_FOUND y no se crearía nada',
    async () => {
      const headers = { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` };
      const paso = await json(`${TWENTY}/s/subscriptions/setup`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'create-employee', member: '00000000-0000-4000-8000-000000000000' }),
      });

      assert(paso.body?.ok === false && paso.body?.code === 'NOT_ALLOWED', `poner en marcha: ${JSON.stringify(paso.body).slice(0, 200)}`);

      return 'la ruta responde NOT_ALLOWED';
    },
  );

  // ── el widget de conversaciones en la Home de Person (#143) ──

  await test(
    'Nadie comparte índice con el widget de conversaciones',
    'El orden de la Home de Person lo da el índice de cada widget, y Twenty no impide que dos lo compartan: empatados, el orden entre ellos lo decide lo que devuelva la base, sin un solo error. Por eso el nuestro va por encima de los de Twenty (#143). Las instancias numeran distinto —en tcs Lists estaba en el 4 y en producción en el 3—, así que lo que se comprueba es el empate, no un número',
    async () => {
      const data = await rolesMeta(`{
        getPageLayouts {
          tabs {
            universalIdentifier
            widgets {
              title
              universalIdentifier
              position { ... on PageLayoutWidgetVerticalListPosition { index } }
            }
          }
        }
      }`);

      // La Home de Person, por su identificador determinista
      // (uuidv5("pageLayoutTab:<layout>:Home", app estándar de Twenty)).
      const home = data.getPageLayouts
        .flatMap((layout) => layout.tabs ?? [])
        .find((tab) => tab.universalIdentifier === '784dfd68-b9d7-5cc9-8100-95072d89c931');

      assert(home, 'no aparece la pestaña Home de Person: cambió su identificador determinista');

      const nuestro = home.widgets.find((widget) => widget.universalIdentifier === '68389355-e80b-47d5-b5be-80f1e951f1bd');

      assert(nuestro, 'el widget de conversaciones no está en la Home de Person');

      const indice = nuestro.position?.index;

      assert(typeof indice === 'number', 'nuestro widget se quedó sin índice en una lista vertical');

      const empate = home.widgets.filter(
        (widget) => widget.position?.index === indice && widget.universalIdentifier !== nuestro.universalIdentifier,
      );

      assert(empate.length === 0, `«${empate.map((w) => w.title).join(', ')}» comparte el índice ${indice} con el nuestro: hay que moverlo`);

      const mayor = Math.max(...home.widgets.map((widget) => widget.position?.index ?? 0));

      assert(indice === mayor, `nuestro widget está en el ${indice} y hay otro más abajo (${mayor}): se esperaba el último`);

      return `Home de Person: ${home.widgets.length} widgets, el nuestro último en el ${indice}`;
    },
  );

  // ── el cliente en la ficha de la conversación (2026-09-27) ──

  await test(
    'La ficha de la conversación trae al cliente en su pestaña «Cliente»',
    'Desde el 2026-09-27 la ficha de la conversación tiene dos pestañas para atender, «Conversación» y «Cliente», y en «Cliente» van por índice los datos del cliente (0), sus suscripciones (1) y sus pagos (2), de Subscriptions, y sus conversaciones (10) y el aviso de «sin cliente» (11), de Chat. Las tablas saltan dos relaciones —conversación → persona → sus suscripciones, pagos o conversaciones—, y un apply no valida esa cadena: una mal escrita se instala sin error y no pinta nada. Twenty no impide compartir índice. Se mira el orden de las pestañas, que ninguna sea de otra app, cada widget de «Cliente» por su id, su índice y su app, y que cada tabla resuelva sus dos campos y su vista, de solo lectura y solo con persona',
    async () => {
      const data = await rolesMeta(`{
        getPageLayouts {
          universalIdentifier
          tabs {
            universalIdentifier
            title
            position
            layoutMode
            applicationId
            widgets {
              universalIdentifier
              type
              applicationId
              conditionalDisplay
              position { ... on PageLayoutWidgetVerticalListPosition { index } }
              configuration {
                ... on FieldConfiguration { fieldMetadataId nestedRelationFieldMetadataId fieldDisplayMode viewId isUIEditable }
              }
            }
          }
        }
        getViews { id objectMetadataId }
        objects(paging: { first: 200 }) { edges { node { id nameSingular fields(paging: { first: 400 }) { edges { node { id name } } } } } }
      }`);

      const ficha = data.getPageLayouts.find((layout) => layout.universalIdentifier === 'a5661405-5bea-4834-85df-83b988358089');

      assert(ficha, 'no aparece la ficha de la conversación de Chat');

      const PESTANAS = {
        'eb3cd74c-dc05-4e86-a717-6ffa6fddebdd': 'Conversación',
        '8c0c3e47-ee15-4e8d-8305-a97500222c8c': 'Cliente',
        '6cf14b33-f631-43a1-9bed-e1323b11171e': 'Tareas',
        '8d6c3024-dfbe-42f2-88fe-0c86c6d37c03': 'Notas',
        '0df267f1-aa4c-4a53-a6ed-e1a97040864c': 'Cronología',
        '57ee6d0c-d2be-48e3-8414-6434a28d5a2b': 'Adjuntos',
      };
      const orden = [...ficha.tabs].sort((a, b) => a.position - b.position);

      assert(
        orden.map((tab) => tab.universalIdentifier).join() === Object.keys(PESTANAS).join(),
        `pestañas en otro orden: ${orden.map((tab) => `${PESTANAS[tab.universalIdentifier] ?? tab.title} (${tab.position})`).join(', ')}`,
      );
      assert(orden.every((tab) => tab.layoutMode === 'VERTICAL_LIST'), 'hay pestañas que no son lista vertical');

      const deChat = orden[0].applicationId;
      const ajenas = orden.filter((tab) => tab.applicationId !== deChat).map((tab) => PESTANAS[tab.universalIdentifier] ?? tab.title);

      assert(ajenas.length === 0, `hay pestañas de otra app en la ficha: ${ajenas.join(', ')}`);

      const cliente = orden[1];
      const objects = data.objects.edges.map((edge) => edge.node);
      const campo = (objeto, nombre) =>
        objects.find((object) => object.nameSingular === objeto)?.fields.edges.find((field) => field.node.name === nombre)?.node.id;
      const objetoId = (nombre) => objects.find((object) => object.nameSingular === nombre)?.id;
      const persona = campo('chatConversation', 'person');

      assert(persona, 'chatConversation.person no existe');

      // id, nombre, índice, de Chat o no, y para las tablas su segundo salto y el objeto de su vista.
      const WIDGETS = [
        ['e73f25f1-240e-5545-a0c3-1105d16844dc', 'Datos', 0, false],
        ['b2d9b692-95c5-520b-90df-5501380ba64a', 'Suscripciones', 1, false, 'subscriptions', 'subscription'],
        ['c1fab40b-1e9d-5f79-9c3e-a2f182f11919', 'Pagos', 2, false, 'payments', 'payment'],
        ['c3a635ec-0314-4687-bd32-fee5906414cd', 'Conversaciones', 10, true, 'chatConversations', 'chatConversation'],
        ['5adcfc34-e582-51be-88ea-b989534ab356', 'Aviso sin cliente', 11, true],
      ];
      const ids = cliente.widgets.map((widget) => widget.universalIdentifier);

      assert(
        ids.length === WIDGETS.length && WIDGETS.every(([id]) => ids.includes(id)),
        `«Cliente» no tiene los widgets esperados: ${ids.join(', ')}`,
      );

      for (const [id, nombre, indice, esDeChat, segundoSalto, objetoFinal] of WIDGETS) {
        const widget = cliente.widgets.find((row) => row.universalIdentifier === id);

        assert(widget.position?.index === indice, `${nombre}: en el ${widget.position?.index}, se esperaba el ${indice}`);
        assert((widget.applicationId === deChat) === esDeChat, `${nombre}: no es de ${esDeChat ? 'Chat' : 'Subscriptions'}`);

        if (!segundoSalto) continue;

        const config = widget.configuration ?? {};

        assert(widget.type === 'FIELD' && config.fieldDisplayMode === 'TABLE', `${nombre}: no es una tabla de campo`);
        assert(config.fieldMetadataId === persona, `${nombre}: el primer salto no resolvió a chatConversation.person`);
        assert(
          config.nestedRelationFieldMetadataId === campo('person', segundoSalto),
          `${nombre}: el segundo salto no resolvió a person.${segundoSalto}`,
        );
        assert(config.viewId, `${nombre}: la vista no resolvió (un apply la deja vacía sin avisar)`);

        const vista = data.getViews.find((view) => view.id === config.viewId);

        assert(vista?.objectMetadataId === objetoId(objetoFinal), `${nombre}: la vista no es de ${objetoFinal}`);
        assert(config.isUIEditable === false, `${nombre}: la tabla se puede editar (y ofrecería «Add New»)`);
        assert(JSON.stringify(widget.conditionalDisplay ?? {}).includes('"!="'), `${nombre}: se pinta también sin persona`);
      }

      const datos = cliente.widgets.find((row) => row.universalIdentifier === WIDGETS[0][0]);
      const aviso = cliente.widgets.find((row) => row.universalIdentifier === WIDGETS[4][0]);

      assert(datos.type === 'FRONT_COMPONENT', `los datos son ${datos.type}, no un FRONT_COMPONENT`);
      assert(JSON.stringify(datos.conditionalDisplay ?? {}).includes('"!="'), 'los datos se pintan también sin persona');
      assert(aviso.type === 'STANDALONE_RICH_TEXT', `el aviso es ${aviso.type}`);
      assert(JSON.stringify(aviso.conditionalDisplay ?? {}).includes('"=="'), 'el aviso se pinta también con persona');

      const indices = cliente.widgets.map((widget) => widget.position?.index);

      assert(new Set(indices).size === indices.length, `hay widgets que comparten índice en «Cliente»: ${indices.join(', ')}`);

      return `${orden.length} pestañas en orden; «Cliente» con sus ${WIDGETS.length} widgets en su sitio, y cada tabla resuelve su cadena y su vista`;
    },
  );

  await test(
    'La pestaña «Conversación» solo lleva los campos',
    'Hasta el 2026-09-27 Subscriptions ponía su tarjeta del cliente arriba de la primera pestaña de la conversación; ahora sus datos van en «Cliente». En «Conversación» quedan solo los campos de Chat, sueltos en el índice 10. Se mira que no quede nada más ahí',
    async () => {
      const data = await rolesMeta(`{
        getPageLayouts {
          universalIdentifier
          tabs {
            universalIdentifier
            widgets {
              universalIdentifier
              type
              position { ... on PageLayoutWidgetVerticalListPosition { index } }
            }
          }
        }
      }`);

      const conversacion = data.getPageLayouts
        .find((layout) => layout.universalIdentifier === 'a5661405-5bea-4834-85df-83b988358089')
        ?.tabs?.find((tab) => tab.universalIdentifier === 'eb3cd74c-dc05-4e86-a717-6ffa6fddebdd');

      assert(conversacion, 'no aparece la pestaña «Conversación»');
      assert(
        conversacion.widgets.length === 1 && conversacion.widgets[0].universalIdentifier === '983611b2-f01b-4347-be04-ceb647aeb328',
        `«Conversación» tiene otros widgets: ${conversacion.widgets.map((widget) => widget.universalIdentifier).join(', ')}`,
      );

      const [campos] = conversacion.widgets;

      assert(campos.type === 'FIELDS' && campos.position?.index === 10, `los campos: ${campos.type} en el ${campos.position?.index}, se esperaba FIELDS en el 10`);

      return '«Conversación»: solo los campos, en el 10';
    },
  );

  // ── Subscriptions lee el Chat con consultas escritas a mano ────────────────
  //
  // Subscriptions se instala sin Chat, así que lee sus objetos por GraphQL crudo
  // (handlers/funnel.ts, automations/label-notes.ts, handlers/home.ts), y ningún tipo lo comprueba.
  // Y ejecutarlas no basta: en 2.41 un campo **seleccionado** que no existe
  // vuelve `null`, sin error (un filtro o una raíz que no existen sí fallan).
  // El 2026-09-24 una consulta pedía `inboxId` y el campo es `chatInboxId`: la
  // marca de la bandeja habría llegado siempre vacía, sin que nada fallara.
  // Esta sonda saca las consultas del código, tal cual, las ejecuta y compara
  // cada campo pedido con los del tipo; de la mutación mira el tipo de sus datos.
  await test(
    'Las consultas crudas de Subscriptions al Chat valen contra el esquema',
    'Subscriptions lee chatConversations, chatInboxes y chatLabels con consultas escritas a mano: un campo mal nombrado solo se ve al ejecutarlas',
    async () => {
      const files = [
        'apps/subscriptions-app/src/logic-functions/handlers/funnel.ts',
        'apps/subscriptions-app/src/logic-functions/handlers/automations/label-notes.ts',
        'apps/subscriptions-app/src/logic-functions/handlers/home.ts',
        'apps/subscriptions-app/src/logic-functions/handlers/offboard.ts',
      ];
      const queries = files.flatMap((file) =>
        [...readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').matchAll(/'(query[^']*\bchat[A-Z]\w*\([^']*)'/g)].map((match) => match[1]),
      );

      assert(queries.length >= 3, `solo ${queries.length} consultas encontradas en el código`);

      const ask = async (query, variables = {}) =>
        (
          await json(`${TWENTY}/graphql`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', Authorization: `Bearer ${TWENTY_KEY}` },
            body: JSON.stringify({ query, variables }),
          })
        ).body;
      const roots = (await ask('{ __type(name:"Query"){ fields { name type { name } } } }'))?.data?.__type?.fields ?? [];

      for (const query of queries) {
        const body = await ask(query, { id: randomUUID() });

        assert(!body?.errors?.length, `${query.slice(0, 70)}…: ${(body?.errors ?? []).map((error) => error.message).join('; ')}`);

        const root = query.match(/\b(chat[A-Z]\w*)\(/)?.[1];
        const type = roots.find((field) => field.name === root)?.type?.name?.replace(/Connection$/, '');
        const known = ((await ask(`{ __type(name:"${type}"){ fields { name } } }`))?.data?.__type?.fields ?? []).map((field) => field.name);
        const asked = (query.match(/node \{([^{}]*)\}/)?.[1] ?? '').trim().split(/\s+/).filter(Boolean);
        const unknown = asked.filter((field) => !known.includes(field));

        assert(asked.length > 0 && known.length > 0, `no se pudo leer ${root}: tipo ${type}, campos pedidos ${asked.join(' ')}`);
        assert(unknown.length === 0, `${root} pide campos que ${type} no tiene (volverían null sin error): ${unknown.join(', ')}`);
      }

      const inputFields = async (type) =>
        ((await ask(`{ __type(name:"${type}"){ inputFields { name } } }`))?.data?.__type?.inputFields ?? []).map((field) => field.name);
      const labelFields = await inputFields('ChatLabelUpdateInput');

      assert(labelFields.includes('automation'), `ChatLabelUpdateInput sin automation; campos: ${labelFields.join(', ')}`);

      // «Dar de baja» pasa las conversaciones con updateChatConversations (#228).
      const conversationFields = await inputFields('ChatConversationUpdateInput');

      assert(
        conversationFields.includes('assigneeMemberId'),
        `ChatConversationUpdateInput sin assigneeMemberId; campos: ${conversationFields.join(', ')}`,
      );

      return `${queries.length} consultas válidas; updateChatLabel acepta automation y updateChatConversations, assigneeMemberId`;
    },
  );
} else {
  results.push({
    ok: true,
    name: 'Tests de Twenty que necesitan API key',
    detail: 'omitidos: definí TWENTY_API_KEY para incluirlos',
  });
}

// ── informe ────────────────────────────────────────────────────────────────

console.log('');
for (const r of results) {
  console.log(`${r.ok ? '  ok  ' : '  FALLA'} ${r.name}`);
  if (r.detail) console.log(`        ${r.detail}`);
  if (!r.ok && r.assumption) console.log(`        suposición: ${r.assumption}`);
}
console.log('');
console.log(`${results.length - failures}/${results.length} en verde`);

process.exit(failures === 0 ? 0 : 1);
