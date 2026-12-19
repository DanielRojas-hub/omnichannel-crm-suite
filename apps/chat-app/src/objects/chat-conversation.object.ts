import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineObject,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER,
  CHAT_CONTACT_OBJECT,
  CHAT_INBOX_OBJECT,
  CHAT_TEAM_OBJECT,
  CONVERSATIONS_ASSIGNED_ON_MEMBER_FIELD,
  CONVERSATIONS_ON_COMPANY_FIELD,
  CONVERSATIONS_ON_CONTACT_FIELD,
  CONVERSATIONS_ON_INBOX_FIELD,
  CONVERSATIONS_ON_OPPORTUNITY_FIELD,
  CONVERSATIONS_ON_PERSON_FIELD,
  CONVERSATIONS_ON_TEAM_FIELD,
  CONV_ADDITIONAL_ATTRS_FIELD,
  CONV_AGENT_LAST_SEEN_FIELD,
  CONV_CHANNEL_FIELD,
  CONV_ASSIGNEE_FIELD,
  CONV_ASSIGNEE_MEMBER_FIELD,
  CONV_CAN_REPLY_FIELD,
  CONV_IS_LIVE_FIELD,
  CONV_CHATWOOT_ID_FIELD,
  CONV_COMPANY_FIELD,
  CONV_CONTACT_FIELD,
  CONV_CONTACT_NAME_FIELD,
  CONV_CUSTOM_ATTRS_FIELD,
  CONV_DISPLAY_ID_FIELD,
  CONV_FIRST_REPLY_AT_FIELD,
  CONV_AI_SUMMARY_FIELD,
  CONV_INBOX_FIELD,
  CONV_OPPORTUNITY_FIELD,
  CONV_INBOX_NAME_FIELD,
  CONV_INTERNAL_ID_FIELD,
  CONV_LABELS_FIELD,
  CONV_LAST_MESSAGE_AT_FIELD,
  CONV_LAST_MESSAGE_ID_FIELD,
  CONV_LAST_MESSAGE_OUTGOING_FIELD,
  CONV_LAST_MESSAGE_PREVIEW_FIELD,
  CONV_PERSON_FIELD,
  CONV_PRIORITY_FIELD,
  CONV_SLA_DUE_AT_FIELD,
  CONV_SLA_STATE_FIELD,
  CONV_SUGGESTED_LABELS_FIELD,
  CONV_SNOOZED_UNTIL_FIELD,
  CONV_STATUS_CHANGED_AT_FIELD,
  CONV_STATUS_SELECT_FIELD,
  CONV_TEAM_FIELD,
  CONV_UNREAD_COUNT_FIELD,
  CONV_WAITING_SINCE_FIELD,
} from 'src/constants/universal-identifiers';

