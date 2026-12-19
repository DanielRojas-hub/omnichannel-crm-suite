import type { Conversation, Message } from 'src/ui/chat-types';

// Fábricas de filas del espejo.
//
// Van con **todos** los campos puestos y no con un `as Message` sobre un objeto
// a medias: el tipo es lo único que avisa cuando alguien añade un campo que la
// lógica de fusión tendría que mirar. Un cast lo taparía, que es exactamente el
// fallo que estas pruebas existen para cazar.

export const mensaje = (parciales: Partial<Message> = {}): Message => ({
  id: 'm1',
  content: 'hola',
  author: 'agent',
  messageType: 'OUTGOING',
  contentType: 'TEXT',
  deliveryStatus: null,
  senderName: 'Agente Demo',
  sentAt: '2026-09-09T10:00:00.000Z',
  isPrivate: false,
  isDeleted: false,
  externalError: null,
  chatwootMessageId: null,
  inReplyToId: null,
  senderType: 'user',
  ...parciales,
});

export const conversacion = (parciales: Partial<Conversation> = {}): Conversation => ({
  id: 'c1',
  title: null,
  contactName: 'Daniel',
  channel: 'Channel::Telegram',
  inboxName: 'Telegram',
  status: 'OPEN',
  priority: null,
  labels: null,
  unreadCount: 0,
  agentLastSeenAt: null,
  lastMessageAt: '2026-09-09T10:00:00.000Z',
  lastMessagePreview: 'hola',
  lastMessageIsOutgoing: false,
  waitingSince: null,
  snoozedUntil: null,
  slaState: null,
  slaDueAt: null,
  aiSummary: null,
  suggestedLabels: null,
  canReply: true,
  isLive: true,
  chatwootConversationId: 1,
  displayId: 1,
  assigneeName: null,
  personId: null,
  chatContactId: null,
  ...parciales,
});
