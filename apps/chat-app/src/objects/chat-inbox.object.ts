import { FieldType, defineObject } from 'twenty-sdk/define';

import {
  CHAT_INBOX_OBJECT,
  INBOX_BRAND_FIELD,
  INBOX_CHANNEL_TYPE_FIELD,
  INBOX_CHATWOOT_ID_FIELD,
  INBOX_IDENTIFIER_FIELD,
  INBOX_IS_ACTIVE_FIELD,
  INBOX_NAME_FIELD,
  INBOX_PHONE_FIELD,
  INBOX_PROVIDER_FIELD,
} from 'src/constants/universal-identifiers';

// Espejo de la bandeja (inbox) de Chatwoot.
//
// Antes de esto la bandeja vivía como texto suelto en cada conversación
// (`inboxName`), con dos consecuencias que se notaban: renombrar una bandeja en
// Chatwoot dejaba las conversaciones viejas con el nombre antiguo para siempre,
// y no había forma fiable de filtrar o contar por bandeja porque el filtro era
// una comparación de cadenas.
//
// NO se llena desde `inbox_created` / `inbox_updated`: ese presenter de Chatwoot
// no incluye ni `id` ni `name`, así que esos eventos ni se suscriben. Se esboza
// desde el `inbox: { id, name }` que anida cada evento de mensaje, y lo completa
// —canal real, teléfono, bandejas sin tráfico— la reconciliación periódica
// leyendo `GET /inboxes`. Ver `handlers/chatwoot-webhook/mirror-inbox.ts`.
//
// `brand` es lo único que no viene de Chatwoot: la marca para la que atiende
// la bandeja, escrita a mano en la vista «Canales». Es texto y no una relación
// a la plataforma de Subscriptions a propósito: así ningún manifiesto depende
// del otro. Subscriptions la lee para darle plataforma a un cliente nuevo.
export default defineObject({
  universalIdentifier: CHAT_INBOX_OBJECT,
  nameSingular: 'chatInbox',
  namePlural: 'chatInboxes',
  labelSingular: 'Inbox',
  labelPlural: 'Inboxes',
  description: 'A Chatwoot inbox: the channel the conversation comes in through',
  icon: 'IconInbox',
  isSearchable: true,
  // Lo llena solo la sincronización con Chatwoot: uno creado a mano en Twenty no
  // existe allí. Sin «+ Nuevo» para nadie; es la interfaz, no un cerrojo (#234).
  isUICreatable: false,
  labelIdentifierFieldMetadataUniversalIdentifier: INBOX_NAME_FIELD,
  fields: [
    {
      universalIdentifier: INBOX_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      description: 'What the inbox is called in Chatwoot',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: INBOX_CHATWOOT_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Chatwoot ID',
      description: 'Correlation key. It is what makes the upsert idempotent.',
      icon: 'IconHash',
      name: 'chatwootInboxId',
    },
    {
      universalIdentifier: INBOX_CHANNEL_TYPE_FIELD,
      type: FieldType.SELECT,
      label: 'Channel',
      description:
        'Normalized from Chatwoot\'s `channel_type`, which arrives as `Channel::Whatsapp` and the like.',
      icon: 'IconPlug',
      name: 'channelType',
      options: [
        {
          id: '163dc76b-a2a0-4600-be4e-467a563f6677',
          value: 'WHATSAPP',
          label: 'WhatsApp',
          position: 0,
          color: 'green',
        },
        {
          id: '6e7a8abd-6543-468a-a022-3bb4434eaac8',
          value: 'INSTAGRAM',
          label: 'Instagram',
          position: 1,
          color: 'pink',
        },
        {
          id: '1c0565c2-eb85-4769-b1fc-8040f59016b4',
          value: 'FACEBOOK',
          label: 'Facebook',
          position: 2,
          color: 'blue',
        },
        {
          id: '2c2e1f53-df10-4e39-b004-2a310f288b6e',
          value: 'EMAIL',
          label: 'Email',
          position: 3,
          color: 'gray',
        },
        {
          id: '5044c115-6118-4a22-bed9-c911701ff53f',
          value: 'TELEGRAM',
          label: 'Telegram',
          position: 4,
          color: 'sky',
        },
        {
          id: '3afae520-b322-4741-a0bf-7632df070a15',
          value: 'TIKTOK',
          label: 'TikTok',
          position: 5,
          color: 'purple',
        },
        {
          id: 'd20809d2-0bfd-44d0-b0cb-160477f60037',
          value: 'LINE',
          label: 'LINE',
          position: 6,
          color: 'grass',
        },
        {
          id: '225506d1-8861-4b5e-b857-4d166f64b78b',
          value: 'SMS',
          label: 'SMS',
          position: 7,
          color: 'amber',
        },
        {
          id: 'f01f361a-8b1a-4faa-b485-ea45fdae00a6',
          value: 'WEB_WIDGET',
          label: 'Web widget',
          position: 8,
          color: 'turquoise',
        },
        {
          id: '778e9b48-3e74-4387-ab37-880bf00add48',
          value: 'API',
          label: 'API',
          position: 9,
          color: 'bronze',
        },
        {
          id: 'e3e8ba03-30f6-4e3a-8a0a-8b6d03a38c3b',
          value: 'OTHER',
          label: 'Other',
          position: 10,
          color: 'gray',
        },
      ],
    },
    {
      universalIdentifier: INBOX_PHONE_FIELD,
      type: FieldType.TEXT,
      label: 'Number',
      description: 'Associated number, on the inboxes that have one (WhatsApp, SMS)',
      icon: 'IconPhone',
      name: 'phoneNumber',
    },
    // Provider e identificador existen para la tabla «Channels»: con solo
    // `channelType`, un WhatsApp de Twilio y uno de Meta se ven iguales, y un
    // bot de Telegram sale sin nada que diga cuál es. Los dos los escribe la
    // reconciliación desde `GET /inboxes`; el webhook no los trae.
    {
      universalIdentifier: INBOX_PROVIDER_FIELD,
      type: FieldType.SELECT,
      label: 'Provider',
      description:
        'Who delivers the messages: Twilio, Meta\'s WhatsApp Cloud, 360dialog, or the channel itself when there is no middleman.',
      icon: 'IconCloud',
      name: 'provider',
      options: [
        { id: '9bcb7b48-5732-49ad-88cb-3bf2a5fde36c', value: 'TWILIO', label: 'Twilio', position: 0, color: 'red' },
        { id: '2511ad78-dee5-4bc6-abf4-0cda3354a13a', value: 'WHATSAPP_CLOUD', label: 'WhatsApp Cloud (Meta)', position: 1, color: 'green' },
        { id: '5e5182fa-3f7e-4b1c-977c-0dfd397041e4', value: 'DIALOG_360', label: '360dialog', position: 2, color: 'turquoise' },
        { id: 'e2f64816-62e1-4772-a3f3-29256c5a7a43', value: 'TELEGRAM', label: 'Telegram', position: 3, color: 'sky' },
        { id: 'f730a52e-0bfe-495d-9924-969624e517dc', value: 'FACEBOOK', label: 'Facebook', position: 4, color: 'blue' },
        { id: 'ed369332-9046-4d99-b18c-5a37b3dd5dba', value: 'INSTAGRAM', label: 'Instagram', position: 5, color: 'pink' },
        { id: '23ed6199-d346-465d-adfb-f21bc6a44b8b', value: 'TIKTOK', label: 'TikTok', position: 6, color: 'purple' },
        { id: 'fd9f161c-d486-4e3d-a4b7-33cc8c993b1e', value: 'LINE', label: 'LINE', position: 7, color: 'grass' },
        { id: '04b39e53-eed9-407c-8150-b6c5ee89d0cf', value: 'EMAIL', label: 'Email', position: 8, color: 'gray' },
        { id: '769fb7a8-cae0-41d5-8d11-acde4d51806a', value: 'WEB_WIDGET', label: 'Web widget', position: 9, color: 'amber' },
        { id: '00904269-667d-4d16-8e60-fc276a8f4ab6', value: 'API', label: 'API', position: 10, color: 'bronze' },
        { id: '55914bd6-aac7-4cef-a951-5f5e686b3ae2', value: 'OTHER', label: 'Other', position: 11, color: 'gray' },
      ],
    },
    {
      universalIdentifier: INBOX_IDENTIFIER_FIELD,
      type: FieldType.TEXT,
      label: 'Identifier',
      description:
        'How a customer reaches it: the number, the bot\'s @, the email address or the widget\'s domain.',
      icon: 'IconAt',
      name: 'identifier',
    },
    {
      universalIdentifier: INBOX_IS_ACTIVE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Active',
      description:
        'Turned off when the inbox disappears from Chatwoot, instead of deleting the record: old conversations still point at something.',
      icon: 'IconPower',
      name: 'isActive',
      defaultValue: true,
    },
    {
      universalIdentifier: INBOX_BRAND_FIELD,
      type: FieldType.TEXT,
      label: 'Brand',
      description:
        'The brand this inbox answers for, as its code (for example ENLINEA). Set by hand: the sweep never touches it. Subscriptions gives the customers who write here that platform.',
      icon: 'IconBuildingStore',
      name: 'brand',
    },
  ],
});
