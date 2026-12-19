import { ViewType, defineView } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CONVERSATION_FIELD_GROUPS,
  CONVERSATION_VIEW_FIELD_IDS,
  CONV_AI_SUMMARY_FIELD,
  CONV_ASSIGNEE_MEMBER_FIELD,
  CONV_COMPANY_FIELD,
  CONV_CONTACT_FIELD,
  CONV_DISPLAY_ID_FIELD,
  CONV_FIRST_REPLY_AT_FIELD,
  CONV_INBOX_FIELD,
  CONV_INBOX_NAME_FIELD,
  CONV_LABELS_FIELD,
  CONV_LAST_MESSAGE_AT_FIELD,
  CONV_OPPORTUNITY_FIELD,
  CONV_PERSON_FIELD,
  CONV_PRIORITY_FIELD,
  CONV_SLA_DUE_AT_FIELD,
  CONV_SLA_STATE_FIELD,
  CONV_SNOOZED_UNTIL_FIELD,
  CONV_STATUS_SELECT_FIELD,
  CONV_SUGGESTED_LABELS_FIELD,
  CONV_TEAM_FIELD,
  CONV_WAITING_SINCE_FIELD,
  VIEW_CONVERSATION_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// Los campos de la ficha de la conversación, por secciones. Es lo que la bandeja
