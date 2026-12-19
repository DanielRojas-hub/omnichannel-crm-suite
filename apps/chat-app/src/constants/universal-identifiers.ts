// Identificadores estables de la app. NO se cambian nunca una vez publicados:
// son la identidad de cada entidad en la instancia. Cambiar uno crea una entidad
// nueva y abandona la anterior con sus datos dentro.

export const APP_DISPLAY_NAME = 'Chat';
export const APP_DESCRIPTION =
  'An omnichannel inbox inside the CRM: WhatsApp, Instagram, Facebook, Telegram, email and SMS next to the customer record.';

export const APPLICATION_UNIVERSAL_IDENTIFIER =
  '7e474eb8-76ed-4d6f-bafb-6f3178b79353';
export const DEFAULT_ROLE_UNIVERSAL_IDENTIFIER =
  'eadf12d0-3854-4222-95f4-0d2be8ba581e';

export const INBOX_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER =
  '0fb015b6-80e6-4dbd-9886-e13a340ba5ca';
export const INBOX_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER =
  '881dc1e5-9277-4513-b76e-f9acb25a5791';
export const INBOX_PAGE_LAYOUT_TAB_UNIVERSAL_IDENTIFIER =
  '4bc88642-b8e6-48b4-b727-7509e5443e10';
export const INBOX_PAGE_WIDGET_UNIVERSAL_IDENTIFIER =
  '5dd668a7-c9c5-4b5b-8109-a9e06ffcb3f0';
export const INBOX_NAVIGATION_MENU_ITEM_UNIVERSAL_IDENTIFIER =
  'f9ff9509-5450-42b3-ac74-3e7aa8967fb5';

export const CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER =
  '775a23d6-1546-403d-827e-1efb9fcfa586';
export const CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER =
  'c41d1b80-7f74-4a81-91f6-dad8d363e679';

// ── modelo de datos F1 ──────────────────────────────────────────────────────

export const CONV_CHATWOOT_ID_FIELD = '84fdd316-b331-482a-8dd1-921642299e95';
export const CONV_CHANNEL_FIELD = '0d91ad88-d694-4e4d-a766-e2f63f464166';
/**
 * El estado, como SELECT (#72). Sustituye al campo de texto
 * `2a2ddc45-4aa3-49d6-8086-cc4f96e294a0`, que se borró: Twenty no cambia el tipo
 * de un campo que ya existe, así que el viejo se borra y este nace en el mismo
 * apply. **No reutilizar el identificador viejo.**
 */
export const CONV_STATUS_SELECT_FIELD = 'b64a146d-e2c7-42e7-bbe4-70d42b0586b0';
export const CONV_CONTACT_NAME_FIELD = 'e0161e87-9b7b-4b00-aa22-61fb71f5d626';
export const CONV_LAST_MESSAGE_AT_FIELD =
  '187e96e4-3d1a-4005-b0ca-533d07c38cb4';
export const CONV_INBOX_NAME_FIELD = '95058f6b-7b62-4fd4-81b9-e0f8e1fdcc07';
// Subscriptions lo nombra en su manifiesto: es el primer salto de sus tablas de
// suscripciones y pagos en la pestaña «Cliente» de la conversación. No se cambia.
export const CONV_PERSON_FIELD = 'f6ae20a6-9411-4a15-8d80-0a4c144d7fd2';
export const CONVERSATIONS_ON_PERSON_FIELD =
  '1cc6a93e-7670-4dff-9fc7-154683dd3b53';

export const CHAT_MESSAGE_OBJECT = '79552587-bc6f-4003-a2fd-90b196d92903';
export const MSG_CONTENT_FIELD = '40508924-86d2-4760-a9b3-c866647dbc75';
export const MSG_CHATWOOT_ID_FIELD = '3ae08bba-0fae-42d9-8c13-420effddc854';
export const MSG_AUTHOR_FIELD = 'e9144c52-71b0-4608-996b-f2afeca666ec';
export const MSG_SENT_AT_FIELD = '0c0d34d1-b1f1-4b64-8870-ceab5cbda462';
export const MSG_CONVERSATION_FIELD = '535513be-966e-491d-9a79-a0d89f7c677b';
export const MESSAGES_ON_CONVERSATION_FIELD =
  '8dc39e1e-e7ee-45a8-ae65-9f32dcca44ab';

export const WEBHOOK_LOGIC_FUNCTION = 'acb3f934-4eee-4730-91fc-b9e100f62eea';
// La Home de Person, no una pestaña aparte: ver el encabezado de
// `page-layouts/person-home-conversations.page-layout-widget.ts` (#143). Los
// identificadores de la pestaña vieja (`b75f0e5a…` y `d68134c2…`) no se
// reutilizan: Twenty los borró al quitarla del manifiesto.
export const PERSON_HOME_WIDGET = '68389355-e80b-47d5-b5be-80f1e951f1bd';

export const REGISTER_ACCOUNT_LOGIC_FUNCTION =
  'c87ab913-f7f6-4e1e-9a67-3688bca35f46';

export const PROVISION_LOGIC_FUNCTION = 'afdc35a9-f80c-4edb-a833-a29722803d52';

// Claves del key-value store del workspace. Todo lo que la app necesita saber
// sobre "su" Chatwoot vive acá, no en variables de instancia: cada workspace
// tiene su propia cuenta.
export const accountIdKey = 'chatwoot.accountId';
export const agentTokenKey = 'chatwoot.agentToken';

export const MANAGE_INBOX_LOGIC_FUNCTION = '38d28cd2-0ab9-47bc-99b3-26442946a6e0';
export const SETTINGS_FRONT_COMPONENT = '2b52efd1-1fb0-4177-a873-95691a655214';

export const MSG_IS_PRIVATE_FIELD = '45984e0b-bb3f-424d-8639-59f09fb41293';
export const CONV_ASSIGNEE_FIELD = '925eb9e6-dfec-4a73-9e86-7a6a7d287f9c';
export const agentUserIdKey = 'chatwoot.agentUserId';
/**
 * Hasta qué conversación llegó la confirmación de ausencias del barrido (#33):
 * se confirman unas pocas por pasada y se sigue desde aquí en la siguiente.
 */
export const missingConversationsCursorKey = 'chatwoot.missingConversationsCursor';
/** Lo mismo para los contactos (#63): se confirman unos pocos por pasada, en rueda. */
export const missingContactsCursorKey = 'chatwoot.missingContactsCursor';
/** El chivato de webhooks perdidos (#28): lo repuesto en la pasada anterior, y si la avería ya tiene aviso. */
export const lostWebhooksAlertKey = 'chatwoot.lostWebhooksAlert';
/** Las bandejas en silencio que ya tienen aviso (#28), con el último entrante que tenían entonces. */
export const silentInboxesAlertKey = 'chatwoot.silentInboxesAlert';

/**
 * Relación real al `WorkspaceMember` correlacionado con el agente de Chatwoot
 * asignado. Convive con `CONV_ASSIGNEE_FIELD` (TEXT, solo el nombre) — no lo
 * reemplaza: cambiar el tipo de un universalIdentifier ya publicado abandona la
 * entidad anterior con sus datos dentro.
 */
export const CONV_ASSIGNEE_MEMBER_FIELD = '52976a6c-45ae-4c14-8d81-998a6d83898d';
/** El lado inverso, en `WorkspaceMember`: «conversaciones que tengo asignadas». */
export const CONVERSATIONS_ASSIGNED_ON_MEMBER_FIELD =
  '8d965d48-b992-43fa-9040-79fea634d3e9';

// ── F3: que los dos sistemas trabajen juntos ────────────────────────────────

