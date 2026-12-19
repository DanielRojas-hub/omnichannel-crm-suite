import { CoreApiClient } from 'twenty-client-sdk/core';
import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_NOTIFY_TEMPLATE_FN, CHAT_WHATSAPP_TEMPLATE_OBJECT } from 'src/constants/universal-identifiers';
import {
  findOrCreateContact,
  findOrCreateConversation,
  loadRecipient,
  loadTemplateForSending,
  renderTemplate,
  sendTemplateMessage,
  templateBlockText,
  templateBlocker,
  validateTemplateValues,
} from 'src/logic-functions/handlers/chatwoot/outbound';
import { chatOperation, failLoudly } from 'src/logic-functions/handlers/chatwoot/run-operation';

// «Enviar plantilla de WhatsApp»: el paso de workflow para avisar a una persona
// fuera de la ventana de 24 horas.
//
// El formulario del paso es estático, así que la plantilla se elige con un
// selector de registros y las variables van en seis huecos fijos, **en el orden
// en que la ficha de la plantilla los lista**. La función comprueba que la
// plantilla siga aprobada y que no falte ningún valor antes de llamar a
// Chatwoot: una plantilla mal referenciada no da error allí —manda
// `components: []` y falla en Meta—, así que hay que atajarlo aquí.
//
// Sin `toolTriggerSettings` a propósito: es la única operación que habla con
// una persona de fuera sin que un agente pulse Enviar, y eso lo decide un
// workflow que un dueño configuró, no un asistente.
//
// Por lo mismo, **sin ruta HTTP** (#218). La tuvo, y con tener sesión cualquiera
// mandaba una plantilla —que salta la ventana de 24 horas y se cobra— a
// cualquier persona con teléfono. Los workflows no la necesitan: llaman a la
// función como acción.

type Input = {
  person?: unknown;
  personId?: unknown;
  template?: unknown;
  templateId?: unknown;
  variable1?: unknown;
  variable2?: unknown;
  variable3?: unknown;
  variable4?: unknown;
  variable5?: unknown;
  variable6?: unknown;
};

const asId = (value: unknown): string | null => {
  if (typeof value === 'string' && value.trim() !== '') return value.trim();
  if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
    return (value as { id: string }).id;
  }

  return null;
};

const asText = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value).trim();

export default defineLogicFunction({
  universalIdentifier: CHAT_NOTIFY_TEMPLATE_FN,
  name: 'chat-notify-template',
  description:
    'Sends an approved WhatsApp template to a CRM person, opening the conversation in Chatwoot if needed. It works outside the 24-hour window.',
  timeoutSeconds: 60,
  workflowActionTriggerSettings: {
    label: 'Send a WhatsApp template',
    icon: 'IconBrandWhatsapp',
    inputSchema: [
      {
        type: 'object',
        properties: {
          person: {
            type: 'record',
            objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
            label: 'Person (recipient)',
          },
          template: {
            type: 'record',
            objectUniversalIdentifier: CHAT_WHATSAPP_TEMPLATE_OBJECT,
            label: 'Template',
          },
          variable1: { type: 'string', label: 'Variable 1' },
          variable2: { type: 'string', label: 'Variable 2' },
          variable3: { type: 'string', label: 'Variable 3' },
          variable4: { type: 'string', label: 'Variable 4' },
          variable5: { type: 'string', label: 'Variable 5' },
          variable6: { type: 'string', label: 'Variable 6' },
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
          content: { type: 'string', label: 'Text sent' },
        },
      },
    ],
  },
  // Un aviso que no sale tiene que pintar el paso en rojo (#100): ver `failLoudly`.
  handler: failLoudly(chatOperation<Input>(async (ctx, input) => {
    const personId = asId(input.person) ?? asId(input.personId);
    const templateId = asId(input.template) ?? asId(input.templateId);

    if (!personId || !templateId) return { ok: false, error: 'person and template are required' };

    const client = new CoreApiClient();
    const loaded = await loadTemplateForSending(client, templateId);

    if (!loaded) return { ok: false, error: `Template ${templateId} does not exist` };

    const { template, inboxId } = loaded;

    if (typeof inboxId !== 'number') return { ok: false, error: 'The template has no inbox' };

    // Una cabecera con imagen o un botón con variable no los sabe pedir este
    // paso, igual que la bandeja: mejor un error aquí que un aviso que el
    // proveedor rechaza después.
    const blocker = templateBlocker(template);

    if (blocker) return { ok: false, error: templateBlockText(blocker) };

    const values = [input.variable1, input.variable2, input.variable3, input.variable4, input.variable5, input.variable6]
      .map(asText)
      .slice(0, template.variableNames.length);
    const invalid = validateTemplateValues(template, values);

    if (invalid) return { ok: false, error: invalid };

    const recipient = await loadRecipient(client, personId);

    if ('error' in recipient) return recipient;

    const contact = await findOrCreateContact(ctx, client, recipient);

    if ('error' in contact) return contact;

    const conversation = await findOrCreateConversation(ctx, { contactId: contact.contactId, inboxId });

    if ('error' in conversation) return conversation;

    const sent = await sendTemplateMessage(ctx, { conversationId: conversation.conversationId, template, values });

    if (!sent.ok) return { ok: false, error: `Chatwoot refused the message: ${JSON.stringify(sent.data).slice(0, 200)}` };

    return {
      ok: true,
      conversationId: conversation.conversationId,
      messageId: sent.data?.id ?? null,
      contactId: contact.contactId,
      content: renderTemplate(template, values),
    };
  })),
});
