import { useCallback, useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineSettingsFrontComponent } from 'twenty-sdk/define';
// El mapa de canales se declara en el módulo, antes de saber el idioma: sus
// textos van como descriptores (`msg`) y se resuelven al pintar con `t`.
import { msg, t } from 'twenty-sdk/front-component';
import { Callout, Section } from 'twenty-ui/components';
import { IconPlus, IconRefresh, IconTrash } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';

import { SETTINGS_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import { ChannelAvatar } from 'src/ui/ChannelIcon';
import { ChatwootLink } from 'src/ui/ChatwootLink';
import { channelLabel, channelOf } from 'src/ui/chat-format';
import { Muted, Select, TextInput } from 'src/ui/chat-fields';
import { SectionHeader } from 'src/ui/section-header';
import { styled } from 'src/ui/chat-styled';
import {
  SettingsActions,
  SettingsColumn,
  SettingsField,
  SettingsFields,
  SettingsList,
  type SettingsRow,
} from 'src/ui/settings-kit';
import { T } from 'src/ui/chat-tokens';
import { sayOperationError } from 'src/ui/operation-errors';

// Ajustes del módulo Chat, dentro de Apps → Chat → Settings.
//
// Reconstruye el alta de los canales que son **un formulario de credenciales**.
// Los que exigen un handshake OAuth con el proveedor —Instagram, Facebook,
// TikTok, email con Google o Microsoft— no se reconstruyen: reimplementar ese
// baile es un proyecto en sí mismo, y para eso está el enlace al panel de
// Chatwoot.
//
// Va con los tokens del sistema de diseño (chat-tokens.ts) y con el `Button`
// de twenty-ui, como la bandeja, y no con una paleta propia en hexadecimal:
// es la pantalla donde un administrador conecta y borra canales, y se veía
// como una pantalla de otro producto (#53). Las trampas del tema dentro del
// sandbox —`useTheme()` vacío, `var(...)` descartado en estilos inline— están
// contadas en chat-tokens.ts y chat-styled.ts; conviene leerlas antes de tocar.

type ChannelKey = 'telegram' | 'twilio' | 'line' | 'email';

const CHANNELS: Record<
  ChannelKey,
  {
    label: string;
    help: ReturnType<typeof msg>;
    fields: { key: string; label: ReturnType<typeof msg>; secret?: boolean; placeholder?: string }[];
  }
> = {
  telegram: {
    label: 'Telegram',
    help: msg('Create a bot with @BotFather and paste its token. Chatwoot registers the webhook by itself on save.'),
    fields: [{ key: 'bot_token', label: msg('Bot token'), secret: true, placeholder: '123456789:AAF…' }],
  },
  twilio: {
    label: 'Twilio · SMS and WhatsApp',
    help: msg('Use API Keys instead of the master auth token: they are revoked without touching the account.'),
    fields: [
      { key: 'account_sid', label: msg('Account SID'), placeholder: 'AC…' },
      { key: 'auth_token', label: msg('Auth token or API key secret'), secret: true },
      { key: 'phone_number', label: msg('Number'), placeholder: '+54911…' },
      { key: 'medium', label: msg('Medium (sms or whatsapp)'), placeholder: 'sms' },
    ],
  },
  line: {
    label: 'LINE',
    help: msg('From the LINE Developers console, in the Messaging API channel.'),
    fields: [
      { key: 'line_channel_id', label: msg('Channel ID') },
      { key: 'line_channel_secret', label: msg('Channel secret'), secret: true },
      { key: 'line_channel_token', label: msg('Channel token'), secret: true },
    ],
  },
  email: {
    label: 'Shared email',
    help: msg('A SHARED mailbox (support@, hello@). That address cannot also be in Twenty\'s personal sync: it would land twice on the customer\'s record.'),
    fields: [
      { key: 'email', label: msg('Address'), placeholder: 'soporte@empresa.com' },
      { key: 'imap_enabled', label: msg('IMAP enabled (true)'), placeholder: 'true' },
      { key: 'imap_address', label: msg('IMAP server'), placeholder: 'imap.gmail.com' },
      { key: 'imap_port', label: msg('IMAP port'), placeholder: '993' },
      { key: 'imap_login', label: msg('IMAP user') },
      { key: 'imap_password', label: msg('IMAP password'), secret: true },
      { key: 'smtp_enabled', label: msg('SMTP enabled (true)'), placeholder: 'true' },
      { key: 'smtp_address', label: msg('SMTP server'), placeholder: 'smtp.gmail.com' },
      { key: 'smtp_port', label: msg('SMTP port'), placeholder: '587' },
      { key: 'smtp_login', label: msg('SMTP user') },
      { key: 'smtp_password', label: msg('SMTP password'), secret: true },
    ],
  },
};

const OAUTH_CHANNELS = [
  { label: 'Facebook', path: '/settings/inboxes/new/facebook' },
  { label: 'Instagram', path: '/settings/inboxes/new/instagram' },
  { label: 'TikTok', path: '/settings/inboxes/new/tiktok' },
  { label: 'WhatsApp via Meta Cloud API', path: '/settings/inboxes/new/whatsapp' },
];

type Inbox = { id: number; name: string; channel_type?: string; medium?: string };

/**
 * El canal de una bandeja, afinado con `medium`.
 *
 * Twilio sirve SMS y WhatsApp **con la misma clase** —`Channel::TwilioSms`— y
 * lo que los distingue no viaja en el webhook, así que el espejo asume SMS
 * (ver `src/shared/channel.ts`). Aquí no hace falta asumir: `listInboxes` trae
 * `medium` —es uno de los cuatro campos que deja pasar `publicInboxes`, junto a
 * id, nombre y tipo; los secretos del canal se quedan en el servidor (#217)—,
 * así que una bandeja de WhatsApp por Twilio se lee como WhatsApp y no como
 * SMS, que es lo que salía en esta lista.
 */
const canalDeLaBandeja = (inbox: Inbox): string | null => {
  if (inbox.medium === 'whatsapp') return 'WHATSAPP';
  if (inbox.medium === 'sms') return 'SMS';

  return channelOf({ channel: inbox.channel_type ?? null, chatInbox: null });
};

const nombreDelCanal = (inbox: Inbox): string =>
  inbox.medium === 'whatsapp'
    ? 'WhatsApp'
    : inbox.medium === 'sms'
      ? 'SMS'
      : channelLabel(inbox.channel_type ?? null);

// ── estilos ────────────────────────────────────────────────────────────────

/**
 * El aviso de que desconectar borra las conversaciones, con sus dos botones.
 *
 * Se queda en la fila y no en un `Modal` porque `Modal` no pinta nada dentro del
 * sandbox: es un portal, medido en la fase 0. Lo que sí es de Twenty es el
 * color, `font.color.danger`, en vez del rojo de la paleta.
 */
const Confirm = styled.span`
  display: flex;
  align-items: center;
  gap: ${T.space(2)};
  color: ${T.font.danger};
  font-size: ${T.font.md};
`;

/** Un aviso o un resultado al pie de una sección. */
const Result = styled.div`
  margin-top: ${T.space(3)};
`;

// ── panel ──────────────────────────────────────────────────────────────────

const SettingsPanel = () => {
  const [inboxes, setInboxes] = useState<Inbox[]>([]);
  const [channel, setChannel] = useState<ChannelKey>('telegram');
  const [name, setName] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  /** El enlace resuelto de cada destino de Chatwoot, por su ruta. */
  const [ssoUrls, setSsoUrls] = useState<Record<string, string>>({});

  const post = useCallback(async (body: Record<string, unknown>) => {
    const client = new RestApiClient();

    return (await client.post('/s/chatwoot/manage-inbox', body)) as {
      ok?: boolean;
      error?: string;
      code?: string;
      params?: Record<string, string>;
      data?: any;
    };
  }, []);

  const refresh = useCallback(async () => {
    const result = await post({ operation: 'listInboxes' });

    if (result.ok === false) {
      setMessage({ kind: 'bad', text: sayOperationError(result, t('The channels could not be read')) });

      return;
    }

    setInboxes(result.data?.payload ?? []);
  }, [post]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // La tabla «Canales» sale del espejo, y el espejo de las bandejas solo lo
  // pone al día la reconciliación, cada quince minutos: sin esto, un canal
  // recién conectado no aparece allí hasta el siguiente barrido. Se lanza sin
  // esperarla ni bloquear el panel porque repasa también conversaciones y
  // puede tardar; si falla, el cron la repite, así que no se dice nada.
  const reconcileSoon = useCallback(() => {
    new RestApiClient().post('/s/chat/reconcile', {}).catch(() => undefined);
  }, []);

  const create = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await post({
        operation: 'createInbox',
        channel,
        name,
        credentials: values,
      });

      if (result.ok === false || result.data?.errors) {
        setMessage({
          kind: 'bad',
          text: sayOperationError(result, (typeof result.data === 'string' ? result.data : JSON.stringify(result.data)).slice(0, 240)),
        });
      } else {
        setMessage({
          kind: 'ok',
          text: t('Channel {channel} connected. It shows up in «Channels» in a few seconds.', {
            channel: CHANNELS[channel].label,
          }),
        });
        setValues({});
        setName('');
        refresh();
        reconcileSoon();
      }
    } finally {
      setBusy(false);
    }
  };

  /**
   * Pide el enlace mágico en el momento del clic. Es de un solo uso y caduca en
   * minutos, así que guardarlo no serviría de nada.
   */
  /**
   * Resuelve el enlace de un solo uso a un sitio de Chatwoot.
   *
   * No pone `busy` ni pinta errores: corre solo (al montar y al apuntar un
   * enlace), y un fallo aquí no es algo que el administrador haya pedido. Si no
   * sale, el enlace se queda apagado y no promete un clic que no lleva a
   * ninguna parte.
   */
  const resolverEnlace = useCallback(async (path: string) => {
    const result = await post({ operation: 'ssoLink', path });

    if (result.ok === false || !(result as { url?: string }).url) return;

    const base = (result as unknown as { url: string }).url;
    const separator = base.includes('?') ? '&' : '?';

    setSsoUrls((previo) => ({
      ...previo,
      [path]: `${base}${separator}redirect_to=${encodeURIComponent(path)}`,
    }));
  }, []);

  /**
   * Qué canal está esperando confirmación de borrado.
   *
   * Borrar un inbox en Chatwoot destruye **todas sus conversaciones** en
   * cascada, y no se deshace. Antes esto era un clic en un icono de trece
   * píxeles, sin preguntar (#41). Es un estado y no un `window.confirm` porque
   * dentro del sandbox no hay ventana; y es inline y no un modal porque
   * `createPortal` no pinta nada ahí dentro (ADR-0001).
   */
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  /**
   * Plantillas de WhatsApp: pedirle a Chatwoot que baje el catálogo del
   * proveedor y espejar lo aprobado. Es lo que un dueño hace después de aprobar
   * una plantilla nueva en Meta o Twilio, para no esperar a la reconciliación.
   */
  const [templates, setTemplates] = useState<{ ok: boolean; text: string } | null>(null);

  const syncTemplates = async () => {
    setBusy(true);
    setTemplates(null);
    try {
      const result = (await new RestApiClient().post('/s/chat/sync-templates', {})) as {
        ok?: boolean;
        error?: string;
        requested?: number;
        inboxes?: number;
        checked?: number;
        updated?: number;
        removed?: number;
      };

      setTemplates({
        ok: result.ok !== false,
        text:
          result.ok === false
          ? sayOperationError(result, t('The templates could not be synced'))
          : t(
              'Requested from {requested} inbox(es). Mirrored {checked} approved templates from {inboxes} WhatsApp inbox(es): {updated} up to date, {removed} withdrawn. Whatever the provider returns later comes in with the next reconciliation.',
              {
                requested: result.requested ?? 0,
                checked: result.checked ?? 0,
                inboxes: result.inboxes ?? 0,
                updated: result.updated ?? 0,
                removed: result.removed ?? 0,
              },
            ),
      });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (inbox: Inbox) => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await post({ operation: 'deleteInbox', inboxId: inbox.id });

      // `ok: false` viene de dos sitios y los dos importan: la propia función
      // —sin permiso— y Chatwoot —un 404 de un canal que ya no existe—. Antes se
      // refrescaba sin mirar, y una negativa se leía como un borrado.
      if (result.ok === false) {
        setMessage({
          kind: 'bad',
          text: sayOperationError(result, (typeof result.data === 'string' ? result.data : JSON.stringify(result.data)).slice(0, 240)),
        });

        return;
      }

      setMessage({ kind: 'ok', text: t('Channel {name} disconnected.', { name: inbox.name }) });
      refresh();
      reconcileSoon();
    } finally {
      setConfirmingId(null);
      setBusy(false);
    }
  };

  const field = (label: string, node: React.ReactNode) => (
    <SettingsField key={label} label={label}>
      {node}
    </SettingsField>
  );

  /**
   * Los enlaces a Chatwoot, resueltos al abrir el panel.
   *
   * Son cinco llamadas y se hacen una vez: sin ellas el botón no tendría a
   * dónde ir hasta que alguien le pasara el cursor por encima, y un botón que
   * no responde al primer clic es peor que uno que tarda medio segundo en
   * nacer. Al apuntarlo se vuelve a pedir, porque el enlace es de un solo uso.
   */
  useEffect(() => {
    void resolverEnlace('/');

    for (const oauth of OAUTH_CHANNELS) void resolverEnlace(oauth.path);
  }, [resolverEnlace]);

  const inboxRows: SettingsRow[] = inboxes.map((inbox) => ({
    key: inbox.id,
    label: inbox.name,
    // El nombre del canal y no el de la clase: Chatwoot manda
    // `Channel::TwilioSms`, que es jerga suya. El icono, el mismo que la bandeja
    // y la cabecera del hilo.
    description: nombreDelCanal(inbox),
    left: <ChannelAvatar channel={canalDeLaBandeja(inbox)} title={nombreDelCanal(inbox)} />,
    right:
      confirmingId === inbox.id ? (
        <Confirm>
          Se borran sus conversaciones en Chatwoot. No se deshace.
          <Button
            variant="solid"
            color="danger"
            size="sm"
            disabled={busy}
            onClick={() => remove(inbox)}>{busy ? t('Deleting…') : t('Delete')}</Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => setConfirmingId(null)}>Cancelar</Button>
        </Confirm>
      ) : (
        <Button
          startIcon={<IconTrash />}
          aria-label={`Desconectar ${inbox.name}`}
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => setConfirmingId(inbox.id)}
        />
      ),
  }));

  return (
    <SettingsColumn>
      <Section.Root>
        {/* El botón va en su propia fila y no en el `adornment` del título.
            Twenty usa ese hueco para insignias pequeñas —`OrganizationAdornment`,
            un icono con tooltip— y su contenedor es un flex sin `wrap`: con un
            botón ancho, por debajo de unos 600 px el título se partía en dos
            líneas y el botón se salía por la derecha. Visto a 560 px. */}
        <SectionHeader
          title={t('Connected channels')}
          description={t('What this app has mirrored from Chatwoot.')}
        />

        {inboxes.length === 0 ? <Muted>{t('There are none yet.')}</Muted> : <SettingsList rows={inboxRows} />}

        <SettingsActions>
          <ChatwootLink
            label={t('Open the Chatwoot panel')}
            href={ssoUrls['/'] ?? null}
            onPrefetch={() => void resolverEnlace('/')}
          />
        </SettingsActions>
      </Section.Root>

      <Section.Root>
        <SectionHeader title={t('Connect a channel')} description={t(CHANNELS[channel].help)} />

        <SettingsFields>
          {field(
            t('Channel'),
            <Select
              value={channel}
              disabled={busy}
              onChange={(event) => {
                setChannel(event.target.value as ChannelKey);
                setValues({});
              }}
            >
              {Object.entries(CHANNELS).map(([key, config]) => (
                <option key={key} value={key}>
                  {config.label}
                </option>
              ))}
            </Select>,
          )}
          {field(
            t('Inbox name'),
            <TextInput
              value={name}
              disabled={busy}
              onChange={(event) => setName(event.target.value)}
              placeholder={CHANNELS[channel].label}
            />,
          )}
          {CHANNELS[channel].fields.map((f) =>
            field(
              t(f.label),
              <TextInput
                value={values[f.key] ?? ''}
                type={f.secret ? 'password' : 'text'}
                placeholder={f.placeholder}
                disabled={busy}
                onChange={(event) =>
                  setValues((previous) => ({ ...previous, [f.key]: event.target.value }))
                }
              />,
            ),
          )}
        </SettingsFields>

        <SettingsActions>
          <Button
            startIcon={<IconPlus />}
            variant="solid"
            color="accent"
            disabled={busy}
            onClick={create}>{busy ? t('Saving…') : t('Connect')}</Button>
        </SettingsActions>

        {message !== null && (
          <Result>
            <Callout variant={message.kind === 'ok' ? 'success' : 'error'} title={message.text} description="" />
          </Result>
        )}
      </Section.Root>

      <Section.Root>
        <SectionHeader
          title={t('WhatsApp templates')}
          description={t(
            'Each WhatsApp inbox’s approved templates are mirrored into the CRM: a workflow picks one to notify a customer, and the inbox offers them with the button next to Send in WhatsApp conversations, which is the only thing that can be sent once the 24 h window is closed. Chatwoot pulls Meta’s every three hours; Twilio’s, only when this is pressed. They are approved in Meta or Twilio, not here.',
          )}
        />
        <SettingsActions>
          <Button
            startIcon={<IconRefresh />}
            variant="outline"
            disabled={busy}
            onClick={syncTemplates}>{busy ? t('Syncing…') : t('Sync templates')}</Button>
        </SettingsActions>
        {templates !== null && (
          <Result>
            <Callout variant={templates.ok ? 'success' : 'error'} title={templates.text} description="" />
          </Result>
        )}
      </Section.Root>

      <Section.Root>
        <SectionHeader
          title={t('Channels connected inside Chatwoot')}
          description={t(
            'These are not a credentials form but an exchange with the provider: OAuth authorization and domain or number verification. Reimplementing it would add nothing to the CRM, so they are done once from Chatwoot’s own panel — which opens already signed in, with no second password.',
          )}
        />
        <SettingsActions>
          {OAUTH_CHANNELS.map((oauth) => (
            <ChatwootLink
              key={oauth.label}
              label={oauth.label}
              href={ssoUrls[oauth.path] ?? null}
              onPrefetch={() => void resolverEnlace(oauth.path)}
            />
          ))}
        </SettingsActions>

      </Section.Root>
    </SettingsColumn>
  );
};

