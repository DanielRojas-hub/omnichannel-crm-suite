// Formas de lo que la bandeja lee del espejo.
//
// Son un subconjunto de los objetos: se pide solo lo que se pinta, porque cada
// campo de más es peso que cruza el puente hacia el sandbox en cada refresco.

export type Conversation = {
  id: string;
  title: string | null;
  contactName: string | null;
  channel: string | null;
  inboxName: string | null;
  /** OPEN, PENDING, SNOOZED o RESOLVED: el SELECT del espejo (#72). */
  status: string | null;
  priority: string | null;
  labels: string[] | null;
  unreadCount: number | null;
  /**
   * Hasta dónde leyó el agente, según Chatwoot. Lo que llegó después es lo que
   * el separador del hilo marca como sin leer (#13).
   */
  agentLastSeenAt: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  lastMessageIsOutgoing: boolean | null;
  waitingSince: string | null;
  snoozedUntil: string | null;
  slaState: string | null;
  slaDueAt: string | null;
  aiSummary: string | null;
  suggestedLabels: string[] | null;
  canReply: boolean | null;
  /** `false` cuando la conversación ya no existe en Chatwoot (#33): se lee, no se escribe. */
  isLive: boolean | null;
  chatwootConversationId: number | null;
  displayId: number | null;
  assigneeName: string | null;
  /** El miembro de Twenty asignado, que resuelve el espejo. Es lo que marca al asignado en «Asignar agente» (#276). */
  assigneeMemberId?: string | null;
  personId: string | null;
  chatContactId: string | null;
  /**
   * El canal **ya normalizado** (`WHATSAPP`, `SMS`…) de la bandeja enlazada.
   *
   * `channel` guarda el nombre de clase crudo de Chatwoot, y `Channel::TwilioSms`
   * sirve SMS y WhatsApp sin distinguirlos: lo que los distingue (`medium`) no
   * viaja en el webhook. La reconciliación sí lo lee, pero corrige solo la
   * bandeja. Leer el canal desde aquí es lo que hace que una conversación de
   * WhatsApp por Twilio no se lea como SMS ni herede su tope de 320 (#31).
   * Opcional porque una conversación puede no tener bandeja enlazada todavía.
   */
  chatInbox?: { channelType: string | null } | null;
  /**
   * El equipo asignado, por su id de Chatwoot, que es el que el selector de
   * equipo maneja. Antes el selector iba con `value=""` fijo y decía siempre
   * «Elegir equipo…» sin reflejar ninguno (#16).
   */
  chatTeam?: { chatwootTeamId: number | null } | null;
  /**
   * El id en Twenty de la bandeja enlazada: la columna de la relación, que viene
   * en el mismo nodo sin coste. Es lo que filtra las plantillas del selector del composer.
   */
  chatInboxId?: string | null;
};

/** Una plantilla aprobada de WhatsApp, tal como la lee del espejo el selector del composer. */
export type WhatsappTemplate = {
  id: string;
  name: string;
  language: string;
  category: string;
  status: string;
  parameterFormat: 'POSITIONAL' | 'NAMED';
  provider: 'META' | 'TWILIO' | null;
  bodyText: string;
  /** El pie que aprobó el proveedor: el cliente lo lee debajo del cuerpo. Vacío si no tiene. */
  footerText: string;
  variableNames: string[];
  exampleValues: string[];
  sendLimitation: string | null;
  chatInboxId: string | null;
};

export type Attachment = {
  id: string;
  name: string | null;
  fileType: string | null;
  dataUrl: string | null;
  thumbUrl: string | null;
  contentType: string | null;
  fileSize: number | null;
};