// abre en el panel lateral: no hay otro panel de acciones.
//
// «ATENCIÓN» PRIMERO, Y SE EDITA AHÍ MISMO
// Priority, agente y etiquetas son de Chatwoot, y aun así se editan en la
// ficha: `chat-push-conversation-edit` escucha esos cambios y los lleva a
// Chatwoot firmados por quien los hizo; si Chatwoot los rechaza, vuelve el valor
// anterior. El estado también, desde que es SELECT (#72). «Snoozed until» se
// edita aquí desde el 2026-09-26: una fecha futura pospone la conversación hasta
// entonces, y borrarla la reabre (los comandos ⌘K de posponer se fueron).
//
// El **equipo** queda oculto (2026-09-26). Es el equipo de soporte de Chatwoot,
// que aquí no se usa —0 equipos en Chatwoot y 0 conversaciones con equipo,
// medido en local—, y en español se llamaba igual que el equipo de
// Subscriptions, que es otra cosa: el de la plataforma, el que atiende al
// cliente (#312). Un «Equipo» siempre vacío junto al agente invitaba a creer
// que la conversación no tenía equipo. Desde el mismo día, además, el campo es
// de solo lectura y ya no se lleva a Chatwoot: el dueño quiere fuera la
// asignación de equipos. El espejo lo sigue escribiendo.
//
// Luego la persona y la bandeja —la relación `chatInbox`, de solo lectura: es
// de Chatwoot, que no mueve conversaciones entre bandejas— y lo que conviene
// ver de la conversación. El nombre de la bandeja que manda Chatwoot
// (`inboxName`) queda oculto: dice lo mismo que la relación, sin enlace. Y el
// número (`displayId`) también, desde el 2026-09-26: no es algo que el agente
// necesite a la vista. La persona, además, tiene su tarjeta debajo de los
// campos (conversation-record.page-layout.ts).
//
// El **contacto de canal** también queda oculto (2026-09-26): es el espejo del
// contacto de Chatwoot, el camino por el que se enlaza la persona. Al agente le
// repetía la persona —con el nombre que el cliente tiene en el canal, que ya
// dice el título del panel— y abría una ficha técnica.
// Los ficheros que van al cliente no están aquí: tienen su propia pestaña,
// «Adjuntos», que abre el clip del composer (conversation-record.page-layout.ts).
//
// La **empresa** también queda oculta (#155): el objeto Company está
// desactivado en el workspace, así que era una relación a una ficha que la
// interfaz no abre. El campo no se borra —la columna guarda los enlaces que ya
// existan y volver a crearla no los devuelve—, solo deja de pintarse.
export default defineView({
  universalIdentifier: VIEW_CONVERSATION_RECORD_FIELDS,
  name: 'Conversation — record',
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.FIELDS_WIDGET,
  // En los dos idiomas, como las etapas de Subscriptions: el catálogo de locales/
  // no traduce los grupos de una vista (twenty-sdk: «viewFieldGroup … simply absent»).
  fieldGroups: [
    { universalIdentifier: CONVERSATION_FIELD_GROUPS.attention, name: 'Atención · Attention', position: 0, isVisible: true },
    { universalIdentifier: CONVERSATION_FIELD_GROUPS.crm, name: 'CRM', position: 2, isVisible: true },
    { universalIdentifier: CONVERSATION_FIELD_GROUPS.conversation, name: 'Conversación · Conversation', position: 3, isVisible: true },
  ],
  fields: [
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.status, fieldMetadataUniversalIdentifier: CONV_STATUS_SELECT_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.attention },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.priority, fieldMetadataUniversalIdentifier: CONV_PRIORITY_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.attention },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.assigneeMember, fieldMetadataUniversalIdentifier: CONV_ASSIGNEE_MEMBER_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.attention },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.chatTeam, fieldMetadataUniversalIdentifier: CONV_TEAM_FIELD, position: 3, isVisible: false, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.attention },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.labels, fieldMetadataUniversalIdentifier: CONV_LABELS_FIELD, position: 4, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.attention },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.suggestedLabels, fieldMetadataUniversalIdentifier: CONV_SUGGESTED_LABELS_FIELD, position: 5, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.attention },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.snoozedUntil, fieldMetadataUniversalIdentifier: CONV_SNOOZED_UNTIL_FIELD, position: 6, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.attention },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.person, fieldMetadataUniversalIdentifier: CONV_PERSON_FIELD, position: 8, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.crm },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.company, fieldMetadataUniversalIdentifier: CONV_COMPANY_FIELD, position: 9, isVisible: false, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.crm },
    // Oculta desde el 2026-09-23: el embudo vive en la persona, no en Opportunity. La relación se conserva.
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.opportunity, fieldMetadataUniversalIdentifier: CONV_OPPORTUNITY_FIELD, position: 10, isVisible: false, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.crm },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.chatContact, fieldMetadataUniversalIdentifier: CONV_CONTACT_FIELD, position: 11, isVisible: false, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.crm },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.chatInbox, fieldMetadataUniversalIdentifier: CONV_INBOX_FIELD, position: 11.5, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.crm },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.displayId, fieldMetadataUniversalIdentifier: CONV_DISPLAY_ID_FIELD, position: 12, isVisible: false, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.conversation },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.inboxName, fieldMetadataUniversalIdentifier: CONV_INBOX_NAME_FIELD, position: 13, isVisible: false, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.conversation },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.waitingSince, fieldMetadataUniversalIdentifier: CONV_WAITING_SINCE_FIELD, position: 14, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.conversation },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.firstReplyAt, fieldMetadataUniversalIdentifier: CONV_FIRST_REPLY_AT_FIELD, position: 15, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.conversation },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.lastMessageAt, fieldMetadataUniversalIdentifier: CONV_LAST_MESSAGE_AT_FIELD, position: 16, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.conversation },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.slaState, fieldMetadataUniversalIdentifier: CONV_SLA_STATE_FIELD, position: 17, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.conversation },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.slaDueAt, fieldMetadataUniversalIdentifier: CONV_SLA_DUE_AT_FIELD, position: 18, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.conversation },
    { universalIdentifier: CONVERSATION_VIEW_FIELD_IDS.aiSummary, fieldMetadataUniversalIdentifier: CONV_AI_SUMMARY_FIELD, position: 19, isVisible: true, viewFieldGroupUniversalIdentifier: CONVERSATION_FIELD_GROUPS.conversation },
  ],
});