// POR QUÉ YA NO HAY `ThemeProvider` AQUÍ
//
// Porque no hacía falta y hacía daño. Medido el 2026-09-11 con la sonda de la
// fase 0, con la hoja de `twenty-ui` ya cargada: el `Button` sale **idéntico
// con y sin** proveedor —mismo azul, mismo radio de 8, misma altura de 32—,
// porque el color lo dan las variables CSS que el host define en `:root` y a
// las que nuestras hojas llegan igual. Lo único que cambiaba el proveedor era
// el tamaño de los iconos que un componente dimensiona desde
// `theme.icon.size.*`: **179 px en vez de 14**, que es la trampa nº 2 de
// docs/design-backlog.md provocada por el propio proveedor.
//
// Lo que decía el comentario que había aquí —que sin él el tema oscuro pintaba
// mal— era el síntoma de la hoja que faltaba: sin una sola regla, lo de
// `twenty-ui` se quedaba con lo que le diera el ambiente. Ver
// docs/front-sonda-componentes.md §2.
const SettingsWithStylesheet = () => (
  <>
    <SettingsPanel />
  </>
);

export default defineSettingsFrontComponent({
  universalIdentifier: SETTINGS_FRONT_COMPONENT,
  name: 'Chat settings',
  description: 'Connect Chatwoot channels from Twenty.',
  component: SettingsWithStylesheet,
});