export const TIMELINE_CONVERSATION_LINKED = '61ef4d8d-ecbc-4bbc-920d-a594b3e95eb7';
// Retirados el 2026-09-23: «Crear oportunidad desde esta conversación» (comando
// 112911b8-6d1e-4f23-afb7-ed83096295e8 y componente 41d076d0-05d9-4e37-b2f5-4533590ab63c).
// El embudo pasó a la persona (subscriptions-app) y Opportunity se desactiva.
export const VIEW_OPEN_CONVERSATIONS = '80fef6ff-f330-40d1-ab2e-82b8593fd3af';
export const VIEW_BY_CHANNEL = '0948500b-068e-4141-a82e-81268b0d5243';
export const VIEW_FIELD_IDS = [
  '719000dc-5cd7-41c2-9f0c-c82ed86fdf02',
  'fc183215-b14e-4d60-9c05-8a2099578495',
  '71f41a14-8c59-41c5-ad66-1f81a0b27d24',
  '7d7d238b-7c94-44d5-8394-d8db4d83cafd',
  '1f06a646-5fc5-439e-9ee3-9081742ab1cf',
  '0e24ee28-2e70-4f73-bddc-8a0393b802c6',
  'edd64598-d9ba-4152-b975-68b3a4306a2a',
  '7e3d3374-1b36-478a-b18a-c923196cffc1',
  '154ebea3-5a9c-4633-8aaa-5a5fb210c0de',
  '7bef04fa-eaa6-4676-82ca-0c751521a145',
];

// Cuántos mensajes se arrastran como contexto al crear una oportunidad.
export const MESSAGE_WINDOW_FOR_CONTEXT = 20;

// Permiso con el que se protege el enlace SSO al panel de Chatwoot.
//
// Es un flag **de Twenty**, no de la app. Se intentó declarar uno propio
// (`CHAT_MANAGE_CHATWOOT`) y no se puede hacer cumplir: la única consulta que
// devuelve los flags de una app es `getRoles`, protegida a su vez por el flag
// ROLES, y `currentUser.currentUserWorkspace.permissionFlags` —lo único que un
// llamante puede leer de sí mismo— está tipado como un enum cerrado de los 26
// flags nativos, así que los declarados por una app nunca aparecen ahí.
//
// `APPLICATIONS` es además el permiso que ya gobierna Ajustes → Apps, que es
// por donde se llega a este panel: quien no lo tiene no ve la pantalla.
export const MANAGE_CHATWOOT_FLAG_KEY = 'APPLICATIONS';

// ── F5: el espejo completo ──────────────────────────────────────────────────
//
// Todo lo de acá abajo espeja campos que Chatwoot **ya manda** en el payload del
// webhook y que el receptor viejo descartaba. Ver el presenter de Chatwoot en
// `app/presenters/conversations/event_data_presenter.rb`.

export const CHAT_INBOX_OBJECT = '4100ff15-1bc5-4d92-85ee-ed96d288a0d6';
export const INBOX_NAME_FIELD = '8db005c8-80ba-46e6-a049-19056e8b0571';
export const INBOX_CHATWOOT_ID_FIELD = 'fcab08ab-654d-49c7-bc23-6c3dbfb40192';
export const INBOX_CHANNEL_TYPE_FIELD = 'ef450b56-d515-4db0-898f-bea9a400f541';
export const INBOX_PHONE_FIELD = 'ebae39da-1db6-4fc3-a098-dc470287d527';
export const INBOX_IS_ACTIVE_FIELD = '02a2e68c-d4f3-442b-8ed0-7149b4af8705';
export const INBOX_PROVIDER_FIELD = 'b59cdc0d-aa87-4121-ad11-c90924e58ad9';
export const INBOX_IDENTIFIER_FIELD = 'c7e968a4-5c5d-42c8-a48c-465a9066cc01';
// La marca para la que atiende la bandeja (2026-09-24, plan de mejoras PR9).
export const INBOX_BRAND_FIELD = '51fb6980-4bf2-425d-befd-20a0e302d0e6';
export const CONVERSATIONS_ON_INBOX_FIELD =
  '41eedbf6-cd06-4414-a4ca-ffb7a59bcabf';

export const CHAT_LABEL_OBJECT = '15749bdc-e65c-45f4-9202-79906c204d44';
export const LABEL_TITLE_FIELD = 'bc147d6a-fe7b-40fc-acf1-80b92801ea8f';
export const LABEL_CHATWOOT_ID_FIELD = '04ad2d37-2476-4282-90e5-0af24434bf38';
export const LABEL_COLOR_FIELD = 'e87362bb-92bc-469d-88ce-98e5b75b5d8f';
export const LABEL_DESCRIPTION_FIELD = '662cbbf0-92b0-4191-95ba-34654fad2163';
export const LABEL_IS_ACTIVE_FIELD = '844f53a1-b402-4470-9735-d520d0dde803';
// Lo que otra app hace con la etiqueta (2026-09-24, plan de mejoras PR9).
export const LABEL_AUTOMATION_FIELD = 'b20d3928-2bb7-4f1a-8787-9bea4d4e8ed7';

export const CHAT_TEAM_OBJECT = '8ce8e9b3-8ddf-46f5-97af-2dff6414e877';
export const TEAM_NAME_FIELD = 'f9c1416e-d0ce-4445-bb0a-b6d3d09d52d5';
export const TEAM_CHATWOOT_ID_FIELD = '548d316d-4da1-4e9a-b7da-76e974bace7d';
export const TEAM_AUTO_ASSIGN_FIELD = '8766efd9-8edb-4d50-80fc-8010fb3cac31';
export const CONVERSATIONS_ON_TEAM_FIELD =
  '509e1702-ce60-4ecd-a89f-eefd380b22ab';

export const CHAT_CONTACT_OBJECT = 'cc461974-3aad-413e-a592-98338be7854c';
export const CONTACT_NAME_FIELD = '54069c55-1368-45aa-9083-28dbfd0ab32c';
export const CONTACT_CHATWOOT_ID_FIELD =
  'fb39b9a5-ed2c-4737-b501-e9a769eb430e';
export const CONTACT_EMAIL_FIELD = '6e1cf3a4-1a9e-45cf-ab29-06eefaa4a681';
export const CONTACT_PHONE_FIELD = 'fddeee80-b322-4547-be71-3c35555f064a';
export const CONTACT_IDENTIFIER_FIELD = '6d4f0263-e0b9-42b5-87bc-747cc0803a89';
export const CONTACT_CUSTOM_ATTRS_FIELD =
  '021559a0-e5fc-4288-99a5-a9c88ffe4ed2';
export const CONTACT_ADDITIONAL_ATTRS_FIELD =
  '657ec586-03e1-4a65-bcb0-28bd560297a7';
export const CONTACT_PERSON_FIELD = '9b05da08-522c-494c-baa7-7707b3307e15';
export const CHAT_CONTACTS_ON_PERSON_FIELD =
  '71b2160f-ad90-4311-b02a-a8b692553d39';
export const CONVERSATIONS_ON_CONTACT_FIELD =
  'e2dce59e-ada5-4132-b1e3-aabc9c111bf6';

export const CONV_DISPLAY_ID_FIELD = 'a367342b-01d8-4bcd-bf82-ed92b533ef12';
export const CONV_INTERNAL_ID_FIELD = '505b4ff2-6033-4374-af0b-8227f89d010e';
export const CONV_PRIORITY_FIELD = '82def596-f6e4-4de8-a77b-c2cf9d705cf5';
export const CONV_SNOOZED_UNTIL_FIELD = '1c44d056-4c97-4be9-8ec1-f0c8de2562f3';
export const CONV_LABELS_FIELD = '33ad56b0-e784-4ced-9312-eab1a2c0d851';
export const CONV_UNREAD_COUNT_FIELD = 'eb9079a3-580e-47d7-87eb-ace1cf9059a3';
export const CONV_FIRST_REPLY_AT_FIELD = '9bac4174-2e72-40f3-a047-a05f64767bb7';
export const CONV_WAITING_SINCE_FIELD = 'b034c654-cd50-4ce1-a61a-fcdef350ca0f';
export const CONV_STATUS_CHANGED_AT_FIELD =
  'c576ac91-f76a-42aa-8865-f3b1079a69f8';
export const CONV_AGENT_LAST_SEEN_FIELD =
  '3f63fca1-ef05-4417-bf1f-65a98b6478e8';
export const CONV_CAN_REPLY_FIELD = '6e3ac696-0472-48df-b2e2-51ebeb6998ca';
export const CONV_IS_LIVE_FIELD = '63f15684-e855-4557-97a3-7188a7330717';
export const CONTACT_IS_LIVE_FIELD = 'ea51adbe-0c9a-4249-a00a-8048d2412b78';
export const CONV_LAST_MESSAGE_PREVIEW_FIELD =
  '9e0f6013-4304-41ef-9873-44b267aa75fb';
export const CONV_LAST_MESSAGE_OUTGOING_FIELD =
  '8e4caf33-c272-4f84-9289-3e30fbdd2a4c';
