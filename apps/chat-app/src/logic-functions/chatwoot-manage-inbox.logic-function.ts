import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import { kv } from 'twenty-sdk/logic-function';
import type {
  LogicFunctionExecutionContext,
  RoutePayload,
} from 'twenty-sdk/logic-function';

import {
  MANAGE_INBOX_LOGIC_FUNCTION,
  accountIdKey,
  agentTokenKey,
  agentUserIdKey,
} from 'src/constants/universal-identifiers';
import { canManageChatwoot } from 'src/logic-functions/handlers/chatwoot/admin';
import { addEveryAgentToInbox } from 'src/logic-functions/handlers/chatwoot/identity';
import { publicInboxes } from 'src/shared/public-inboxes';
import { checkSenderOwner, senderOwnerError } from 'src/shared/twilio-sender';
import { failure } from 'src/shared/operation-errors';

// Alta y edición de los canales que se configuran con credenciales, desde los
// ajustes de la app en Twenty.
//
// La regla —refinada al construirlo— es: **lo que es un formulario de
// credenciales se reconstruye acá; lo que es un handshake OAuth con un
// proveedor se enlaza al panel de Chatwoot**. Telegram es un token; Instagram
// es un baile de OAuth con Meta que no vale la pena reimplementar.

type Operation =
  | 'listInboxes'
  | 'createInbox'
  | 'updateInbox'
  | 'deleteInbox'
  | 'ssoLink';

/**
 * Solo canales cuya alta es un formulario. `fields` son las claves que Chatwoot
 * acepta en `EDITABLE_ATTRS`; declararlas acá evita mandar basura que el
 * servidor descartaría en silencio.
 */
export const CREDENTIAL_CHANNELS = {
  telegram: {
    label: 'Telegram',
    fields: ['bot_token'] as const,
    help: 'Creá un bot con @BotFather y pegá su token. Chatwoot registra el webhook solo.',
  },
  twilio: {
    label: 'Twilio (SMS and WhatsApp)',
    fields: [
      'account_sid',
      'auth_token',
      'api_key_sid',
      'messaging_service_sid',
      'phone_number',
      'medium',
    ] as const,
    help: 'Usá API Keys en vez del auth token maestro: se revocan sin tocar la cuenta.',
  },
  line: {
    label: 'LINE',
    fields: ['line_channel_id', 'line_channel_secret', 'line_channel_token'] as const,
    help: 'Desde la consola de LINE Developers, canal de Messaging API.',
  },
  email: {
    label: 'Shared email',
    // Chatwoot valida la conexión al guardar, así que unas credenciales malas
    // se rechazan acá y no fallan en silencio más tarde.
    fields: [
      'email',
      'imap_enabled',
      'imap_address',
      'imap_port',
      'imap_login',
      'imap_password',
      'smtp_enabled',
      'smtp_address',
      'smtp_port',
      'smtp_login',
      'smtp_password',
    ] as const,
    help: 'Un buzón COMPARTIDO (soporte@, hola@). Esa dirección no puede estar además en el sync personal de Twenty: entraría dos veces en la ficha del cliente.',
  },
} as const;

/**
 * Canales que no son un formulario sino un intercambio con el proveedor:
 * autorización OAuth, verificación de dominio o de número. Se conectan en el
 * panel de Chatwoot, y desde acá solo se ofrece el enlace.
 */
export const OAUTH_CHANNELS = [
  { key: 'facebook', label: 'Facebook', path: '/settings/inboxes/new/facebook' },
  { key: 'instagram', label: 'Instagram', path: '/settings/inboxes/new/instagram' },
  { key: 'tiktok', label: 'TikTok', path: '/settings/inboxes/new/tiktok' },
  {
    key: 'whatsapp_cloud',
    label: 'WhatsApp over Meta Cloud API',
    path: '/settings/inboxes/new/whatsapp',
  },
] as const;

type ChannelKey = keyof typeof CREDENTIAL_CHANNELS;

type RequestBody = {
  operation?: Operation;
  channel?: ChannelKey;
  name?: string;
  credentials?: Record<string, string>;
  inboxId?: number;
  path?: string;
};

const call = async (
  baseUrl: string,
  token: string,
  method: string,
  path: string,
  body?: unknown,
) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'content-type': 'application/json', api_access_token: token },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const text = await response.text();
  let data: unknown = text;

  try {
    data = JSON.parse(text);
  } catch {
    // respuesta no-JSON: se propaga tal cual para poder verla
  }

  return { ok: response.ok, status: response.status, data };
};

/** Descarta cualquier clave que el canal no declare. */
const pickDeclaredFields = (
  channel: ChannelKey,
  credentials: Record<string, string>,
) => {
  const allowed = CREDENTIAL_CHANNELS[channel].fields as readonly string[];

  return Object.fromEntries(
    Object.entries(credentials).filter(
      ([key, value]) => allowed.includes(key) && value !== '',
    ),
  );
};

