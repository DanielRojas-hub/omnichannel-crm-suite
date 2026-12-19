import { FieldType, defineObject } from 'twenty-sdk/define';

import {
  CANNED_CHATWOOT_ID_FIELD,
  CANNED_CONTENT_FIELD,
  CANNED_LAST_SYNCED_AT_FIELD,
  CANNED_SHORT_CODE_FIELD,
  CANNED_SYNC_ERROR_FIELD,
  CHAT_CANNED_RESPONSE_OBJECT,
} from 'src/constants/universal-identifiers';

// Canned responses: el texto que el agente inserta desde el composer, con el
// botón que hay junto a «Enviar» (hasta el 2026-09-26, escribiendo `/`).
//
// Hasta F12 el CRM solo las **consumía** (`chat-list-canned-responses`); crearlas
// obligaba a entrar en Chatwoot. Ahora se crean y editan aquí, con el «+» de
// cualquier objeto, y viajan a Chatwoot por evento de base de datos
// (`chat-push-canned-response-*`). Lo que alguien edite en el panel de Chatwoot
// vuelve por la reconciliación cada quince minutos.
//
// Chatwoot exige `short_code` único por cuenta: si choca, el error queda en
// `syncError` y a la vista, en vez de perderse en un log.
export default defineObject({
  universalIdentifier: CHAT_CANNED_RESPONSE_OBJECT,
  nameSingular: 'chatCannedResponse',
  namePlural: 'chatCannedResponses',
  labelSingular: 'Canned response',
  labelPlural: 'Canned responses',
  description:
    'A ready-made text the agent inserts from the composer’s canned responses button. Created here and synced to Chatwoot.',
  icon: 'IconBolt',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: CANNED_SHORT_CODE_FIELD,
  fields: [
    {
      universalIdentifier: CANNED_SHORT_CODE_FIELD,
      type: FieldType.TEXT,
      label: 'Shortcut',
      description: 'Its short name, like `hello`: the composer lists it first, and in Chatwoot it is what goes after the slash. No spaces; unique per account.',
      icon: 'IconSlash',
      name: 'shortCode',
    },
    {
      universalIdentifier: CANNED_CONTENT_FIELD,
      type: FieldType.TEXT,
      label: 'Text',
      description: 'What gets inserted. It accepts Chatwoot variables such as {{contact.name}}, resolved on send.',
      icon: 'IconMessage',
      name: 'content',
      universalSettings: { displayedMaxRows: 6 },
    },
    {
      universalIdentifier: CANNED_CHATWOOT_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Chatwoot ID',
      description: 'Correlation key. Empty until the record reaches Chatwoot.',
      icon: 'IconHash',
      name: 'chatwootCannedResponseId',
      isAuditLogged: false,
      isNullable: true,
      isUIEditable: false,
    },
    {
      universalIdentifier: CANNED_LAST_SYNCED_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Last sync',
      icon: 'IconRefresh',
      name: 'lastSyncedAt',
      isAuditLogged: false,
      isNullable: true,
      isUIEditable: false,
    },
    {
      universalIdentifier: CANNED_SYNC_ERROR_FIELD,
      type: FieldType.TEXT,
      label: 'Sync error',
      description: 'What Chatwoot answered the last time this failed; empty when it is up to date.',
      icon: 'IconAlertTriangle',
      name: 'syncError',
      isAuditLogged: false,
      isUIEditable: false,
    },
  ],
});