export const CONV_LAST_MESSAGE_ID_FIELD =
  '8ba4b977-e0c9-48cc-93c6-3e4e5be91dec';
export const CONV_CUSTOM_ATTRS_FIELD = 'b1481a1a-7952-46a2-a67e-9b7fbe8e745f';
export const CONV_ADDITIONAL_ATTRS_FIELD =
  'c977615a-7cb0-4537-8b3f-c6f440641963';
export const CONV_INBOX_FIELD = 'e769554e-6483-471a-bcbe-7143d00351ba';
export const CONV_TEAM_FIELD = '39a0346b-5be6-46a4-ae80-6dc669d4c0df';
export const CONV_CONTACT_FIELD = '3af11483-257b-4100-bf1e-5d087b39fc37';
export const CONV_COMPANY_FIELD = '9dacb69b-be34-4632-a43d-7e794eadb84e';
export const CONVERSATIONS_ON_COMPANY_FIELD =
  'c542f7cd-2192-4268-a0a0-1e14c82807bc';

export const MSG_TYPE_FIELD = 'fd6405f7-c7b6-4233-aa41-864fb3b52a6a';
export const MSG_CONTENT_TYPE_FIELD = '24c4a559-9c16-4eed-9985-7ce18223ee4f';
export const MSG_DELIVERY_STATUS_FIELD =
  '44760a6d-00c2-476a-b81c-0c5c6cb7e993';
export const MSG_SENDER_NAME_FIELD = '256ad5a6-27d9-4704-8f66-710f7ccc1304';
export const MSG_SENDER_TYPE_FIELD = '216e37aa-0ac2-4399-872b-3252462c48db';
export const MSG_SOURCE_ID_FIELD = '5d861e5e-8a61-4220-8e7d-e172129b9277';
export const MSG_IN_REPLY_TO_FIELD = 'db55a8d2-3272-49fa-a7f3-cf5f72e12ed9';
export const MSG_IS_DELETED_FIELD = 'b6d1e9c5-9b16-475a-ad35-c15501352ca2';
export const MSG_EXTERNAL_ERROR_FIELD = '88f22689-6267-40fa-9fda-0de8337b0be8';
export const MSG_CONTENT_ATTRS_FIELD = '29df10f0-c1e3-49e6-bc44-88688d66bcfd';

export const CHAT_ATTACHMENT_OBJECT = '0500284f-2976-4063-8d3c-e2e441b852d5';
export const ATT_NAME_FIELD = '15607534-7ed9-4947-a7df-7e0f8fae10c8';
export const ATT_CHATWOOT_ID_FIELD = '1b38c76c-cd84-40d5-941b-531d6d5649e7';
export const ATT_FILE_TYPE_FIELD = 'f592381b-8579-45e1-9104-7d69e3834069';
export const ATT_DATA_URL_FIELD = 'd38237e1-1eb2-4ffb-8e79-f786f07340cd';
export const ATT_THUMB_URL_FIELD = '8c1046c2-8120-4a66-8c51-689d1771b7ac';
export const ATT_CONTENT_TYPE_FIELD = '89adee3b-b180-40af-b40a-affac52034eb';
export const ATT_FILE_SIZE_FIELD = 'a399ee5e-e7b0-4c97-9dfc-629ee363f12b';
export const ATT_TRANSCRIBED_FIELD = '0fd6689d-cf9d-4858-8c28-85bc3c4f42c5';
export const ATT_MESSAGE_FIELD = 'f83c7146-cc9f-4060-a28c-0524ed11cbcf';
export const ATTACHMENTS_ON_MESSAGE_FIELD =
  '54c8289f-8db1-42ca-b7f1-241830c6220d';

// ── F7: el repertorio del agente ────────────────────────────────────────────
//
// Una logic function por operación, en vez del `switch` sobre un campo
// `operation` que había antes. El motivo no es estético: una función opaca solo
// la puede llamar el navegador, mientras que una función con nombre, descripción
// y esquema de entrada la puede usar además la IA de Twenty y un workflow. Ver
// `toolTriggerSettings` en el manifiesto.

export const CHAT_SEND_MESSAGE_FN = '736a5f1d-1949-4309-9912-a92b6215a16e';
export const CHAT_LIST_MESSAGES_FN = '9874e0dc-8041-4973-aa97-c22058096bdc';
export const CHAT_TOGGLE_STATUS_FN = 'a6150d82-3f70-49dc-894d-514eb4f0c4e2';
export const CHAT_SET_PRIORITY_FN = '93d921dd-caec-43cb-bf5f-5da5104e5300';
export const CHAT_MARK_READ_FN = '03afe24c-0c5b-4d89-b81a-5bd3a454e186';
export const CHAT_MARK_UNREAD_FN = '9cf18743-5768-46bb-919d-bc58291f8600';
export const CHAT_SET_LABELS_FN = '964f538e-768b-4004-a682-4c97746e2c9a';
export const CHAT_ASSIGN_FN = '4d087d53-4c09-4b66-b90f-cb3c60135ce4';
export const CHAT_ADD_PRIVATE_NOTE_FN = 'cbb469ac-3b84-4691-b0e3-a9bf93359f67';
export const CHAT_LIST_AGENTS_FN = '1db561d7-6320-40c2-92a8-407817170387';
export const CHAT_LIST_LABELS_FN = '95c2bcd7-e300-4e30-a5e4-5e4c8a453c0e';
// Retirada el 2026-09-26, no reutilizar: `chat-list-teams` (08585c1d-43e7-4450-b25c-1a9c65d480e6).
// El dueño quiere fuera la asignación de equipos; el espejo sigue guardando el equipo.

/** Token de Chatwoot de un miembro concreto del workspace. Ver handlers/chatwoot/identity.ts */
export const memberTokenKey = (workspaceMemberId: string) =>
  `chatwoot.member.${workspaceMemberId}.token`;

/** Respuestas rápidas: el selector del composer. Añadida al construir F8. */
export const CHAT_LIST_CANNED_RESPONSES_FN = '2d936cfa-cb05-4862-8d03-d99868d86dbf';
export const CHAT_LIST_MACROS_FN = '43d2c16f-228e-4927-a735-4a3a26f1202d';
export const CHAT_EXECUTE_MACRO_FN = '52951341-bfe8-4027-b10b-47ec2172a6a2';

// ── F9: lo que en Chatwoot es de pago, calculado aquí ───────────────────────

export const CONV_SLA_DUE_AT_FIELD = '8c3982b4-3d37-4fc7-b632-05e431ac7b2c';
export const CONV_SLA_STATE_FIELD = 'c69ec3b1-cc4d-4236-8397-1a95cd704949';

export const CHAT_SLA_SWEEP_FN = 'f00d6c20-a107-4c17-aabd-2350f1560626';
export const CHAT_RECONCILE_FN = 'fc7bed07-9870-485b-9c3d-9574c5a8c5aa';
/** Las líneas de actividad de una conversación, un momento después del cambio (#238). */
export const CHAT_ACTIVITY_BACKFILL_FN = 'e75cf960-18b1-4092-8930-5c1dc6c5d4cf';
export const CHAT_REPORTS_FN = 'cc86b03c-1419-4499-a316-b9e3bd456217';

// ── F10: Captain disuelto dentro de la IA de Twenty ─────────────────────────
//
// Regla de esta fase: **no se instala una segunda IA**. No hay panel de copiloto
// propio ni modelo aparte. Lo que Captain hace se traduce a herramientas, skills
// y agentes de fondo del asistente que Twenty ya trae.

/** Base de conocimiento. Sustituye a `captain_documents` sin almacén vectorial. */
export const KB_ARTICLE_OBJECT = '13bb7e22-f293-4068-bbdc-872529dad496';
export const KB_QUESTION_FIELD = '3ab06cc6-b34f-48f3-801b-0714ee108725';
export const KB_ANSWER_FIELD = '0ddf77ed-ea9d-4bae-90ef-df77352a5691';
export const KB_STATUS_FIELD = 'ae2c3448-d90d-4c79-beb3-3d5aceb360e4';
export const KB_SOURCE_FIELD = '8d72bb8c-9cab-409e-8054-6baf6cf7c161';
export const KB_SOURCE_COUNT_FIELD = '5b27cac8-8f06-49a5-956f-8d3af9b0688c';
export const KB_LANGUAGE_FIELD = 'a765fd34-84ae-457d-b15c-57c6595d34b2';
export const KB_CONVERSATION_FIELD = '20f1f0f1-7187-4acc-8f12-41e87a259a18';
/** El lado inverso, en `chatConversation`: «los artículos que salieron de aquí». */
export const KB_ARTICLES_ON_CONVERSATION_FIELD = 'f909eb80-d50b-4340-bd96-c41f7cdba46a';