/**
 * Las operaciones que exigen el permiso de Aplicaciones: **todas**.
 *
 * Antes lo exigía **solo** `ssoLink`, y las otras cuatro pasaban con tener
 * sesión: cualquier miembro, con cualquier rol, y cualquier API key podía
 * llamar a `deleteInbox` (#41). Borrar un inbox en Chatwoot destruye sus
 * conversaciones en cascada —`inbox.rb` declara `dependent: :destroy_async` y
 * `DeleteObjectJob` las purga a propósito—, así que la puerta que estaba
 * abierta era la de perder un canal entero con su historial.
 *
 * `listInboxes` se quedó fuera por ser de solo lectura, con la idea de que
 * devolvía «lo mismo que la bandeja ya enseña». No era así: la llamada va con el
 * token compartido, que en Chatwoot es administrador, y a un administrador
 * Chatwoot le devuelve los secretos de cada canal (#217). Ahora exige el mismo
 * permiso que las demás —solo la usa la pantalla de ajustes, que ya lo pide— y
 * además devuelve la lista reducida de `publicInboxes`.
 */
const REQUIRES_APPLICATIONS_PERMISSION: ReadonlySet<Operation> = new Set<Operation>([
  'listInboxes',
  'ssoLink',
  'createInbox',
  'updateInbox',
  'deleteInbox',
]);

