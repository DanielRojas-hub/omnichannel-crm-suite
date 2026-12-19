import { CoreApiClient } from 'twenty-client-sdk/core';
import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_INBOX_OBJECT, CHAT_NOTIFY_MESSAGE_FN } from 'src/constants/universal-identifiers';
import {
  findOrCreateContact,
  findOrCreateConversation,
  loadRecipient,
  sendTextMessage,
} from 'src/logic-functions/handlers/chatwoot/outbound';
import { chatOperation, failLoudly } from 'src/logic-functions/handlers/chatwoot/run-operation';

// «Enviar mensaje de chat»: texto libre a una persona, por la bandeja elegida.
//
// Es la acción para Telegram, LINE, email y demás, donde no hay ventana; y para
// WhatsApp **dentro** de la ventana de 24 horas. Fuera de ella Chatwoot acepta
// la petición y marca el mensaje `failed` después: el espejo lo enseña en rojo
// en la bandeja. Para eso está la otra acción, la de plantilla.
//
// Sin `toolTriggerSettings`, por lo mismo que `chat-send-message`.
//
// Y **sin ruta HTTP** (#218). La tuvo, con `isAuthRequired: true`, y eso bastaba
// para que cualquier sesión —un Agent, o quien acaba de entrar con el rol por
// defecto— mandara un WhatsApp a cualquier persona con teléfono desde la consola
// del navegador, sin pasar por la Bandeja ni por un workflow. Ningún botón la
// usaba: los workflows llaman a la función como acción, por su id, y eso no
// necesita ruta.

type Input = {
  person?: unknown;
  personId?: unknown;
  inbox?: unknown;
  inboxId?: unknown;
  content?: unknown;
};

const asId = (value: unknown): string | null => {
  if (typeof value === 'string' && value.trim() !== '') return value.trim();
  if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
    return (value as { id: string }).id;
  }

  return null;
};

export default defineLogicFunction({
  universalIdentifier: CHAT_NOTIFY_MESSAGE_FN,
  name: 'chat-notify-message',
  description:
    'Sends a text message to a CRM person through an inbox, opening the conversation in Chatwoot if needed. On WhatsApp only inside the 24-hour window.',
  timeoutSeconds: 60,
  workflowActionTriggerSettings: {
    label: 'Send a chat message',
    icon: 'IconMessage',
    inputSchema: [
      {
        type: 'object',
        properties: {
          person: {
            type: 'record',
            objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
            label: 'Person (recipient)',
          },
          inbox: { type: 'record', objectUniversalIdentifier: CHAT_INBOX_OBJECT, label: 'Inbox' },
          content: { type: 'string', label: 'Message', multiline: true },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'OK' },
          error: { type: 'string', label: 'Error' },
          conversationId: { type: 'number', label: 'Chatwoot conversation' },
          messageId: { type: 'number', label: 'Chatwoot message' },
          contactId: { type: 'number', label: 'Chatwoot contact' },
        },
      },
    ],
  },
  // Un aviso que no sale tiene que pintar el paso en rojo (#100): ver `failLoudly`.
  handler: failLoudly(chatOperation<Input>(async (ctx, input) => {
    const personId = asId(input.person) ?? asId(input.personId);
    const inboxRecordId = asId(input.inbox) ?? asId(input.inboxId);
    const content = typeof input.content === 'string' ? input.content.trim() : '';

    if (!personId || !inboxRecordId) return { ok: false, error: 'person and inbox are required' };
    if (content === '') return { ok: false, error: 'the message is empty' };

    const client = new CoreApiClient();
    const inboxes = await client.query({
      chatInboxes: {
        __args: { filter: { id: { eq: inboxRecordId } }, first: 1 },
        edges: { node: { chatwootInboxId: true, name: true } },
      },
    });
    const inboxId = (inboxes.chatInboxes?.edges?.[0]?.node as { chatwootInboxId?: number | null } | undefined)
      ?.chatwootInboxId;

    if (typeof inboxId !== 'number') return { ok: false, error: `Inbox ${inboxRecordId} is not in the mirror` };

    const recipient = await loadRecipient(client, personId);

    if ('error' in recipient) return recipient;

    const contact = await findOrCreateContact(ctx, client, recipient);

    if ('error' in contact) return contact;

    const conversation = await findOrCreateConversation(ctx, { contactId: contact.contactId, inboxId });

    if ('error' in conversation) return conversation;

    const sent = await sendTextMessage(ctx, { conversationId: conversation.conversationId, content });

    if (!sent.ok) return { ok: false, error: `Chatwoot refused the message: ${JSON.stringify(sent.data).slice(0, 200)}` };

    return {
      ok: true,
      conversationId: conversation.conversationId,
      messageId: sent.data?.id ?? null,
      contactId: contact.contactId,
    };
  })),
});