/** Lo que los agentes de fondo dejan escrito en la conversación. */
export const CONV_AI_SUMMARY_FIELD = 'fd39afce-c4c3-44ed-8ccd-b4d66dce072c';
export const CONV_SUGGESTED_LABELS_FIELD = 'a7139c57-e25c-40ce-80b4-dacf12308ba0';

/** Skills: lo que el asistente de Twenty aprende sobre soporte. */
export const CHAT_SUPPORT_SKILL = '165c9766-9ca1-4986-a55c-d5f364a06b8d';
export const CHAT_KB_SKILL = '2ff22087-321e-46d7-9f0f-3fdc1ee6d006';

/** Agentes de fondo: lo que corre sin nadie mirando. */
export const CHAT_SUMMARIZER_AGENT = '94074ece-0037-4d2c-bd9e-f852a06c858d';
export const CHAT_LABELLER_AGENT = '451d84fd-331b-435c-942c-f217c03b130c';
export const CHAT_FAQ_AGENT = '1388f20f-e314-4dce-a7cb-5c305389cbf9';
export const CHAT_CONTACT_ENRICHER_AGENT = 'c9491367-078a-4179-9694-c97364d87456';

export const CHAT_SUMMARIZE_CONVERSATION_FN = 'a648a13b-6b11-4ebf-a55a-74dd7bbc32c0';
export const CHAT_SUGGEST_LABELS_FN = '33b71201-5a25-4a3c-97c1-5f1959f0f3e6';
export const CHAT_GENERATE_FAQ_FN = '6fb1d7d0-30c5-43f3-8f6d-d73dea6c4535';
export const CHAT_ENRICH_CONTACT_FN = '9779bbca-d2ec-425d-924c-8c0000e6ca37';

// ── F11: el trabajo del agente alrededor de la conversación ─────────────────

/** La conversación también cuelga de una oportunidad, para la pestaña de su ficha. */
export const CONV_OPPORTUNITY_FIELD = '59cedd21-9f31-48cd-ae19-18ffff328363';
export const CONVERSATIONS_ON_OPPORTUNITY_FIELD =
  'e178d96a-0fff-47f9-9c1f-14dbdbc610cf';

/** Pestañas «Conversaciones» en Company y Opportunity, como la que ya tiene Person. */
export const COMPANY_TAB = '0becddf7-8b9e-426e-823a-6f77f57b37e5';
export const COMPANY_TAB_WIDGET = '650c595f-2a96-4866-997c-f2cd1a5b6ffe';
export const OPPORTUNITY_TAB = '13438e22-ba9c-40b6-9775-9c37097dd6f5';
export const OPPORTUNITY_TAB_WIDGET = '160a7fbe-9c21-4ab3-9ae6-e901f67a686e';

/** El módulo *Inbox* de Chatwoot: Twenty no tiene centro de notificaciones. */
export const CHAT_NOTIFICATION_OBJECT = '2abb1512-366e-4570-8ba0-97c507eb2421';
export const NOTIF_TITLE_FIELD = 'd88d1abd-60da-409b-a9f0-04a1fbc2694e';
export const NOTIF_KIND_FIELD = 'cfddcbd7-fdb8-47f0-b7f0-635c98c89456';
export const NOTIF_IS_READ_FIELD = '227281c9-2574-46f4-8c89-3675bd3e1a5e';
export const NOTIF_BODY_FIELD = '00f0cb48-5582-4fcb-b61d-e51b80613bde';
export const NOTIF_OCCURRED_AT_FIELD = 'b9e77ad7-5c2e-48c1-9aad-f5f4990af5da';
export const NOTIF_CONVERSATION_FIELD = '12ba6402-dd35-4407-b7c1-3b302ce9328f';
export const NOTIFICATIONS_ON_CONVERSATION_FIELD =
  '21b85b03-09ff-4011-98ab-9c18d8ff75ee';
export const NOTIF_MEMBER_FIELD = '302ea7d5-87c0-417d-9730-ea3ad4d8eb32';
/** El lado inverso, en `WorkspaceMember`: «mis avisos de chat». */
export const CHAT_NOTIFICATIONS_ON_MEMBER_FIELD =
  '4d0e6cbb-32ab-4a58-a0a2-1b18f8e26a5f';

export const CHAT_NOTIFICATIONS_VIEW = 'a20221ad-1712-44a1-bcde-c37b76954b0e';
// «Mis avisos». Sustituye al ítem «Avisos» (ab6fb3e9-d106-4c31-9a62-0a10d0e266a1),
// que abría la vista del equipo: un `apply` nunca cambia la vista a la que
// apunta un ítem (Twenty no compara `viewId`).
export const NAV_MY_NOTIFICATIONS = '718f3a31-d794-4852-9493-2b534ded5b38';

/** Comandos de ⌘K sobre las conversaciones seleccionadas. */
export const CMD_RESOLVE = '9cfe99c7-7e2e-4e5f-9eec-d2067a640d47';
export const CMD_RESOLVE_FC = 'e178767f-7d31-49d0-908a-cf739f6c91be';
export const CMD_ASSIGN_ME = 'a3b9fbcc-1543-4ae2-8c8c-627c8bf1853a';
export const CMD_ASSIGN_ME_FC = '838d3b60-ef91-429d-994a-3e0de402c35c';
export const CMD_URGENT = 'fc0021cb-2d44-4df2-8fbb-4c8e3277667e';
export const CMD_URGENT_FC = '4caa7da1-ab24-4d48-83f9-ac443be7840c';
// Lo que quedó de la columna de acciones cuando se fue al panel lateral: los
// estados que no son «Resolver» y el asistente.
export const CMD_REOPEN = 'f290be2d-64d0-4ca2-9b82-69feae1e7963';
export const CMD_REOPEN_FC = '52e6e4e8-cd95-43ee-a26e-de90ed04a3e1';
export const CMD_PENDING = '850978e1-799c-4be2-a5cc-57ce98fb6b45';
export const CMD_PENDING_FC = '279d719d-c974-4a80-a816-178139af56b7';
/** Marcar como no leída y como leída (#13), como el menú de la tarjeta de Chatwoot. */
export const CMD_MARK_UNREAD = 'a70ba55c-6d65-44c8-9298-b22a0306c7e2';
export const CMD_MARK_UNREAD_FC = '0ab8718e-9a70-45f7-b59e-b5165a1060b5';
export const CMD_MARK_READ = '21db3d4b-7538-4747-8efb-f18dbc8cc250';
export const CMD_MARK_READ_FC = '1e1b6878-5455-4b79-a6b2-59ff3c9a72a2';
// Retirados el 2026-09-26, no reutilizar: los comandos de posponer conversaciones
// (hasta que conteste 40d432ef-06ea-45d3-990b-be82d9012668 / 2acddcbb-a409-43fb-82c3-9db148393bbb;
// una hora 9c8df9e8-6322-402c-89f5-3a2ad07a424e / 9dfb8800-856d-4074-8357-009f005f094f;
// mañana bde2ae11-4eaf-4f1a-801d-56fffa9833ab / 05a25874-73f3-402e-a374-dfd3a7c76f60;
// el lunes 6d763020-e9fe-4aff-a615-eb1571bc28b3 / d5a24ba6-6147-4564-a718-69df0b53802d;
// el mes que viene b4b86256-7d1a-463d-8a7c-645f6af6786f / 505bb21a-0093-45fa-a439-9d6e40af91f3).
// Se pospone poniendo la fecha en el campo «Pospuesto hasta» de la ficha.
export const CMD_AI_SUMMARY = 'adee3696-ea2f-4605-acf8-87ba7b277e19';
export const CMD_AI_SUMMARY_FC = 'a8b81919-b680-4fe9-aca5-d5adcee030a7';
export const CMD_AI_REPLY = '168afafc-8537-4b7a-8232-68308871732f';
export const CMD_AI_REPLY_FC = 'de19b13f-5d49-4ad3-90c3-348f6a709fcd';
export const CMD_AI_LABELS = 'dbc7ccb1-1c4a-48fe-a87f-ba8266a7018c';
export const CMD_AI_LABELS_FC = 'f418be22-b8ad-4f89-ac87-fe8996471ad7';
// «Etiquetas» en la ficha de la conversación (plan de mejoras, PR14): el selector con el catálogo.
export const CMD_LABELS = '0615c67a-6a4e-43ff-9013-b42a70df8c6b';
export const CMD_LABELS_FC = '81242036-2bac-446b-b9c8-1bf070eff89a';
/** «Abrir conversación» sobre un aviso: la suya, en la bandeja (#12). */
export const CMD_OPEN_NOTIFICATION = '6a7dc6c0-1048-4846-b3a3-8aa5c65a5449';
export const CMD_OPEN_NOTIFICATION_FC = '9d2999ac-27b8-4920-8853-4f7f838c111d';

