import {
  FieldType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import {
  CHAT_INBOX_OBJECT,
  CHAT_WHATSAPP_TEMPLATE_OBJECT,
  TEMPLATES_ON_INBOX_FIELD,
  TEMPLATE_BODY_FIELD,
  TEMPLATE_CATEGORY_FIELD,
  TEMPLATE_CHATWOOT_KEY_FIELD,
  TEMPLATE_EXAMPLE_VALUES_FIELD,
  TEMPLATE_FOOTER_FIELD,
  TEMPLATE_FORMAT_NAMED,
  TEMPLATE_FORMAT_POSITIONAL,
  TEMPLATE_HEADER_FORMAT_FIELD,
  TEMPLATE_INBOX_FIELD,
  TEMPLATE_LANGUAGE_FIELD,
  TEMPLATE_LAST_SYNCED_AT_FIELD,
  TEMPLATE_NAME_FIELD,
  TEMPLATE_PARAMETER_FORMAT_FIELD,
  TEMPLATE_PROVIDER_FIELD,
  TEMPLATE_PROVIDER_META,
  TEMPLATE_PROVIDER_TWILIO,
  TEMPLATE_SEND_LIMITATION_FIELD,
  TEMPLATE_STATUS_APPROVED,
  TEMPLATE_STATUS_FIELD,
  TEMPLATE_STATUS_REMOVED,
  TEMPLATE_VARIABLE_COUNT_FIELD,
  TEMPLATE_VARIABLE_NAMES_FIELD,
} from 'src/constants/universal-identifiers';

// Catálogo de plantillas aprobadas de WhatsApp, espejado desde Chatwoot.
//
// POR QUÉ UN OBJETO Y NO UNA LLAMADA
// Un paso de workflow no puede pedirle nada a Chatwoot mientras el dueño lo
// configura: el formulario del paso es estático (ver docs/pendientes.md), y lo
// único que sabe dibujar para «elegir una plantilla» es un selector de
// registros. Así que las plantillas tienen que ser registros. De paso, la ficha
// de cada una enseña su cuerpo y sus variables numeradas, que es lo que el
// dueño mira al rellenar los huecos del paso.
//
// Se espejan solo las **aprobadas** —las demás no se pueden enviar— y una que
// deja de estarlo no se borra: pasa a REMOVED, porque un paso de workflow puede
// seguir apuntándola y conviene que el error diga «retirada», no «no existe».
//
// Dos proveedores, una forma: Meta (Cloud API y 360dialog, `message_templates`)
// y Twilio (`content_templates`). `handlers/chatwoot/templates.ts` normaliza.
export default defineObject({
  universalIdentifier: CHAT_WHATSAPP_TEMPLATE_OBJECT,
  nameSingular: 'chatWhatsappTemplate',
  namePlural: 'chatWhatsappTemplates',
  labelSingular: 'WhatsApp template',
  labelPlural: 'WhatsApp templates',
  description:
    'An approved WhatsApp template belonging to an inbox, mirrored from Chatwoot. It is what a workflow picks to reach a customer outside the 24-hour window.',
  icon: 'IconTemplate',
  isSearchable: true,
  isUICreatable: false,
  labelIdentifierFieldMetadataUniversalIdentifier: TEMPLATE_NAME_FIELD,
  fields: [
    {
      universalIdentifier: TEMPLATE_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      description: 'The template\'s technical name, exactly as Meta or Twilio approved it.',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: TEMPLATE_LANGUAGE_FIELD,
      type: FieldType.TEXT,
      label: 'Language',
      description: 'The template\'s language code (`es`, `es_ES`, `en_US`). It has to match on send.',
      icon: 'IconLanguage',
      name: 'language',
    },
    {
      universalIdentifier: TEMPLATE_CATEGORY_FIELD,
      type: FieldType.TEXT,
      label: 'Category',
      description: 'UTILITY, MARKETING or AUTHENTICATION, as the provider classified it.',
      icon: 'IconTag',
      name: 'category',
    },
    {
      universalIdentifier: TEMPLATE_STATUS_FIELD,
      type: FieldType.SELECT,
      label: 'Status',
      description: 'Only approved ones can be sent. REMOVED: it is no longer in the provider\'s catalog.',
      icon: 'IconProgress',
      name: 'status',
      defaultValue: "'APPROVED'",
      options: [
        { id: TEMPLATE_STATUS_APPROVED, value: 'APPROVED', label: 'Approved', position: 0, color: 'green' },
        { id: TEMPLATE_STATUS_REMOVED, value: 'REMOVED', label: 'Withdrawn', position: 1, color: 'gray' },
      ],
    },
    {
      universalIdentifier: TEMPLATE_PARAMETER_FORMAT_FIELD,
      type: FieldType.SELECT,
      label: 'Variable format',
      description: 'Positional ({{1}}, {{2}}…) or named ({{name}}). It decides how the slots are filled.',
      icon: 'IconBraces',
      name: 'parameterFormat',
      defaultValue: "'POSITIONAL'",
      options: [
        { id: TEMPLATE_FORMAT_POSITIONAL, value: 'POSITIONAL', label: 'Positional', position: 0, color: 'blue' },
        { id: TEMPLATE_FORMAT_NAMED, value: 'NAMED', label: 'Named', position: 1, color: 'purple' },
      ],
    },
    {
      universalIdentifier: TEMPLATE_PROVIDER_FIELD,
      type: FieldType.SELECT,
      label: 'Provider',
      icon: 'IconPlug',
      name: 'provider',
      isNullable: true,
      options: [
        { id: TEMPLATE_PROVIDER_META, value: 'META', label: 'Meta / 360dialog', position: 0, color: 'green' },
        { id: TEMPLATE_PROVIDER_TWILIO, value: 'TWILIO', label: 'Twilio', position: 1, color: 'red' },
      ],
    },
    {
      universalIdentifier: TEMPLATE_BODY_FIELD,
      type: FieldType.TEXT,
      label: 'Body',
      description: 'The template\'s text with its slots, exactly as the customer will see it.',
      icon: 'IconMessage',
      name: 'bodyText',
    },
    {
      universalIdentifier: TEMPLATE_HEADER_FORMAT_FIELD,
      type: FieldType.TEXT,
      label: 'Header',
      description: 'The header\'s format if it has one: TEXT, IMAGE, VIDEO, DOCUMENT.',
      icon: 'IconHeading',
      name: 'headerFormat',
    },
    {
      universalIdentifier: TEMPLATE_FOOTER_FIELD,
      type: FieldType.TEXT,
      label: 'Footer',
      icon: 'IconBlockquote',
      name: 'footerText',
    },
    {
      universalIdentifier: TEMPLATE_SEND_LIMITATION_FIELD,
      type: FieldType.TEXT,
      label: 'Not sendable from Twenty',
      description:
        'Why neither the inbox nor the workflow step can send it: an image header, a variable in the header or in a button, a one-time code. Empty: it can be sent. Reconciliation computes it.',
      icon: 'IconBan',
      name: 'sendLimitation',
    },
    {
      universalIdentifier: TEMPLATE_VARIABLE_NAMES_FIELD,
      type: FieldType.ARRAY,
      label: 'Variables',
      description: 'The body\'s slots, in order: 1, 2, 3… or their names. It is what the workflow step has to fill, in that order.',
      icon: 'IconListNumbers',
      name: 'variableNames',
      isNullable: true,
    },
    {
      universalIdentifier: TEMPLATE_VARIABLE_COUNT_FIELD,
      type: FieldType.NUMBER,
      label: 'Variable count',
      icon: 'IconHash',
      name: 'variableCount',
      isNullable: true,
    },
    {
      universalIdentifier: TEMPLATE_EXAMPLE_VALUES_FIELD,
      type: FieldType.ARRAY,
      label: 'Example values',
      description: 'The examples the template was approved with, one per variable.',
      icon: 'IconQuote',
      name: 'exampleValues',
      isNullable: true,
    },
    {
      universalIdentifier: TEMPLATE_INBOX_FIELD,
      type: FieldType.RELATION,
      label: 'Inbox',
      description: 'The WhatsApp inbox it belongs to; it is sent from there.',
      icon: 'IconInbox',
      name: 'chatInbox',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier: CHAT_INBOX_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier: TEMPLATES_ON_INBOX_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'chatInboxId',
      },
    },
    {
      universalIdentifier: TEMPLATE_LAST_SYNCED_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Last sync',
      icon: 'IconRefresh',
      name: 'lastSyncedAt',
      isAuditLogged: false,
      isNullable: true,
    },
    {
      universalIdentifier: TEMPLATE_CHATWOOT_KEY_FIELD,
      type: FieldType.TEXT,
      label: 'Chatwoot key',
      description: 'inbox:name:language. Correlation key; it carries a unique index.',
      icon: 'IconKey',
      name: 'chatwootKey',
    },
  ],
});
