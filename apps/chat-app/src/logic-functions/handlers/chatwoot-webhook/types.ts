// Formas de los payloads de Chatwoot, tal como los arma su lado del cable.
//
// Referencias en el upstream, que es donde hay que mirar si algo deja de
// cuadrar tras un upgrade:
//
//   conversación → app/presenters/conversations/event_data_presenter.rb
//   mensaje      → app/models/message.rb#webhook_data
//   adjunto      → app/models/attachment.rb#push_event_data
//   contacto     → app/models/contact.rb#webhook_data
//
// La bandeja **no** está en esa lista a propósito: su presenter de webhook no
// incluye ni `id` ni `name`, así que los eventos `inbox_*` son inservibles para
// espejar. Lo que sí sirve es el `inbox: { id, name }` que anida cada evento de
// mensaje, más el `inbox_id` y el `channel` de los de conversación.
//
// Todo es opcional a propósito: el contenido lo escribe quien conversa, y un
// campo que hoy llega puede no llegar mañana. Nada de esto es una instrucción,
// es dato.

export type ChatwootContact = {
  id?: number;
  name?: string;
  email?: string;
  phone_number?: string;
  identifier?: string;
  thumbnail?: string;
  custom_attributes?: Record<string, unknown>;
  additional_attributes?: Record<string, unknown>;
};

export type ChatwootInbox = {
  id?: number;
  name?: string;
  channel_type?: string;
  phone_number?: string;
};

export type ChatwootTeam = {
  id?: number;
  name?: string;
  allow_auto_assign?: boolean;
};

export type ChatwootConversation = {
  // Ojo: `id` es el **display_id**, no la clave primaria. Es lo que la API usa
  // para direccionar la conversación (`find_by!(display_id: params[:id])`).
  id?: number;
  // El id interno solo aparece en algunos payloads anidados.
  conversation_id?: number;
  status?: string;
  priority?: string | null;
  channel?: string;
  inbox_id?: number;
  labels?: string[];
  snoozed_until?: string | null;
  unread_count?: number;
  first_reply_created_at?: string | number | null;
  waiting_since?: number | null;
  agent_last_seen_at?: number | null;
  last_activity_at?: number | null;
  created_at?: string | number;
  can_reply?: boolean;
  custom_attributes?: Record<string, unknown>;
  additional_attributes?: Record<string, unknown>;
  meta?: {
    sender?: ChatwootContact;
    assignee?: { id?: number; name?: string } | null;
    assignee_type?: string;
    team?: ChatwootTeam | null;
    /**
     * El `channel_type` de la bandeja, **solo en la forma REST**.
     *
     * El webhook lo manda en la raíz (`channel`) y el listado de conversaciones
     * lo mete aquí dentro (`_conversation.json.jbuilder`). Es una de las dos
     * diferencias entre las dos formas —la otra es `message_type`— y saltársela
     * dejaba las conversaciones repuestas sin canal.
     */
    channel?: string;
  };
};

export type ChatwootAttachment = {
  id?: number;
  message_id?: number;
  file_type?: string;
  extension?: string;
  content_type?: string;
  data_url?: string;
  thumb_url?: string;
  file_size?: number;
  fallback_title?: string;
  transcribed_text?: string;
};

export type ChatwootWebhookEvent = {
  event?: string;
  id?: number;
  content?: string;
  content_type?: string;
  content_attributes?: {
    in_reply_to?: number;
    deleted?: boolean;
    external_error?: string;
    /**
     * Lo enviado desde la app de WhatsApp Business del teléfono, que vuelve
     * como eco (coexistence, #175). Chatwoot lo marca en
     * `incoming_message_base_service.rb` y lo manda **sin `sender`**, así que es
     * la única forma de distinguirlo de una respuesta escrita en el panel.
     */
    external_echo?: boolean;
    [key: string]: unknown;
  };
  message_type?: string;
  status?: string;
  private?: boolean;
  source_id?: string;
  created_at?: string | number;
  attachments?: ChatwootAttachment[];
  sender?: ChatwootContact & { type?: string };
  // En los eventos de mensaje la conversación viene anidada; en los de
  // conversación, el payload **es** la conversación y sus campos están en la
  // raíz. Leer solo la anidada descarta la mitad de los eventos suscritos.
  conversation?: ChatwootConversation;
  meta?: { sender?: ChatwootContact };
  inbox?: ChatwootInbox;
  account?: { id?: number; name?: string };
  changed_attributes?: Record<string, unknown>[];
};

// Los eventos de conversación mandan la conversación **en la raíz**, así que el
// payload es a la vez sobre y contenido. Se modela como intersección explícita
// en vez de meter los campos de conversación en el tipo base, que haría creer
// que un evento de mensaje también los trae en la raíz.
export type ChatwootConversationEvent = ChatwootWebhookEvent &
  ChatwootConversation;

// Ídem para los de contacto: `Contact#webhook_data` va en la raíz.
export type ChatwootContactEvent = ChatwootWebhookEvent & ChatwootContact;