// «Abrir en la Bandeja», sobre una conversación (#235).
export const CMD_OPEN_IN_INBOX = '5fcb819c-c707-4d18-9ec0-0f093f822fa6';
export const CMD_OPEN_IN_INBOX_FC = '25f37614-4f07-478a-8400-932c21085529';
/** Posponer avisos (#12): una hora, hasta mañana a las 9 y hasta el lunes a las 9, como Chatwoot. */
export const CMD_SNOOZE_NOTICE_HOUR = '42c2193a-c20a-4ed7-8bc5-02e7a8ca43b1';
export const CMD_SNOOZE_NOTICE_HOUR_FC = '1dac6d05-2c01-4915-85e7-5c0dcd81dfda';
export const CMD_SNOOZE_NOTICE_TOMORROW = 'ea085adc-12fb-462e-994f-fdcfb3b7e463';
export const CMD_SNOOZE_NOTICE_TOMORROW_FC = 'f39d21c8-c891-49ac-a974-d14bcd04d878';
export const CMD_SNOOZE_NOTICE_WEEK = '0818c830-e95e-4632-acbe-547cf46b5160';
export const CMD_SNOOZE_NOTICE_WEEK_FC = '9c0d3dac-7416-4b1b-8e77-541f86f407d8';
/** «Pospuesto hasta» en los avisos, y el filtro que esconde los pospuestos en sus dos vistas (#12). */
export const NOTIF_SNOOZED_UNTIL_FIELD = '83c4f413-7da0-4c55-ae02-5cacdf54f583';
export const MY_NOTIFICATIONS_SNOOZE_FILTER = '10ddedf7-9bfb-4dcb-875b-3d8ebe718f23';
export const TEAM_NOTIFICATIONS_SNOOZE_FILTER = '48daadea-05fa-48f6-a702-986eb0f182d1';
export const CHAT_PUSH_CONVERSATION_EDIT_FN = 'e7c0081e-3818-44d6-b596-eb467aa72a7b';

/** Disponibilidad del agente en Chatwoot (online / busy / offline). */
export const CHAT_SET_AVAILABILITY_FN = '92fe786a-338f-4d4f-9930-490b9f97fe50';

/** Columnas y filtro de la vista de avisos sin leer. */
export const NOTIF_VIEW_FIELD_IDS = [
  'a5378fad-ec6d-4ff6-9551-1c6f97d1ea85',
  '66560005-6615-4e6f-b708-a9f41e50248b',
  'fc9b480d-c9ba-45d5-ab9f-ccecd2b48cb5',
  'c6cd7a69-6d19-4583-bf6b-598543754094',
  '8491743b-bc40-48aa-8858-0e7aadea4109',
  '2df3ac11-4c59-406a-93bd-3854ee5c5fcd',
];

/**
 * Adjuntar un fichero, por el rodeo.
 *
 * El puente del sandbox entrega los metadatos de un fichero y **descarta el
 * contenido a propósito** (`serializeFileList`), así que un clip en el composer
 * es imposible: `uploadFile` pide un `Blob` que el componente nunca puede tener.
 * El rodeo es sacar la elección del fichero del sandbox y dársela a la UI nativa
 * de Twenty: desde el 2026-09-26, la pestaña «Adjuntos» de la conversación, con
 * el widget de ficheros de Twenty. Cada fichero que se suelta ahí es un
 * `attachment` de la conversación, y `chat-send-attachments` lo manda al canal
 * y apunta en él cómo fue (`chatDeliveryStatus`, `chatDeliveryError`).
 *
 * Retirados ese día, no reutilizar: el campo «Adjuntar al canal»
 * (`outboxAttachments`, 3df8f12e-77f9-415f-a1c0-662a1938f61d) y su función
 * `chat-forward-attachments` (bd6151c4-03af-4f86-807c-52f796f403a4).
 */
export const CHAT_SEND_ATTACHMENTS_FN = 'f575a514-ebbe-429d-90df-a395e280297e';
// El `attachment` estándar de Twenty, escrito a mano: la bandeja busca su campo
// de fichero para subir las notas de voz. No se lee de
// `STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS`: en el paquete de un front component,
// `twenty-sdk/define` es un módulo de relleno y esa constante llega como un
// `Proxy`, no como el id. Pasó el 2026-09-27: la consulta no encontraba nada y la
// bandeja escondía el micrófono. tests/unit/sin-define-en-la-interfaz.test.ts
// comprueba que coincide con el del SDK.
export const TWENTY_ATTACHMENT_OBJECT = '20202020-bd3d-4c60-8dca-571c71d4447a';
// Dos campos de esta app en el `attachment` estándar de Twenty: cómo fue la entrega al canal.
export const ATTACHMENT_DELIVERY_STATUS_FIELD = '8e347f53-c063-4f18-bd1b-ef7032d80b38';
export const ATTACHMENT_DELIVERY_ERROR_FIELD = '13cd66f6-7de8-4eb1-aebf-bd96d936cc44';

// ── Índices únicos sobre las claves de correlación con Chatwoot (#44) ───────
//
// Todo el espejo es «buscar por id de Chatwoot y crear si no está», y los
// webhooks llegan en paralelo: `conversation_created` y `message_created` de
// una conversación nueva se despachan con milisegundos de diferencia, y las
// dos ramas creaban. El índice único convierte la carrera en un error de
// inserción en la segunda, que `mirror-*` atrapa y convierte en una relectura.
//
// Y de paso, cada búsqueda por un NUMBER deja de ser un recorrido de tabla.
//
// Ojo: Twenty crea el índice de una app **sin** cláusula WHERE, así que cubre
// también las filas borradas en suave. Es coherente con la decisión de #29:
// lo que alguien borró en el CRM no se resucita ni se duplica.

export const IDX_CONVERSATION_CHATWOOT_ID = 'cb37f0b1-ca79-416b-aebf-f4fc1708e8fb';
export const IDX_CONVERSATION_CHATWOOT_ID_FIELD = '0af533d9-88eb-49f2-966c-53dce788c786';
export const IDX_MESSAGE_CHATWOOT_ID = '408ef626-3fc9-4d8c-80f3-29ec1f71afd3';
export const IDX_MESSAGE_CHATWOOT_ID_FIELD = '152c61bf-3e79-45c6-af82-da54fd3a8d0d';
export const IDX_CONTACT_CHATWOOT_ID = '0c5ae672-16fb-49a2-a072-2e44ee797e76';
export const IDX_CONTACT_CHATWOOT_ID_FIELD = '36c63574-b4a7-49ea-b380-0e66ef7ad9a3';
export const IDX_INBOX_CHATWOOT_ID = '0f7155a4-02d6-40db-9040-539b7ee7022f';
export const IDX_INBOX_CHATWOOT_ID_FIELD = '3f435783-c296-4050-a5ea-99225dcee8be';
export const IDX_LABEL_CHATWOOT_ID = 'bf1498d2-0704-4bc5-99c7-ccb68fba5a2d';
export const IDX_LABEL_CHATWOOT_ID_FIELD = 'f6f09737-f323-42c5-aa18-cd36e12e0b94';
export const IDX_TEAM_CHATWOOT_ID = '3c19b5ae-0bc9-455e-9972-7c6b59df7adf';
export const IDX_TEAM_CHATWOOT_ID_FIELD = 'ad8a1175-3529-488e-8b77-c4f93f3eae3a';
export const IDX_ATTACHMENT_CHATWOOT_ID = 'f6b04e1a-8c11-4ac2-9abe-92a206cfc8fc';
export const IDX_ATTACHMENT_CHATWOOT_ID_FIELD = '63125ff2-651e-44d0-b5bb-d48574e0f9fc';