const handler = async (event: RoutePayload, context: LogicFunctionExecutionContext) => {
  const { operation, channel, name, credentials, inboxId, path } = (event.body ??
    {}) as RequestBody;

  // El permiso se comprueba **antes** que nada, incluida la cuenta: quien no
  // puede tocar canales tampoco tiene por qué saber si el workspace está
  // aprovisionado, y así la sonda de contrato de #41 mide lo mismo en CI —donde
  // no hay cuenta— que en local.
  if (
    operation !== undefined &&
    REQUIRES_APPLICATIONS_PERMISSION.has(operation) &&
    !(await canManageChatwoot(context.workspaceMemberId))
  ) {
    return failure('ADMIN_ONLY', 'The Applications permission, the one of Settings → Apps, is needed to manage the Chatwoot channels.');
  }

  const baseUrl = process.env.CHATWOOT_BASE_URL?.replace(/\/$/, '');

  if (!baseUrl) return failure('CHAT_NOT_SET_UP', 'CHATWOOT_BASE_URL is not set');

  const [accountId, agentToken] = await Promise.all([
    kv.get<number>(accountIdKey, { scope: 'WORKSPACE' }),
    kv.get<string>(agentTokenKey, { scope: 'WORKSPACE' }),
  ]);

  if (!accountId || !agentToken) {
    return failure('CHAT_NOT_SET_UP', 'This workspace has no Chatwoot account provisioned yet.');
  }

  // Enlace mágico al panel de Chatwoot, para los canales que exigen OAuth.
  // Es de un solo uso y caduca en minutos: se pide en el momento de hacer clic,
  // nunca se guarda. El permiso ya se comprobó arriba, con el resto.
  if (operation === 'ssoLink') {
    const userId = await kv.get<number>(agentUserIdKey, { scope: 'WORKSPACE' });
    const platformToken = process.env.CHATWOOT_PLATFORM_APP_TOKEN;

    if (!userId || !platformToken) {
      return failure('CHAT_NOT_SET_UP', "The workspace's Chatwoot user or the platform token is missing.");
    }

    const response = await fetch(
      `${baseUrl}/platform/api/v1/users/${userId}/login`,
      { headers: { api_access_token: platformToken } },
    );

    if (!response.ok) {
      return failure('CHATWOOT_ERROR', `Chatwoot answered ${response.status}`, { status: String(response.status) });
    }

    const { url } = (await response.json()) as { url: string };

    // Chatwoot arma esta URL con su propio FRONTEND_URL, que en desarrollo
    // puede ser un túnel (para webhooks). El navegador del agente sí resuelve
    // localhost, así que reemplazamos el origen si hay una URL pública distinta.
    const publicUrl = process.env.CHATWOOT_PUBLIC_URL?.replace(/\/$/, '');
    const finalUrl = publicUrl ? url.replace(/^https?:\/\/[^/]+/, publicUrl) : url;

    const safePath = typeof path === 'string' && path.startsWith('/settings/')
      ? path
      : '/';

    return { ok: true, url: finalUrl, path: safePath };
  }

  const inboxes = `/api/v1/accounts/${accountId}/inboxes`;

  switch (operation) {
    case 'listInboxes': {
      // Nunca la respuesta de Chatwoot tal cual: trae las credenciales de cada
      // canal (#217). Solo lo que pinta el panel.
      const listed = await call(baseUrl, agentToken, 'GET', inboxes);

      if (!listed.ok) {
        return { status: listed.status, ...failure('CHATWOOT_ERROR', `Chatwoot answered ${listed.status}`, { status: String(listed.status) }) };
      }

      return { ok: true, status: listed.status, data: publicInboxes(listed.data) };
    }

    case 'createInbox': {
      if (!channel || !(channel in CREDENTIAL_CHANNELS)) {
        return failure('CHANNEL_NOT_SUPPORTED', 'channel not supported from here');
      }

      const fields = pickDeclaredFields(channel, credentials ?? {});

      if (Object.keys(fields).length === 0) {
        return failure('INVALID_REQUEST', 'credentials are missing');
      }

      const inboxName = name?.trim() || CREDENTIAL_CHANNELS[channel].label;

      // Desde Chatwoot 4.18.0 el alta de un canal de Twilio registra el webhook
      // también con `medium: whatsapp`, y eso **reescribe el remitente en la
      // cuenta de Twilio** con la URL que esta instancia de Chatwoot tenga en su
      // `FRONTEND_URL` (#165). Si la instancia no es la pública, el número deja
      // de entregar donde lo hace hoy y nadie se entera: Twilio acepta el cambio.
      //
      // La URL se puede leer antes de escribirla, porque es la misma que viaja
      // en `callback_webhook_url` de cualquier bandeja ya apuntada. Cuesta una
      // llamada más, y solo cuando el medio es WhatsApp.
      if (channel === 'twilio' && fields.medium === 'whatsapp') {
        const known = await call(baseUrl, agentToken, 'GET', inboxes);
        const problem = senderOwnerError(
          checkSenderOwner(known.data, process.env.CHATWOOT_PUBLIC_URL),
        );

        if (problem) return problem;
      }

      // Twilio no pasa por el controlador genérico de inboxes: su lista de
      // tipos admitidos es web_widget/api/email/line/telegram/whatsapp/sms, y
      // 'sms' es Bandwidth, no Twilio. Tiene su propia ruta, que además valida
      // las credenciales contra Twilio y da de alta los webhooks al crear.
      const created =
        channel === 'twilio'
          ? await call(
              baseUrl,
              agentToken,
              'POST',
              `/api/v1/accounts/${accountId}/channels/twilio_channel`,
              { twilio_channel: { name: inboxName, ...fields } },
            )
          : await call(baseUrl, agentToken, 'POST', inboxes, {
              name: inboxName,
              channel: { type: channel, ...fields },
            });

      // Una bandeja nace sin colaboradores, y un agente que no es miembro de
      // ella recibe un 401 al responder (#76). `addToEveryInbox` solo cubre el
      // sentido contrario —un miembro nuevo entra en las bandejas que ya
      // existen—, así que el alta tiene que cerrar el suyo.
      //
      // Si esto falla no se tumba la creación: la bandeja ya existe, y el
      // barrido de `chat-reconcile` repara la pertenencia en quince minutos.
      const newInboxId = (created.data as { id?: number } | undefined)?.id;

      if (created.ok && typeof newInboxId === 'number') {
        await addEveryAgentToInbox(baseUrl, agentToken, accountId, newInboxId);
      }

      return created;
    }

    case 'updateInbox': {
      if (!inboxId || !channel || !(channel in CREDENTIAL_CHANNELS)) {
        return failure('INVALID_REQUEST', 'inboxId or channel is missing');
      }

      // Guardar el canal re-registra el webhook **en unos canales y en otros no**,
      // y la diferencia importa justo donde más duele:
      //
      // - Telegram sí: `Channel::Telegram` lleva `before_save :setup_telegram_webhook`.
      // - WhatsApp Cloud sí, por `should_auto_setup_webhooks?`.
      // - **Twilio no.** El `Channels::Twilio::WebhookSetupJob` que lo haría solo
      //   se encola desde el controlador de inboxes de *enterprise*, y nosotros
      //   corremos CE. Rotar aquí un token de Twilio deja el webhook del remitente
      //   exactamente como estaba.
      //
      // Lo que sí serviría para Twilio es `POST /inboxes/:id/register_webhook`, que
      // existe desde 4.18.0 pero rechaza las bandejas con `medium: whatsapp` — que
      // son las nuestras (#172, y el informe upstream en `docs/upstream/`).
      return call(baseUrl, agentToken, 'PATCH', `${inboxes}/${inboxId}`, {
        ...(name ? { name: name.trim() } : {}),
        channel: pickDeclaredFields(channel, credentials ?? {}),
      });
    }

    case 'deleteInbox': {
      if (!inboxId) return failure('INVALID_REQUEST', 'inboxId is missing');

      return call(baseUrl, agentToken, 'DELETE', `${inboxes}/${inboxId}`);
    }

    default:
      return failure('INVALID_REQUEST', `unknown operation: ${operation}`);
  }
};

export default defineLogicFunction({
  universalIdentifier: MANAGE_INBOX_LOGIC_FUNCTION,
  name: 'chatwoot-manage-inbox',
  description:
    'Creating and editing the Chatwoot channels that are configured with credentials, from the app settings.',
  handler,
  httpRouteTriggerSettings: {
    path: '/chatwoot/manage-inbox',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
});
