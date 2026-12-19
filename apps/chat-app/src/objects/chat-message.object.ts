import {
  FieldType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_MESSAGE_OBJECT,
  MESSAGES_ON_CONVERSATION_FIELD,
  MSG_AUTHOR_FIELD,
  MSG_CHATWOOT_ID_FIELD,
  MSG_CONTENT_FIELD,
  MSG_CONVERSATION_FIELD,
  MSG_CONTENT_ATTRS_FIELD,
  MSG_CONTENT_TYPE_FIELD,
  MSG_DELIVERY_STATUS_FIELD,
  MSG_EXTERNAL_ERROR_FIELD,
  MSG_IN_REPLY_TO_FIELD,
  MSG_IS_DELETED_FIELD,
  MSG_IS_PRIVATE_FIELD,
  MSG_SENDER_NAME_FIELD,
  MSG_SENDER_TYPE_FIELD,
  MSG_SENT_AT_FIELD,
  MSG_SOURCE_ID_FIELD,
  MSG_TYPE_FIELD,
} from 'src/constants/universal-identifiers';

// Espejo parcial: solo los mensajes recientes de cada conversación, para que la
// ficha del cliente y el timeline tengan algo que mostrar sin ir a Chatwoot en
// cada render. El hilo completo vive en Chatwoot y se pide bajo demanda.
export default defineObject({
  universalIdentifier: CHAT_MESSAGE_OBJECT,
  nameSingular: 'chatMessage',
  namePlural: 'chatMessages',
  labelSingular: 'Message',
  labelPlural: 'Messages',
  description: 'A Chatwoot message, mirrored into the CRM',
  icon: 'IconMessage',
  isSearchable: true,
  // Lo llena solo la sincronización con Chatwoot: uno creado a mano en Twenty no
  // existe allí. Sin «+ Nuevo» para nadie; es la interfaz, no un cerrojo (#234).
  isUICreatable: false,
  labelIdentifierFieldMetadataUniversalIdentifier: MSG_CONTENT_FIELD,
  fields: [
    {
      universalIdentifier: MSG_CONTENT_FIELD,
      type: FieldType.TEXT,
      label: 'Content',
      description: 'Body of the message',
      icon: 'IconMessage',
      name: 'content',
    },
    {
      universalIdentifier: MSG_CHATWOOT_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Chatwoot ID',
      description: 'Correlation key. It makes ingestion idempotent.',
      icon: 'IconHash',
      name: 'chatwootMessageId',
    },
    {
      universalIdentifier: MSG_AUTHOR_FIELD,
      type: FieldType.TEXT,
      label: 'Author',
      description: 'contact, agent or system',
      icon: 'IconUser',
      name: 'author',
    },
    {
      universalIdentifier: MSG_SENT_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Sent',
      description: 'When Chatwoot recorded the message',
      icon: 'IconClock',
      name: 'sentAt',
    },
    {
      universalIdentifier: MSG_IS_PRIVATE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Private note',
      description:
        'A note the team sees and the customer does not. Telling it apart is not cosmetic: showing it as a normal message would leak what was said internally.',
      icon: 'IconLock',
      name: 'isPrivate',
    },
    {
      universalIdentifier: MSG_CONVERSATION_FIELD,
      type: FieldType.RELATION,
      label: 'Conversation',
      description: 'The conversation it belongs to',
      icon: 'IconMessageCircle',
      name: 'chatConversation',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier:
        MESSAGES_ON_CONVERSATION_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        // CASCADE y no SET_NULL: un mensaje sin conversación no significa nada.
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'chatConversationId',
      },
    },
    // ── F5: el mensaje, como es de verdad ────────────────────────────────
    //
    // Hasta ahora un mensaje era texto + quién lo escribió, y `author` era un
    // booleano disfrazado ('agent' o 'contact'). Con eso no se puede pintar un
    // adjunto, ni un aviso del sistema, ni saber si el mensaje llegó.
    {
      universalIdentifier: MSG_TYPE_FIELD,
      type: FieldType.SELECT,
      label: 'Type',
      description:
        'Chatwoot\'s `message_type`. `activity` covers the system notices — «X resolved the conversation» — which belong to nobody and are rendered differently.',
      icon: 'IconCategory',
      name: 'messageType',
      options: [
        {
          id: 'a40c3fda-e87d-4fb8-9187-f94099908fb5',
          value: 'INCOMING',
          label: 'Incoming',
          position: 0,
          color: 'blue',
        },
        {
          id: '8a6876c7-2392-47f7-858e-ac00f49ab3a4',
          value: 'OUTGOING',
          label: 'Outgoing',
          position: 1,
          color: 'green',
        },
        {
          id: '4f3f8d40-a4eb-40b6-b53b-af2dd57b2bd2',
          value: 'ACTIVITY',
          label: 'Activity',
          position: 2,
          color: 'gray',
        },
        {
          id: '9c8cc4c5-393f-441c-adaa-2f887b2a1eb3',
          value: 'TEMPLATE',
          label: 'Template',
          position: 3,
          color: 'purple',
        },
      ],
    },
    {
      universalIdentifier: MSG_DELIVERY_STATUS_FIELD,
      type: FieldType.SELECT,
      label: 'Delivery',
      description:
        'The cycle behind the ticks. `failed` is the one that matters: without it, a message that never left looks exactly like a delivered one. It does not travel in the webhook, it is fetched over REST. And not every channel reports it: Twilio, WhatsApp and Facebook give the full cycle; Telegram and email only reach `sent`, so one of their threads with no delivery marks is fine.',
      icon: 'IconChecks',
      name: 'deliveryStatus',
      isAuditLogged: false,
      options: [
        {
          id: '3bcd642d-92b8-4acf-a997-5a1a5fe382c6',
          value: 'SENT',
          label: 'Sent',
          position: 0,
          color: 'gray',
        },
        {
          id: '444e8c46-e295-43ad-af23-f3af2f5faed8',
          value: 'DELIVERED',
          label: 'Delivered',
          position: 1,
          color: 'sky',
        },
        {
          id: 'aefb2669-2b8d-4701-98eb-137b82eaf7bd',
          value: 'READ',
          label: 'Read',
          position: 2,
          color: 'blue',
        },
        {
          id: '99c5ba85-14bf-483a-a0fa-7d32110b4645',
          value: 'FAILED',
          label: 'Failed',
          position: 3,
          color: 'red',
        },
      ],
    },
    {
      universalIdentifier: MSG_CONTENT_TYPE_FIELD,
      type: FieldType.SELECT,
      label: 'Content type',
      description:
        'It decides which bubble is rendered: plain text, an incoming email with headers, a CSAT survey, a card, a form…',
      icon: 'IconFileTypography',
      name: 'contentType',
      options: [
        {
          id: '51d79eef-2008-4dd6-a67f-b55121cb0e4a',
          value: 'TEXT',
          label: 'Text',
          position: 0,
          color: 'gray',
        },
        {
          id: '909074ba-eb6c-4578-bfea-729ee5bba0f3',
          value: 'INCOMING_EMAIL',
          label: 'Incoming email',
          position: 1,
          color: 'blue',
        },
        {
          id: '9e1fd3ab-5d85-4ace-9a54-1669168950ca',
          value: 'INPUT_CSAT',
          label: 'CSAT survey',
          position: 2,
          color: 'green',
        },
        {
          id: '1217be6f-231d-4f6c-82ca-78f32289627a',
          value: 'CARDS',
          label: 'Cards',
          position: 3,
          color: 'purple',
        },
        {
          id: '9e07f869-891c-4f00-b3bc-2eec87beceb2',
          value: 'FORM',
          label: 'Form',
          position: 4,
          color: 'turquoise',
        },
        {
          id: '53868fcc-480e-46e3-bc60-a3ffe9cf1810',
          value: 'INPUT_SELECT',
          label: 'Select',
          position: 5,
          color: 'sky',
        },
        {
          id: 'abfe3f04-37e1-4ea1-a110-df6a3ebf3090',
          value: 'ARTICLE',
          label: 'Article',
          position: 6,
          color: 'amber',
        },
        {
          id: 'f9427e9a-a973-4043-88aa-a7901a5b0722',
          value: 'STICKER',
          label: 'Sticker',
          position: 7,
          color: 'pink',
        },
        {
          id: '3d0dd80c-c6e5-4491-9bf8-59b7935875af',
          value: 'INTEGRATIONS',
          label: 'Integration',
          position: 8,
          color: 'bronze',
        },
        {
          id: '6320f86c-385b-4c05-aa7c-d902063abc33',
          value: 'VOICE_CALL',
          label: 'Call',
          position: 9,
          color: 'gray',
        },
        {
          id: '74a174ca-630c-41fd-a026-6839619d3142',
          value: 'INPUT_TEXT',
          label: 'Text input',
          position: 10,
          color: 'gray',
        },
        {
          id: '341b0706-90c7-48ce-9ee1-190cac80004e',
          value: 'INPUT_TEXTAREA',
          label: 'Long input',
          position: 11,
          color: 'gray',
        },
        {
          id: '6f194107-a13a-41f5-b825-9195f0ccfe95',
          value: 'INPUT_EMAIL',
          label: 'Email input',
          position: 12,
          color: 'gray',
        },
      ],
    },
    {
      universalIdentifier: MSG_SENDER_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Sender',
      description:
        'Who wrote it, by name. The thread needs it: with several agents, «agent» says nothing.',
      icon: 'IconUser',
      name: 'senderName',
    },
    {
      universalIdentifier: MSG_SENDER_TYPE_FIELD,
      type: FieldType.TEXT,
      label: 'Sender type',
      description: 'Contact, User or AgentBot, exactly as Chatwoot says it',
      icon: 'IconUserQuestion',
      name: 'senderType',
    },
    {
      universalIdentifier: MSG_SOURCE_ID_FIELD,
      type: FieldType.TEXT,
      label: 'Channel ID',
      description:
        'The id WhatsApp, Telegram or whoever gave it. It is what you trace a lost delivery with at the provider.',
      icon: 'IconRoute',
      name: 'sourceId',
      isAuditLogged: false,
    },
    {
      universalIdentifier: MSG_IN_REPLY_TO_FIELD,
      type: FieldType.NUMBER,
      label: 'In reply to',
      description:
        'The quoted message, where the channel supports it. It is Chatwoot\'s `content_attributes.in_reply_to`.',
      icon: 'IconArrowBackUp',
      name: 'inReplyToId',
    },
    {
      universalIdentifier: MSG_IS_DELETED_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Deleted',
      description:
        'Chatwoot does not delete the record: it swaps the content and marks `content_attributes.deleted`. The mirror does the same, so the thread keeps its shape.',
      icon: 'IconTrash',
      name: 'isDeleted',
      defaultValue: false,
    },
    {
      universalIdentifier: MSG_EXTERNAL_ERROR_FIELD,
      type: FieldType.TEXT,
      label: 'Channel error',
      description:
        'What the provider answered when delivery failed. It is what you see hovering over the error mark.',
      icon: 'IconAlertTriangle',
      name: 'externalError',
      isAuditLogged: false,
    },
    {
      universalIdentifier: MSG_CONTENT_ATTRS_FIELD,
      type: FieldType.RAW_JSON,
      label: 'Content attributes',
      description:
        'The whole `content_attributes`: email headers, form options, translations, and whatever Chatwoot adds tomorrow without warning.',
      icon: 'IconCode',
      name: 'contentAttributes',
      isAuditLogged: false,
    },
  ],
});