// ── Plantillas de WhatsApp y respuestas rápidas (F12) ──────────────────────
//
// El catálogo de plantillas aprobadas de cada bandeja de WhatsApp, espejado desde
// Chatwoot para que un paso de workflow pueda elegir una; y las respuestas rápidas,
// que desde aquí se crean y editan en el CRM y viajan a Chatwoot.

export const CHAT_WHATSAPP_TEMPLATE_OBJECT = '410f3841-1af3-478d-a5b3-075106b3fd70';
export const TEMPLATE_NAME_FIELD = '54a3e199-8b46-47ed-8e8c-4eea8a74f898';
export const TEMPLATE_LANGUAGE_FIELD = '79195b05-7800-436f-b3e9-39ef5c688b04';
export const TEMPLATE_CATEGORY_FIELD = 'c2be5e02-8dc3-4d49-99a2-7b84c1dd708f';
export const TEMPLATE_STATUS_FIELD = '8d29c1a4-8dfa-4426-88b3-646dca69886d';
export const TEMPLATE_PARAMETER_FORMAT_FIELD = '78e2664e-8582-408e-bacb-640641182e8b';
export const TEMPLATE_PROVIDER_FIELD = '552b8db9-0ba4-45f8-a48f-a5b3999dca81';
export const TEMPLATE_BODY_FIELD = '3644855a-c012-4548-afd2-057df27b2479';
export const TEMPLATE_HEADER_FORMAT_FIELD = '3505d198-e41f-4228-9f37-6f2ef6a6c0b2';
export const TEMPLATE_FOOTER_FIELD = 'c34ed221-0812-42a7-9881-38ca369f7239';
export const TEMPLATE_VARIABLE_NAMES_FIELD = '8fc88b14-7f9a-4768-a022-1af1409707c5';
export const TEMPLATE_VARIABLE_COUNT_FIELD = '68bcebee-a06b-4f93-a433-efc94f97def9';
export const TEMPLATE_EXAMPLE_VALUES_FIELD = '5b5ee13d-6534-4861-8a0f-a16a544332bf';
export const TEMPLATE_INBOX_FIELD = '30c37e42-7aeb-4246-bdd7-a130af9b1b78';
export const TEMPLATES_ON_INBOX_FIELD = 'f1833c9c-0be5-4038-b20e-0a8cd480d170';
export const TEMPLATE_LAST_SYNCED_AT_FIELD = 'cf8d008c-ca50-4c34-ad86-2e6854126b6b';
export const TEMPLATE_CHATWOOT_KEY_FIELD = 'd3c8dbb0-1c1d-4812-984e-572c93f06294';
export const TEMPLATE_SEND_LIMITATION_FIELD = 'eb538d9c-4d11-4f45-9edf-0d9a95d2c91e';
export const IDX_TEMPLATE_CHATWOOT_KEY = '28b40449-90a3-40fb-b414-24534be031f9';
export const IDX_TEMPLATE_CHATWOOT_KEY_FIELD = '4613bc24-292a-4fce-b3a0-1b74da1b1a9a';
export const CHAT_CANNED_RESPONSE_OBJECT = '4446e392-8c12-425f-a4c8-52d0a4775ddd';
export const CANNED_SHORT_CODE_FIELD = '635b9030-3e6b-4501-99d8-1b63d9db57fe';
export const CANNED_CONTENT_FIELD = '871a9a58-4828-47c8-978e-9ebf74ce7976';
export const CANNED_CHATWOOT_ID_FIELD = 'cef3af58-fee1-48c9-aa47-ae56e62d12a1';
export const CANNED_LAST_SYNCED_AT_FIELD = '712ef53c-7f6a-497d-b9a7-7310a5f7fbf6';
export const CANNED_SYNC_ERROR_FIELD = 'd3295fd0-bfc7-4d2c-b3ad-80a38689ad06';
export const IDX_CANNED_CHATWOOT_ID = 'c920d010-01c3-43be-9ac0-1e3483c16d32';
export const IDX_CANNED_CHATWOOT_ID_FIELD = 'eaa4fc07-a3fa-4845-b5df-ee7db52f1f90';
export const VIEW_WHATSAPP_TEMPLATES = '793c80d8-eb5f-42c2-a513-6d45e9a51db2';
export const VIEW_CANNED_RESPONSES = 'dc95532e-a19e-48a9-82da-388559b896b0';
export const NAV_WHATSAPP_TEMPLATES = '9c5293a4-33bf-45d4-aae9-13e87d272f6f';
export const NAV_CANNED_RESPONSES = '0cb07b3c-fa1a-4cb7-8624-a2ef1d14ca35';
export const VIEW_CHANNELS = 'b725f191-2bdf-4ff8-a944-9814ed83cf27';
export const NAV_CHANNELS = 'c0f87026-a262-4285-b1d2-394ec9622f17';
export const VIEW_LABELS = 'e43054a9-845e-461e-9c5f-cf577a46efe8';
export const NAV_LABELS = '925c6a47-5602-4244-907b-fdf344254127';
export const LABELS_VIEW_IDS = {
  title: '791e90b6-5232-482d-8f68-2c76eb19bd22',
  description: 'c34a9d0e-2261-43ca-ab00-8e53344d0578',
  color: '3f4e971d-6f37-4b63-8652-d6fe81d49a5b',
  automation: '132d4bef-450e-4c1b-9975-2f546d4a5a72',
  activeFilter: '5b5aa2c2-96a8-4875-8516-b0fd390f5a31',
  titleSort: '766453e7-91e0-4563-9b32-482ab99337ab',
} as const;
export const CHANNELS_VIEW_IDS = {
  name: 'b3c64c90-efe9-423f-b02c-70c1e2b4ebcf',
  channelType: 'a6f50e93-78c8-418d-a4e9-fb5a4a0c0eac',
  provider: 'd1767432-a8db-4e00-87bd-f697d8d80eb8',
  identifier: 'e1fdd7fc-9211-4150-927d-8101a0c5f5e4',
  brand: '712ec42b-e954-4ab5-b656-e37c89a9ae36',
  activeFilter: '86e972d0-3e20-45d5-b183-6675cd79a0ef',
  nameSort: '5a4f4221-a6af-49c7-8e18-7fe7728a078d',
} as const;

// ── La conversación en el panel lateral nativo ──────────────────────────────
//
// La tercera columna de la bandeja pasó al panel lateral de Twenty: la ficha
// nativa de la conversación, con sus campos de atención editables y el resto
// de acciones como comandos ⌘K.