export type Message = {
  id: string;
  content: string | null;
  author: string | null;
  messageType: string | null;
  contentType: string | null;
  deliveryStatus: string | null;
  senderName: string | null;
  /**
   * Lo que Chatwoot guarda aparte del texto. La bandeja mira `external_echo`:
   * un mensaje que el dueño escribió desde el teléfono (coexistence, #175), que
   * se dice «desde el móvil» en el idioma de quien mira (#194). Opcional: las
   * burbujas optimistas no lo traen.
   */
  contentAttributes?: Record<string, unknown> | null;
  sentAt: string | null;
  isPrivate: boolean | null;
  isDeleted: boolean | null;
  externalError: string | null;
  chatwootMessageId: number | null;
  /**
   * El `chatwootMessageId` del mensaje citado, **de esta misma conversación**:
   * Chatwoot lo resuelve con `conversation.messages.find_by(id:)` antes de
   * guardarlo (`Messages::InReplyToMessageBuilder`), así que nunca apunta fuera.
   * Puede quedar sin resolver igualmente si el citado está más atrás que la
   * ventana cargada.
   */
  inReplyToId: number | null;
  /**
   * `user`, `contact`, `agent_bot` o `captain_assistant`, en minúsculas.
   *
   * **No** son los nombres de clase de Ruby que guarda la columna
   * `sender_type` de Chatwoot: lo que viaja por la API es lo que devuelve
   * `push_event_data`/`webhook_data` de cada modelo, y ahí `AgentBot` sale como
   * `agent_bot`. Comprobado en los cuatro modelos.
   *
   * Y viene vacío más de lo que parece: `Contact#webhook_data` **no incluye la
   * clave**, así que un mensaje entrante espejado por webhook se queda sin
   * remitente hasta que el relleno por REST lo repase.
   */
  senderType: string | null;
  /**
   * Solo de cliente: el espejo no lo escribe nunca y una fila leída por GraphQL
   * no lo trae. Marca las burbujas que el agente acaba de mandar y que todavía
   * no han vuelto por el webhook. Es opcional a propósito, para que los nodos
   * que `fetchThread` castea sigan siendo `Message` válidos sin tocarlos.
   */
  localState?: 'sending' | 'unconfirmed';
};

/** La última línea de una fila de la bandeja: qué se dijo y quién lo dijo. */
export type Preview = { text: string; isOutgoing: boolean };

export type Agent = {
  id: number;
  /** El nombre en Chatwoot. */
  name: string;
  availability_status?: string;
  /** Para distinguir a dos agentes que se siguen llamando igual. */
  email?: string;
  /** El miembro de Twenty que es, si se sabe (#276). */
  memberId?: string | null;
  memberName?: string | null;
};
/**
 * A label of the account. From Twenty's catalog (`chatLabel`) it also brings
 * what it is for and what another app does with it; from Chatwoot's list, only
 * the title and the colour.
 */
export type LabelDefinition = {
  id: number;
  title: string;
  color?: string | null;
  description?: string | null;
  automation?: string | null;
};

export type PersonHit = {
  id: string;
  name: { firstName: string | null; lastName: string | null } | null;
  emails: { primaryEmail: string | null } | null;
};

/** Las tres pestañas de asignación de Chatwoot, que son las que un agente usa de verdad. */
export type AssigneeTab = 'all' | 'mine' | 'unassigned';

/**
 * El estado de Chatwoot, más «Sin atender» (#13): abiertas sin primera respuesta
 * o esperando una.
 *
 * En Chatwoot es una vista aparte de la barra lateral. Aquí va en el selector de
 * estado y no como cuarta pestaña por dos motivos: con la ficha abierta, la
 * columna mide 235 px y las cuatro pestañas piden 242 como mínimo, y así se
 * combina con «Mías» y «Sin asignar», que es como la usa un agente.
 */
export type StatusFilter = 'open' | 'unattended' | 'pending' | 'snoozed' | 'resolved' | 'all';

export type SortOption =
  | 'lastActivityDesc'
  | 'lastActivityAsc'
  | 'createdDesc'
  | 'createdAsc'
  | 'waitingLongest'
  | 'unread';

/**
 * Las tres cosas que un agente le pide a la IA sobre un hilo abierto.
 *
 * Son las tareas del composer de Captain menos las dos que un asistente de chat
 * ya hace sin que se lo pidan por botón: reescribir y corregir. Para eso el
 * agente escribe en el panel, que para eso está abierto.
 */
export type AskAiIntent = 'summary' | 'reply' | 'labels';
