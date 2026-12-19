import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineObject,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_NOTIFICATIONS_ON_MEMBER_FIELD,
  CHAT_NOTIFICATION_OBJECT,
  NOTIFICATIONS_ON_CONVERSATION_FIELD,
  NOTIF_BODY_FIELD,
  NOTIF_CONVERSATION_FIELD,
  NOTIF_IS_READ_FIELD,
  NOTIF_KIND_FIELD,
  NOTIF_MEMBER_FIELD,
  NOTIF_OCCURRED_AT_FIELD,
  NOTIF_SNOOZED_UNTIL_FIELD,
  NOTIF_TITLE_FIELD,
} from 'src/constants/universal-identifiers';

// El módulo *Inbox* de Chatwoot, que aquí hay que dibujar.
//
// POR QUÉ ESTE OBJETO EXISTE Y LOS DEMÁS DEL ESPEJO NO SE PARECEN A ÉL
// Es el único hueco de plataforma que encontró el plan: **Twenty no tiene centro
// de notificaciones in-app**. Todo lo demás de la bandeja se apoya en algo que
// Twenty ya trae —vistas, kanban, búsqueda, permisos, workflows—; esto no tiene
// dónde apoyarse, así que se modela como objeto y se lee como una vista más.
//
// Que sea un objeto normal tiene una ventaja que el centro de notificaciones de
// Chatwoot no da: se puede filtrar, ordenar y cruzar como cualquier otra tabla,
// y un workflow puede dispararse cuando aparece una.
//
// LO QUE NO ES
// No es un espejo de `notifications` de Chatwoot. Las de Chatwoot viajan solo
// por ActionCable —`notification.*` no está entre los doce eventos de webhook—,
// y el cable no se puede consumir desde el sandbox. Así que estas se generan
// aquí, con los eventos que sí llegan: una asignación por webhook, un SLA
// vencido por el barrido. Es menos de lo que Chatwoot notifica, y es lo que se
// puede sostener sin mentir.
export default defineObject({
  universalIdentifier: CHAT_NOTIFICATION_OBJECT,
  nameSingular: 'chatNotification',
  namePlural: 'chatNotifications',
  labelSingular: 'Chat notice',
  labelPlural: 'Chat notices',
  description: 'Something happened to a conversation and somebody should look',
  icon: 'IconBell',
  isSearchable: false,
  // Lo llena solo la sincronización con Chatwoot: uno creado a mano en Twenty no
  // existe allí. Sin «+ Nuevo» para nadie; es la interfaz, no un cerrojo (#234).
  isUICreatable: false,
  labelIdentifierFieldMetadataUniversalIdentifier: NOTIF_TITLE_FIELD,
  fields: [
    {
      universalIdentifier: NOTIF_TITLE_FIELD,
      type: FieldType.TEXT,
      label: 'Notice',
      description: 'What you need to read at a glance, without opening anything',
      icon: 'IconBell',
      name: 'title',
    },
    {
      universalIdentifier: NOTIF_KIND_FIELD,
      type: FieldType.SELECT,
      label: 'Type',
      description:
        'The types that can really be produced here. Chatwoot has eight; the missing ones depend on events that only travel over its WebSocket. «Missed webhooks» and «Muted inbox» are not about a conversation: they warn that webhooks were lost or that an inbox stopped receiving. «File not sent» tells whoever dropped a file in a conversation that it did not reach the customer.',
      icon: 'IconCategory',
      name: 'kind',
      options: [
        {
          id: 'dc75aeed-b59b-47dc-af79-8475214bf240',
          value: 'ASSIGNED',
          label: 'Assigned to you',
          position: 0,
          color: 'blue',
        },
        {
          id: '4c0d431c-0b30-4438-a24e-836fc8c54b32',
          value: 'SLA_DUE_SOON',
          label: 'SLA about to breach',
          position: 1,
          color: 'orange',
        },
        {
          id: '07b0a630-c969-4039-a6ba-e3fb83dfc51b',
          value: 'SLA_BREACHED',
          label: 'SLA breached',
          position: 2,
          color: 'red',
        },
        {
          id: 'faa0a0d8-b727-4d70-8f24-81493bea6777',
          value: 'UNATTENDED',
          label: 'Unattended',
          position: 3,
          color: 'yellow',
        },
        {
          id: '076d8040-4486-4726-b941-80ebc87e1dd7',
          value: 'WEBHOOKS_LOST',
          label: 'Missed webhooks',
          position: 4,
          color: 'purple',
        },
        {
          id: 'ea2eb632-8267-497b-9a2b-e16ae8218dbb',
          value: 'INBOX_SILENT',
          label: 'Muted inbox',
          position: 5,
          color: 'gray',
        },
        {
          // 2026-09-26: a file dropped in the conversation's «Attachments» that
          // did not reach the customer (handlers/chatwoot/attachments.ts).
          id: '6c4e6d9f-2c37-4590-84a1-aee917284248',
          value: 'ATTACHMENT_NOT_SENT',
          label: 'File not sent',
          position: 6,
          color: 'red',
        },
      ],
    },
    {
      universalIdentifier: NOTIF_IS_READ_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Read',
      description:
        'What separates a notice inbox from a historical log. The default view filters on it.',
      icon: 'IconCheck',
      name: 'isRead',
    },
    {
      universalIdentifier: NOTIF_BODY_FIELD,
      type: FieldType.TEXT,
      label: 'Detail',
      description: 'The why, so you do not have to open the conversation blind',
      icon: 'IconFileDescription',
      name: 'body',
    },
    {
      universalIdentifier: NOTIF_OCCURRED_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Happened',
      description:
        'When the thing being flagged happened, which is not when the record was created: the SLA sweep runs every five minutes.',
      icon: 'IconClock',
      name: 'occurredAt',
    },
    {
      universalIdentifier: NOTIF_SNOOZED_UNTIL_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Snoozed until',
      description:
        'Until then the notice stays out of the notice views. Once it passes, the SLA sweep brings it back unread and at the top, like Chatwoot (#12).',
      icon: 'IconClockPause',
      name: 'snoozedUntil',
      isNullable: true,
    },
    {
      universalIdentifier: NOTIF_CONVERSATION_FIELD,
      type: FieldType.RELATION,
      label: 'Conversation',
      description: 'Where the notice takes you',
      icon: 'IconMessageCircle',
      name: 'chatConversation',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier:
        NOTIFICATIONS_ON_CONVERSATION_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        // CASCADE y no SET_NULL: un aviso sobre una conversación que ya no
        // existe no es un aviso, es un enlace roto que alguien tendrá que
        // limpiar a mano. Es la única relación de la app donde borrar es lo
        // correcto, porque el aviso no tiene vida propia.
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'chatConversationId',
      },
    },
    {
      universalIdentifier: NOTIF_MEMBER_FIELD,
      type: FieldType.RELATION,
      label: 'For',
      description:
        'Who it is addressed to. Empty means «whoever sees it»: a breached SLA on an unassigned conversation belongs to everyone.',
      icon: 'IconUser',
      name: 'workspaceMember',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember
          .universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        CHAT_NOTIFICATIONS_ON_MEMBER_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'workspaceMemberId',
      },
    },
  ],
});