// Subscriptions cuelga de la pestaña «Cliente» sus datos del cliente, sus
// suscripciones y sus pagos (índices 0 a 2): el id de esa pestaña no se cambia,
// y del 0 al 9 son suyos.
export const CONVERSATION_RECORD_PAGE_LAYOUT = 'a5661405-5bea-4834-85df-83b988358089';
// La pestaña «Conversación» (hasta el 2026-09-27, «Ficha»).
export const CONV_TAB_FICHA = 'eb3cd74c-dc05-4e86-a717-6ffa6fddebdd';
// Los campos de la conversación: un widget suelto en el índice 10 desde el 2026-09-26.
export const CONV_TAB_FICHA_WIDGET = '983611b2-f01b-4347-be04-ceb647aeb328';
// Retirado el 2026-09-26, no reutilizar: la tarjeta «Persona» de la Ficha
// (c69e818f-a479-4452-9d5b-23d245479f9d).
// La pestaña «Cliente» (2026-09-27): es la que hasta ese día se llamaba
// «Conversations», con el mismo id. Su tabla de las conversaciones de la persona
// pasó a widget suelto, con el mismo id, en el índice 10; el aviso de «sin
// cliente» va en el 11.
export const CONV_TAB_CUSTOMER = '8c0c3e47-ee15-4e8d-8305-a97500222c8c';
export const CONV_TAB_CUSTOMER_CONVERSATIONS_WIDGET = 'c3a635ec-0314-4687-bd32-fee5906414cd';
export const CONV_TAB_CUSTOMER_NO_PERSON_WIDGET = '5adcfc34-e582-51be-88ea-b989534ab356';
export const VIEW_CONVERSATION_PERSON_CONVERSATIONS = '050897ce-0f00-4350-af9f-07f58c80bc81';
export const PERSON_CONVERSATIONS_VIEW_IDS = {
  title: 'f0bd28c3-d883-49be-91d4-e8a2acae2a09',
  status: '3bbc40d8-0cbe-444f-9927-a7d0678d2f9a',
  lastMessageAt: 'eb07a33e-f413-490f-8abd-4b1235a396dd',
  assigneeMember: 'fc8233b0-1de8-4e27-89e8-6d51080fdcca',
  chatInbox: '4d051272-10f9-46dd-ab94-4a993d05806c',
  personFilter: 'd6a22429-0da5-43cf-b2b5-08a6c6b3a490',
  liveFilter: '5b4c5aca-dea3-44dc-92d4-e1e0e435a477',
  lastMessageAtSort: 'c3154848-f372-4564-b29b-5619201d804f',
} as const;
export const CONV_TAB_TIMELINE ='0df267f1-aa4c-4a53-a6ed-e1a97040864c';
export const CONV_TAB_TIMELINE_WIDGET = 'dd9065ae-fb19-4f47-8d0f-a9e9b366708a';
export const CONV_TAB_TASKS = '6cf14b33-f631-43a1-9bed-e1323b11171e';
export const CONV_TAB_TASKS_WIDGET = 'eddbf574-d68d-42a2-9875-b3f8edba2851';
export const CONV_TAB_NOTES = '8d6c3024-dfbe-42f2-88fe-0c86c6d37c03';
export const CONV_TAB_NOTES_WIDGET = 'fec58117-6aaf-404b-a331-5f8238cedfe5';
export const VIEW_CONVERSATION_RECORD_FIELDS = '76199b4c-42ed-4aa8-b29f-26be6cbd8d24';
// La pestaña «Adjuntos» (hasta el 2026-09-26, «Adjuntar»): el widget de ficheros
// de Twenty, y lo que se suelta ahí se manda al canal. El clip del composer de la
// bandeja abre esta pestaña, porque el sandbox no deja subir un fichero elegido
// desde dentro del componente. Retirados ese día, no reutilizar: el widget
// «Send to channel» (041f2b5b-bfd3-4394-ad0e-940d1b405f43), su vista
// (2db4c72a-89ba-4c01-8add-9532344c8ac2) y su campo de vista
// (0e7b305f-b8ac-4045-b069-c71e7a3776d0).
export const CONV_TAB_ATTACH = '57ee6d0c-d2be-48e3-8414-6434a28d5a2b';
export const CONV_TAB_ATTACH_FILES_WIDGET = '151188af-879f-48a2-81e8-bc0050390ae9';
export const CONVERSATION_FIELD_GROUPS = {
  attention: 'f236cd71-0f3c-4be7-9e09-4d6a35895f80',
  crm: 'ddb7752d-cb4a-4303-b7b9-0ea2cd3dd262',
  conversation: '816334cc-cc2b-473c-a9fe-629b3e674121',
} as const;
export const CONVERSATION_VIEW_FIELD_IDS = {
  // Era `85057c9d-…`, del campo de texto: se borró con él (#72).
  status: '5868654d-aa55-418c-9707-265320452787',
  priority: '000946e3-3d83-45d0-9be8-66ecc47460b3',
  assigneeMember: '6b5a6ecc-4389-4dc9-aeff-0a217a06530d',
  chatTeam: '8bddc4e8-dc73-4148-9a11-97140d51333e',
  labels: 'eb9addec-28db-424d-8974-c786868d2550',
  suggestedLabels: '70a642c0-7c89-4258-a736-223aae4483d1',
  snoozedUntil: '6b0e27d2-c7fe-436d-b038-08e80eb30fef',
  person: '206404af-25c5-4c2c-9b80-6b5435436a93',
  company: 'a248ea1d-79e0-460a-a7e7-75fdd036c3c5',
  opportunity: '35deaad3-3bcf-422a-bbc3-f72860d68657',
  chatContact: 'b34b088c-ea0a-4fba-8137-5b70f6f27abb',
  chatInbox: 'efbc5841-fc7c-480b-be81-b248a2a7a458',
  displayId: '702403df-cc91-43b2-8f9e-beadf7575b8e',
  inboxName: '6f7fb2c5-e691-457a-9630-3114a4229b52',
  waitingSince: '93b656f9-a94d-4043-acbb-604f821c435d',
  firstReplyAt: '7825edce-aa05-4bf6-83ab-46a79f1c2d5d',
  lastMessageAt: '1422b6d8-50ca-4828-9547-9eb70bd38d83',
  slaState: '51e2c690-9cf6-4dda-b3cb-1a5b6a058c71',
  slaDueAt: '44cb739d-c8fd-42c2-9308-392e80d0881f',
  aiSummary: 'ad420e23-d1cd-4144-8736-e9282e95ebf1',
} as const;
export const CHAT_SYNC_TEMPLATES_FN = '1ebc9025-d975-4871-a056-1fe3274ba4e0';
/** Crear en Chatwoot las etiquetas que faltan, desde el Inicio del admin (#282). */
export const CHAT_CREATE_LABELS_FN = 'db6cb150-65ab-5b07-b1f1-5ebfe2784daa';
export const CHAT_NOTIFY_TEMPLATE_FN = '5e4ce25a-8106-46a9-bc51-241c682849b8';
export const CHAT_NOTIFY_MESSAGE_FN = '99c03144-7e66-4161-864f-2498e34a9560';
export const CHAT_SEND_TEMPLATE_FN = '33f8ee15-e963-4496-870c-b2ee17a6f6a2';
export const CHAT_PUSH_CANNED_CREATED_FN = '2b89048f-3a21-4174-a76a-9e5bedde327b';
export const CHAT_PUSH_CANNED_UPDATED_FN = 'b9441303-da73-4860-a5f3-322d61e4b512';
export const CHAT_PUSH_CANNED_DESTROYED_FN = '12a36bfb-d4c4-4de3-9dae-dd7db87f979c';
export const CHAT_PUSH_CANNED_DELETED_FN = 'd3a35d8a-00e0-48d9-a3c1-f7042e7edb49';

// Ids estables de las opciones SELECT de las plantillas.
export const TEMPLATE_STATUS_APPROVED = 'e763a731-74dc-443a-99a5-87b7fe4bc683';
export const TEMPLATE_STATUS_REMOVED = 'b0574314-4ae2-4cc5-8b4a-ed0a186893a8';
export const TEMPLATE_FORMAT_POSITIONAL = '327a1af2-1866-4617-aa57-ca19ef83bb86';
export const TEMPLATE_FORMAT_NAMED = '6b255801-60bd-4950-bd86-8da24497b785';
export const TEMPLATE_PROVIDER_META = 'efa20e83-2cb3-47c2-b5c8-a53cc7372c8c';
export const TEMPLATE_PROVIDER_TWILIO = 'af79b363-c462-4e9c-b05c-a1955b773874';