// Espejo de la conversación de Chatwoot. No guarda el hilo completo: solo lo
// necesario para filtrar, reportar y mostrar en la ficha del cliente. El hilo
// largo se pide a Chatwoot bajo demanda. Ver ESQUEMA.md §5.
//
// Chatwoot manda: todos estos campos se escriben desde su webhook, nunca al
// revés. Si un agente cambia el estado, lo cambia en Chatwoot y vuelve por acá.
//
// QUÉ SALE EN EL TIMELINE (#140)
// Twenty apunta cada cambio de campo en el timeline del registro. Aquí eso lo
// escribe siempre el espejo, y la mayoría es sincronización: la hora y la vista
// previa del último mensaje, el contador, el semáforo del SLA… Medido en local,
// 353 entradas «registro actualizado» en cuatro conversaciones, que tapaban lo
// que sí cuenta la historia. Los campos con `isAuditLogged: false` no dejan
// entrada; siguen auditados el estado, la prioridad, las etiquetas, el
// pospuesto, el asunto, el resumen y las relaciones (asignado, equipo, bandeja).
export default defineObject({
  universalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  nameSingular: 'chatConversation',
  namePlural: 'chatConversations',
  labelSingular: 'Conversation',
  labelPlural: 'Conversations',
  description: 'A Chatwoot conversation, mirrored into the CRM',
  icon: 'IconMessageCircle',
  isSearchable: true,
  // Lo llena solo la sincronización con Chatwoot: uno creado a mano en Twenty no
  // existe allí. Sin «+ Nuevo» para nadie; es la interfaz, no un cerrojo (#234).
  isUICreatable: false,
  labelIdentifierFieldMetadataUniversalIdentifier:
    CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER,
  fields: [
    {
      universalIdentifier: CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER,
      type: FieldType.TEXT,
      label: 'Subject',
      description: 'How the conversation is identified in the list',
      icon: 'IconAbc',
      name: 'title',
    },
    {
      universalIdentifier: CONV_CHATWOOT_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Chatwoot ID',
      description:
        'The conversation in Chatwoot: its number there, which ties it to this record.',
      icon: 'IconHash',
      name: 'chatwootConversationId',
    },
    {
      universalIdentifier: CONV_CHANNEL_FIELD,
      type: FieldType.TEXT,
      label: 'Channel',
      description: 'WhatsApp, Instagram, Telegram, Email, SMS…',
      icon: 'IconPlug',
      name: 'channel',
    },
    {
      universalIdentifier: CONV_INBOX_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Inbox',
      description: 'The Chatwoot inbox it came in through',
      icon: 'IconInbox',
      name: 'inboxName',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_STATUS_SELECT_FIELD,
      type: FieldType.SELECT,
      label: 'Status',
      description:
        'Open, pending, snoozed or resolved, as in Chatwoot. Editing it on the record changes it in Chatwoot.',
      icon: 'IconProgress',
      name: 'status',
      // ERA TEXT, Y SE BORRÓ PARA NACER SELECT (#72)
      //
      // Twenty no aplica un cambio de `type` en un campo que ya existe: el
      // apply sale en verde y el campo se queda como estaba. Así que el de texto
      // (otro identificador) se quitó del manifiesto y este nace en su lugar,
      // **en el mismo apply**: Twenty valida y ejecuta los borrados antes que
      // las altas, así que el nombre `status` queda libre a tiempo. Se perdió
      // lo que había en el campo viejo, a propósito: no había nada que
      // conservar, y el espejo lo vuelve a escribir desde Chatwoot.
      //
      // Editable en la ficha: `chat-push-conversation-edit` lleva el cambio a
      // Chatwoot, y lo revierte si Chatwoot no lo acepta.
      options: [
        { id: 'dbc3c025-ea5e-4059-b31c-ffc5a4c47740', value: 'OPEN', label: 'Abierta · Open', position: 0, color: 'green' },
        { id: '17151158-fe4b-4420-a93c-64e8d2cbb097', value: 'PENDING', label: 'Pendiente · Pending', position: 1, color: 'yellow' },
        { id: '012417bf-2609-4d1e-9d6d-ec4cade687e5', value: 'SNOOZED', label: 'Pospuesta · Snoozed', position: 2, color: 'purple' },
        { id: '76a7133a-cc5f-4657-b309-45d23e654691', value: 'RESOLVED', label: 'Resuelta · Resolved', position: 3, color: 'gray' },
      ],
    },
    {
      universalIdentifier: CONV_CONTACT_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Contact',
      description:
        'The contact\'s name according to Chatwoot. Kept even when no Person is linked.',
      icon: 'IconUser',
      name: 'contactName',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_LAST_MESSAGE_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Last message',
      description: 'When the last message came in or went out',
      icon: 'IconClock',
      name: 'lastMessageAt',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_ASSIGNEE_FIELD,
      type: FieldType.TEXT,
      label: 'Assigned to',
      description: 'The Chatwoot agent handling it',
      icon: 'IconUserCheck',
      name: 'assigneeName',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_ASSIGNEE_MEMBER_FIELD,
      type: FieldType.RELATION,
      label: 'Assigned agent',
      description:
        'The member handling it. Empty when nobody is assigned, or when the Chatwoot agent is no member here.',
      icon: 'IconUserCheck',
      name: 'assigneeMember',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        CONVERSATIONS_ASSIGNED_ON_MEMBER_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'assigneeMemberId',
      },
    },
    {
      universalIdentifier: CONV_PERSON_FIELD,
      type: FieldType.RELATION,
      label: 'Person',
      description:
        'The CRM person it is about. Empty when it is not clear who: it is linked with one click.',
      icon: 'IconUserCircle',
      name: 'person',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        CONVERSATIONS_ON_PERSON_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'personId',
      },
    },
    // ── F5: lo que Chatwoot ya mandaba y el receptor tiraba ──────────────
    //
    // Ninguno de estos campos exige una llamada extra a Chatwoot: todos vienen
    // en el mismo payload de webhook que ya recibíamos, armado por
    // `Conversations::EventDataPresenter#push_data`.
    {
      universalIdentifier: CONV_DISPLAY_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Number',
      description:
        'The conversation\'s number, the one Chatwoot shows.',
      icon: 'IconHash',
      name: 'displayId',
    },
    {
      universalIdentifier: CONV_INTERNAL_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Internal ID',
      // Nadie lo escribe (#50): el webhook manda `id` = display_id y el id
      // interno de la conversación no viaja en ningún evento. Se deja
      // declarado porque el SDK no permite desactivar un campo y destruirlo es
      // una decisión que no cabe en un arreglo; la descripción dice la verdad
      // mientras tanto.
      description:
        'Chatwoot\'s internal id. Usually empty: the number is what identifies the conversation.',
      icon: 'IconDatabase',
      name: 'chatwootInternalId',
    },
    {
      universalIdentifier: CONV_PRIORITY_FIELD,
      type: FieldType.SELECT,
      label: 'Priority',
      description: 'Urgent, high, medium or low. Empty is the normal state.',
      icon: 'IconFlag',
      name: 'priority',
      options: [
        {
          id: 'b2d201a1-bcfe-4876-a858-37faef427e29',
          value: 'URGENT',
          label: 'Urgente · Urgent',
          position: 0,
          color: 'red',
        },
        {
          id: 'd4b81d46-3edc-4e18-b91c-bcf87c78c933',
          value: 'HIGH',
          label: 'Alta · High',
          position: 1,
          color: 'orange',
        },
        {
          id: 'b4d38528-0474-4a45-aa98-3047086f73f1',
          value: 'MEDIUM',
          label: 'Media · Medium',
          position: 2,
          color: 'yellow',
        },
        {
          id: 'baa7cea6-8483-4764-836c-980d1f8b6472',
          value: 'LOW',
          label: 'Baja · Low',
          position: 3,
          color: 'gray',
        },
      ],
    },
    {
      universalIdentifier: CONV_LABELS_FIELD,
      type: FieldType.ARRAY,
      label: 'Labels',
      description:
        'Its labels in Chatwoot.',
      icon: 'IconTags',
      name: 'labels',
      // Se ponen con el selector («Etiquetas» en la ficha, «⋯» en la bandeja),
      // que solo ofrece las del catálogo. Escrita a mano en la ficha, una errata
      // creaba una etiqueta nueva en Chatwoot (plan de mejoras, PR14).
      isUIEditable: false,
    },
    {
      universalIdentifier: CONV_SNOOZED_UNTIL_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Snoozed until',
      description:
        'When it comes back to the inbox. Set a future date to snooze it in Chatwoot until then, unless it is resolved; empty it to reopen a snoozed one. Empty when it was snoozed «until next reply», which has no date.',
      icon: 'IconClockPause',
      name: 'snoozedUntil',
      // Editable desde el 2026-09-26: posponer se hace aquí, y los comandos de
      // posponer se fueron. `chat-push-conversation-edit` lleva la fecha a
      // Chatwoot con el estado, en la misma llamada; una fecha pasada o una
      // conversación resuelta vuelven atrás (handlers/chatwoot/conversation-push.ts).
    },
    {
      universalIdentifier: CONV_LAST_MESSAGE_PREVIEW_FIELD,
      type: FieldType.TEXT,
      label: 'Last line',
      description:
        'What the last message said, as the inbox row shows it under the name.',
      icon: 'IconQuote',
      name: 'lastMessagePreview',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_LAST_MESSAGE_OUTGOING_FIELD,
      type: FieldType.BOOLEAN,
      label: 'We said the last one',
      description:
        'On when the team said the last word: the conversation is answered.',
      icon: 'IconArrowUpRight',
      name: 'lastMessageIsOutgoing',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_LAST_MESSAGE_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Last message ID',
      description:
        'The Chatwoot message behind the last line.',
      icon: 'IconHash',
      name: 'lastMessageChatwootId',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_UNREAD_COUNT_FIELD,
      type: FieldType.NUMBER,
      label: 'Unread',
      description: 'Incoming messages the agent has not seen yet',
      icon: 'IconMailOpened',
      name: 'unreadCount',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_FIRST_REPLY_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'First reply',
      description:
        'When the team first replied, as Chatwoot counts it.',
      icon: 'IconClockCheck',
      name: 'firstReplyAt',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_WAITING_SINCE_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Waiting since',
      description:
        'How long the customer has been waiting for a reply. It is the basis of the «unattended» view.',
      icon: 'IconHourglass',
      name: 'waitingSince',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_STATUS_CHANGED_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Status changed',
      icon: 'IconExchange',
      name: 'statusChangedAt',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_AGENT_LAST_SEEN_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Seen by the agent',
      description: 'What separates read from unread messages in the thread',
      icon: 'IconEye',
      name: 'agentLastSeenAt',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_CAN_REPLY_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Can reply',
      description:
        'Off when the channel\'s reply window is closed (24 h on WhatsApp, Facebook and Instagram; 48 h on TikTok): only a template reaches the customer.',
      icon: 'IconMessageOff',
      name: 'canReply',
      isAuditLogged: false,
      defaultValue: true,
    },
    {
      universalIdentifier: CONV_IS_LIVE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Still in Chatwoot',
      description:
        'Off when the conversation no longer exists in Chatwoot: it can still be read here, but nothing can be written in it, and it leaves the lists.',
      icon: 'IconPlugConnectedX',
      name: 'isLive',
      isAuditLogged: false,
      defaultValue: true,
      isUIEditable: false,
    },
    {
      universalIdentifier: CONV_CUSTOM_ATTRS_FIELD,
      type: FieldType.RAW_JSON,
      label: 'Custom attributes',
      description: 'Its custom attributes in Chatwoot',
      icon: 'IconCode',
      name: 'customAttributes',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_ADDITIONAL_ATTRS_FIELD,
      type: FieldType.RAW_JSON,
      label: 'Origin context',
      description:
        'Browser, operating system, IP, language and referrer. It is what Chatwoot shows in the «Conversation info» accordion.',
      icon: 'IconDeviceDesktop',
      name: 'additionalAttributes',
      isAuditLogged: false,
    },
    // ── SLA, calculado por nosotros ─────────────────────────────────────
    //
    // En Chatwoot el SLA es de pago (`sla` es una flag premium y su backend vive
    // en `enterprise/`). Aquí sale de datos que el webhook ya manda gratis:
    // `waiting_since` dice desde cuándo espera el cliente y
    // `first_reply_created_at` si ya se le contestó. El resto es aritmética.
    {
      universalIdentifier: CONV_SLA_DUE_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'SLA due',
      description:
        'When the reply is due. Empty when nobody is waiting.',
      icon: 'IconClockExclamation',
      name: 'slaDueAt',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_SLA_STATE_FIELD,
      type: FieldType.SELECT,
      label: 'SLA state',
      description:
        'On time, about to breach or breached.',
      icon: 'IconAlarm',
      name: 'slaState',
      isAuditLogged: false,
      options: [
        {
          id: '5f2014a9-7b04-4806-a1b0-411210bb2a43',
          value: 'ON_TIME',
          label: 'A tiempo · On time',
          position: 0,
          color: 'green',
        },
        {
          id: '60e9ed58-58d2-4fec-9a43-7fa767923596',
          value: 'DUE_SOON',
          label: 'Por vencer · About to breach',
          position: 1,
          color: 'orange',
        },
        {
          id: 'db215335-861d-4981-ac32-1d859b868dc5',
          value: 'BREACHED',
          label: 'Vencido · Breached',
          position: 2,
          color: 'red',
        },
      ],
    },
    {
      universalIdentifier: CONV_AI_SUMMARY_FIELD,
      type: FieldType.TEXT,
      label: 'Summary',
      description:
        'What happened in the conversation, written by the assistant when it was resolved.',
      icon: 'IconFileDescription',
      name: 'aiSummary',
    },
    {
      universalIdentifier: CONV_SUGGESTED_LABELS_FIELD,
      type: FieldType.ARRAY,
      label: 'Suggested labels',
      description:
        'Labels the assistant suggests. They are not applied until someone applies them.',
      icon: 'IconSparkles',
      name: 'suggestedLabels',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONV_INBOX_FIELD,
      type: FieldType.RELATION,
      label: 'Inbox',
      description:
        'The Chatwoot inbox it came in through.',
      icon: 'IconInbox',
      name: 'chatInbox',
      // De solo lectura en la ficha (2026-09-26). Se podía cambiar, y no movía
      // nada: Chatwoot no pasa conversaciones de una bandeja a otra, y
      // `chat-push-conversation-edit` no escucha este campo. Solo falseaba el
      // espejo hasta el siguiente evento, y mientras tanto la bandeja ofrecía
      // las plantillas de WhatsApp de la otra.
      isUIEditable: false,
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier: CHAT_INBOX_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        CONVERSATIONS_ON_INBOX_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'chatInboxId',
      },
    },
    {
      universalIdentifier: CONV_TEAM_FIELD,
      type: FieldType.RELATION,
      label: 'Team',
      description: 'The support team it is assigned to, if any',
      icon: 'IconUsers',
      name: 'chatTeam',
      // De solo lectura desde el 2026-09-26: la asignación de equipos sale de la
      // interfaz, y el cambio ya no se lleva a Chatwoot. Lo escribe el espejo.
      isUIEditable: false,
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier: CHAT_TEAM_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        CONVERSATIONS_ON_TEAM_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'chatTeamId',
      },
    },
    {
      universalIdentifier: CONV_CONTACT_FIELD,
      type: FieldType.RELATION,
      label: 'Channel contact',
      description:
        'Who the customer is in Chatwoot. The CRM person is linked through it.',
      icon: 'IconAddressBook',
      name: 'chatContact',
      // De solo lectura por lo mismo que la bandeja: lo pone el webhook con el
      // contacto que Chatwoot dice, y cambiarlo a mano no llegaba a Chatwoot.
      isUIEditable: false,
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier: CHAT_CONTACT_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        CONVERSATIONS_ON_CONTACT_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'chatContactId',
      },
    },
    {
      universalIdentifier: CONV_COMPANY_FIELD,
      type: FieldType.RELATION,
      label: 'Company',
      description:
        'The company, taken from the domain of the contact\'s email.',
      icon: 'IconBuildingSkyscraper',
      name: 'company',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        CONVERSATIONS_ON_COMPANY_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'companyId',
      },
    },
    {
      universalIdentifier: CONV_OPPORTUNITY_FIELD,
      type: FieldType.RELATION,
      label: 'Opportunity',
      description:
        'The opportunity that came out of this conversation, if any.',
      icon: 'IconTargetArrow',
      name: 'opportunity',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        CONVERSATIONS_ON_OPPORTUNITY_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'opportunityId',
      },
    },
  ],
});