// ── Vistas por persona (layout y roles) ─────────────────────────────────────
//
// Lo que cada miembro abre al empezar el día. «Mis avisos» es la vista del ítem
// de la barra lateral; «Sin leer» pasó a llamarse «Avisos del equipo».
export const VIEW_MY_NOTIFICATIONS = 'c2385bc0-2fa3-4488-aa63-1ede752274e5';
export const VIEW_MY_CONVERSATIONS = 'e68ffed2-8d00-4cb3-91d7-31ad37250e07';
export const VIEW_UNASSIGNED_CONVERSATIONS = '84c4245f-5435-470c-a13a-b17476dd9312';
export const VIEW_SLA_BREACHED_CONVERSATIONS = 'f3449910-cd2d-4cb2-8948-bb0cb7740ef5';
export const VIEW_KB_DRAFTS = '4b860fa3-3e72-4f09-b262-4a78cc99fd13';
export const NAV_CHAT_FOLDER = '474569f1-7482-4ce9-9e5a-bbe0efbfe7f0';
export const NAV_CONVERSATIONS = '6b2d021c-dbfd-4bbc-8975-199a4a6102be';
// Estaba en la carpeta Chat como «Borradores por aprobar», y sin IA siempre salía
// vacía: se quitó de la barra (#276). La vista sigue en Artículos de ayuda.
// NAV_KB_DRAFTS era '45dd8260-fac1-410b-a833-5ad32c482c1b'.
/** La columna `assigneeMember` de «Abiertas», que sustituye al nombre de Chatwoot. */
export const OPEN_CONVERSATIONS_MEMBER_VIEW_FIELD_ID = '425fded7-b713-4155-9bcf-c7942054ddcc';
/** El orden de «Avisos del equipo»: el más reciente primero. */
export const TEAM_NOTIFICATIONS_SORT_ID = '7e08e6b1-c9b9-42fe-981b-caaa5c60ce82';
/** Columnas, filtros y orden de cada vista nueva, en el orden de su fichero. */
export const MY_NOTIFICATIONS_VIEW_ITEM_IDS = [
  '2752cbd7-e8d4-4bab-8bb6-8faf46367c46',
  '0111dea8-86fd-4632-950f-6a30331a353f',
  '72f0b9ad-fb2b-46eb-9823-349003b31308',
  '2dd84824-470b-40ab-b4fb-f6f4fd75b6a5',
  'a9c4f3f7-94e0-4f2c-b9e9-cfdedc59ce56',
  'b2eb8ab2-e322-4d79-9af3-3e808f620586',
  'dcefbfb1-601b-4cec-9e2d-9612744b9861',
];
/**
 * Los filtros y columnas de estado de las vistas, con el SELECT de #72. Los del
 * campo de texto se borraron en cascada con él (`onDelete: CASCADE` en
 * `viewField` y `viewFilter`), así que no se podían reapuntar: estos son nuevos.
 */
export const STATUS_VIEW_ITEM_IDS = {
  openFilter: '112e95d5-d80d-4404-8bd8-ad9b86904ff6',
  mineFilter: 'd5e1d191-36f5-4f89-9c3d-b1337a0b3cc3',
  unassignedFilter: '0a59a7ab-fdac-4a73-a39d-09f7cb119497',
  slaBreachedFilter: '09bce9ee-78ee-4c55-b813-28adefb1397a',
  byChannelField: 'dddba3b2-404b-48ef-8281-278cffd6f088',
} as const;

export const MY_CONVERSATIONS_VIEW_ITEM_IDS = [
  '80e1d933-41f2-40cc-bb45-c387399ae796',
  '00544809-894d-407d-8f68-a073d7115629',
  '271611f2-1b1f-435e-a616-163c89449770',
  '717fba45-49b4-4573-b8b3-7f09dfec034f',
  '445120ce-3dff-4361-aa38-0c832b6734ce',
  'ee07e201-933b-4292-a06f-6a788acfe63c',
  'ee69eceb-b87d-4d3a-b097-cbb512a6a956',
  '2fa53364-34fa-4bad-b2f0-73b92a46b552',
  '7424bb21-6eaa-4628-9369-858e43c319c2',
];
export const UNASSIGNED_CONVERSATIONS_VIEW_ITEM_IDS = [
  '37e90bc6-478d-45e7-9a1e-4585c565188b',
  '19c6176e-331b-43f4-b416-1f400c23c3dd',
  '5a878954-7277-480e-8dc0-10fb90c2894a',
  '727e6ae8-f2c3-4a0a-a1ad-0141758e5fce',
  '0376e371-446e-4dcf-b0fe-0fadae8d2dbd',
  '0665665a-9bff-45cb-8897-456d286d81c6',
  '73d6df85-82a0-4c35-9865-16d1f192c8f5',
  'bb13e5cc-2548-4812-929a-c24344f6b443',
  'e353ed72-3dee-46ff-b654-e10ea9d15850',
];
export const SLA_BREACHED_VIEW_ITEM_IDS = [
  '74793e11-7cd0-4671-a5a1-5123b60ea229',
  '3053eb5b-ee81-47d1-8896-b8cb75adaa1d',
  '5eaafee8-97f8-45fa-8ec0-1d138fc15120',
  '0c7b392f-31d2-4a22-9f92-a50d7cd7fb20',
  '3506901b-404e-4a0e-9754-c10b5d27fdd4',
  '62002a37-e694-41e6-a66a-292bd63eec13',
  'c258b4f3-9fe7-4311-ba0e-50b34f95a468',
  'b7ed9a1d-0a1d-4e0b-bde2-f7d33bd8173b',
  '9e160bd1-c24c-4b6b-9489-a968164022f8',
];
export const KB_DRAFTS_VIEW_ITEM_IDS = [
  'e4760c75-85f8-4323-b406-f198cd6ddcf5',
  'be26ac59-433b-4edc-80bf-dd3097692e56',
  '52f75621-4918-4f94-93c0-b04647497207',
  '52b4ea0f-a2fb-47ef-9b01-fbe1ad576ba2',
  'f8ecb298-b64b-4d61-8d90-dd92118b7564',
  '5f92a75d-7fef-4d2b-91b7-19d4073a900d',
  '7d1ea804-0409-46a8-8c6e-fbd313921590',
];

// ── Dashboard «Atención» (layout y roles) ───────────────────────────────────
//
// El layout lo trae esta app; el registro de Dashboard que lo muestra en la
// sección Dashboards lo crea el instalador de Subscriptions, como con los suyos.
export const LAYOUT_DASHBOARD_ATTENTION = '6dcca843-56c6-4f80-9a57-5c85da46aa83';
export const DASHBOARD_ATTENTION_TAB = '77a4ef22-2f33-442b-9e60-136094e1484d';
export const DASHBOARD_ATTENTION_WIDGETS = {
  open: '2f8874fa-14a5-48d3-887c-e870fdaac401',
  unassigned: '98d0cc36-ea3e-46d5-a36d-8a9205b11319',
  breached: 'd02bf9fc-8ab9-4a33-9a51-12bd1dc4dabc',
  dueSoon: '3e998ef4-83d9-47f3-81ce-3d1e66f5bf0f',
  byAgent: '306d0b2e-161a-4b59-a43b-42cfe561cebd',
  bySla: '4f74e1a9-fbfb-4cbe-a8fa-5f10016550a1',
  byInbox: '4d49712d-1987-4d09-b748-70166371f285',
  byDay: '8340145f-60ed-40fa-bd67-d0bd20ee3e4c',
} as const;
/**
 * El `createdAt` que Twenty pone a la conversación. Se deriva del id de la app y
 * del objeto (`getFieldUniversalIdentifier` del SDK), así que es el mismo en
 * todos los workspaces; comprobado contra el de tcs.
 */
export const CONV_CREATED_AT_FIELD = 'e926173b-b9ad-537b-ab53-2c4d989048bb';

// ── La baja de un miembro (#228) ────────────────────────────────────────────
//
// Dos puertas para lo mismo: «Quitar» en Ajustes → Miembros destruye al
// miembro, y un `deleteOne` por la API lo manda a la papelera (y le quita el
// acceso igual). Ver handlers/chatwoot/member-removed.ts.
export const CHAT_MEMBER_REMOVED_FN = '7424d316-fbfb-440f-8dd6-ed8c64a6c3a3';
export const CHAT_MEMBER_TRASHED_FN = '1b12394f-b1be-45d9-9e39-5f466ae6eee9';

// #243: the conversation views show only what is still in Chatwoot (`isLive`),
// and the inbox instead of the raw channel class («Channel::TwilioSms»).
export const LIVE_FILTER_IDS = {
  open: 'cbf88e6e-c4aa-4a45-9bd0-cd4fbb2dd6cd',
  unassigned: 'f87ab329-d8f3-4fda-8009-889ade41c7b7',
  mine: '47a42d84-092c-4895-840d-b7c256fa6686',
  slaBreached: '6ea889e4-75fb-484a-b8d6-c73d675f98da',
  byChannel: '2eabf3eb-424a-44f0-8a14-a250d35806aa',
} as const;
export const INBOX_COLUMN_IDS = {
  open: 'b1c27406-88da-4505-baab-6afe55f60456',
  mine: '60386ed3-163b-4e65-b89d-a74142294615',
  slaBreached: '736da51f-6838-421f-9aa1-070b8f2bc5a0',
  byChannel: 'd491f9d8-195c-4fa6-bbde-92be4f3c26d1',
} as const;
