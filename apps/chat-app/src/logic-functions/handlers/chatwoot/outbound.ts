import { type CoreApiClient } from 'twenty-client-sdk/core';

import {
  type TemplateForSending,
  buildTemplateParams,
  hasLiquid,
  missingTemplateValues,
  renderTemplate,
  templateBlockText,
  templateBlocker,
} from 'src/shared/whatsapp-template';

import { type ChatwootResult, callChatwoot, chatwootReason } from './client';
import type { OperationContext } from './operations';

// Mandar algo a una persona que quizá nunca escribió.
//
// Las operaciones de la bandeja parten de una conversación que ya existe. Un
// aviso de workflow parte de una **persona** del CRM, y hay que llegar desde
// ahí a una conversación de Chatwoot en la bandeja elegida:
//
//   persona → teléfono → contacto de Chatwoot → source_id en esa bandeja →
//   conversación abierta (o una nueva) → mensaje
//
// Cada salto pregunta antes de crear: el espejo de contactos primero, luego la
// búsqueda de Chatwoot, y solo entonces un alta. Una conversación nueva solo si
// no hay ninguna sin resolver en esa bandeja, porque crear una por aviso
// llenaría la bandeja de hilos de un mensaje.
//
// LA VENTANA DE 24 HORAS SE COMPRUEBA EN CHATWOOT, NO AQUÍ
// Un mensaje libre por WhatsApp fuera de la ventana lo rechaza Chatwoot
// **después** de aceptar la petición: el `POST` devuelve 200 y el fallo llega
// como `status: failed` en el mensaje, que el espejo ya recoge. Con plantilla no
// hay ventana. Por eso hay dos acciones y no una. (La respuesta desde la bandeja
// sí pregunta antes de enviar: ver `sendMessage` en `operations.ts`.)
//
// Y UNA PLANTILLA EN UNA CONVERSACIÓN QUE YA EXISTE
// El selector de la bandeja parte de la conversación, no de una persona:
// `sendConversationTemplate`, al final, se salta toda la búsqueda y exige que la
// plantilla sea de la bandeja de esa conversación.

export type Recipient = {
  personId: string;
  name: string;
  phoneE164: string;
};

type Failure = { ok: false; error: string; code?: OperationErrorCode; params?: Record<string, string> };

const fail = (error: string): Failure => ({ ok: false, error });

/** `+58` + `NUMERO` → `+58NUMERO`; un número que ya lleva `+` se respeta. */
export const toE164 = (
  callingCode: string | null | undefined,
  number: string | null | undefined,
): string | null => {
  const digits = (number ?? '').replace(/[^\d+]/g, '');

  if (digits === '') return null;
  if (digits.startsWith('+')) return digits;

  const code = (callingCode ?? '').replace(/[^\d]/g, '');

  return code ? `+${code}${digits}` : null;
};

export const loadRecipient = async (
  client: CoreApiClient,
  personId: string,
): Promise<Recipient | Failure> => {
  const result = await client.query({
    people: {
      __args: { filter: { id: { eq: personId } }, first: 1 },
      edges: {
        node: {
          id: true,
          name: { firstName: true, lastName: true },
          phones: { primaryPhoneNumber: true, primaryPhoneCallingCode: true },
        },
      },
    },
  });

  const node = result.people?.edges?.[0]?.node as
    | {
        id: string;
        name: { firstName?: string | null; lastName?: string | null } | null;
        phones: { primaryPhoneNumber?: string | null; primaryPhoneCallingCode?: string | null } | null;
      }
    | undefined;

  if (!node) return fail(`Person ${personId} not found`);

  const phoneE164 = toE164(node.phones?.primaryPhoneCallingCode, node.phones?.primaryPhoneNumber);

  if (!phoneE164) return fail('The person has no phone number');

  return {
    personId: node.id,
    name: [node.name?.firstName, node.name?.lastName].filter((part) => part?.trim()).join(' ') || 'Cliente',
    phoneE164,
  };
};

const payloadOf = <T>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];

  const wrapped = (data as { payload?: T[] } | undefined)?.payload;

  return Array.isArray(wrapped) ? wrapped : [];
};

const request = <T = unknown>(ctx: OperationContext, method: string, path: string, body?: unknown) =>
  callChatwoot<T>(ctx.session.baseUrl, ctx.token, method, ctx.session.account(path), body);

const last9 = (phone: string): string => phone.replace(/\D/g, '').slice(-9);

/** El contacto de Chatwoot de la persona: espejo, búsqueda por teléfono, o alta. */
export const findOrCreateContact = async (
  ctx: OperationContext,
  client: CoreApiClient,
  recipient: Recipient,
): Promise<{ contactId: number; created: boolean } | Failure> => {
  const mirrored = await client.query({
    chatContacts: {
      __args: { filter: { personId: { eq: recipient.personId } }, first: 1 },
      edges: { node: { chatwootContactId: true } },
    },
  });
  const mirroredId = (mirrored.chatContacts?.edges?.[0]?.node as { chatwootContactId?: number | null } | undefined)
    ?.chatwootContactId;

  if (typeof mirroredId === 'number') return { contactId: mirroredId, created: false };

  const search = await request(ctx, 'GET', `/contacts/search?q=${encodeURIComponent(last9(recipient.phoneE164))}`);

  if (search.ok) {
    const hit = payloadOf<{ id: number; phone_number?: string | null }>(search.data).find(
      (row) => typeof row.phone_number === 'string' && last9(row.phone_number) === last9(recipient.phoneE164),
    );

    if (hit) return { contactId: hit.id, created: false };
  }

  const created = await request<{ payload?: { contact?: { id?: number } }; id?: number }>(
    ctx,
    'POST',
    '/contacts',
    { name: recipient.name, phone_number: recipient.phoneE164 },
  );

  const id = created.data?.payload?.contact?.id ?? created.data?.id;

  if (!created.ok || typeof id !== 'number') {
    return fail(`Chatwoot could not create the contact: ${JSON.stringify(created.data).slice(0, 200)}`);
  }

  return { contactId: id, created: true };
};

/** El `source_id` del contacto en esa bandeja; Chatwoot lo deriva del teléfono y del canal. */
export const resolveSourceId = async (
  ctx: OperationContext,
  contactId: number,
  inboxId: number,
): Promise<string | Failure> => {
  const contactable = await request(ctx, 'GET', `/contacts/${contactId}/contactable_inboxes`);

  if (contactable.ok) {
    const hit = payloadOf<{ source_id?: string; inbox?: { id?: number } }>(contactable.data).find(
      (row) => row.inbox?.id === inboxId && typeof row.source_id === 'string',
    );

    if (hit?.source_id) return hit.source_id;
  }

  const created = await request<{ source_id?: string }>(ctx, 'POST', `/contacts/${contactId}/contact_inboxes`, {
    inbox_id: inboxId,
  });

  if (!created.ok || typeof created.data?.source_id !== 'string') {
    return fail(`The contact cannot be reached through inbox ${inboxId}: ${JSON.stringify(created.data).slice(0, 200)}`);
  }

  return created.data.source_id;
};

/**
 * Las conversaciones sin resolver de un contacto en una bandeja, para el filtro
 * de Chatwoot. La última condición va sin `query_operator`: si lo lleva,
 * Chatwoot rechaza el filtro entero (`filter_service.rb`, `validate_query_operator`).
 */
export const openConversationsFilter = (contactId: number, inboxId: number) => ({
  payload: [
    { attribute_key: 'contact_id', filter_operator: 'equal_to', values: [contactId], query_operator: 'and' },
    { attribute_key: 'inbox_id', filter_operator: 'equal_to', values: [inboxId], query_operator: 'and' },
    { attribute_key: 'status', filter_operator: 'not_equal_to', values: ['resolved'] },
  ],
});

/**
 * Una conversación sin resolver en esa bandeja, o una nueva.
 *
 * SE BUSCA CON EL FILTRO DE CHATWOOT (#169)
 * `GET /contacts/:id/conversations` devuelve 25 como mucho, sin página, y en
 * 4.18 ordenadas por creación: una conversación abierta más vieja que las 25
 * últimas del contacto no salía, y se abría otra encima. `POST
 * /conversations/filter` devuelve solo las que casan —ese contacto, esa
 * bandeja, sin resolver—, sean cuantas sean. Es una lectura, aunque vaya por
 * POST.
 */
export const findOrCreateConversation = async (
  ctx: OperationContext,
  { contactId, inboxId }: { contactId: number; inboxId: number },
): Promise<{ conversationId: number; created: boolean } | Failure> => {
  const existing = await request(ctx, 'POST', '/conversations/filter', openConversationsFilter(contactId, inboxId));

  if (existing.ok) {
    // El filtro ya deja fuera las demás; se mira otra vez por si un Chatwoot
    // futuro ignorara alguna condición. Entre varias abiertas, la más nueva.
    const open = payloadOf<{ id: number; inbox_id?: number; status?: string }>(existing.data)
      .filter((row) => row.inbox_id === inboxId && row.status !== 'resolved')
      .sort((left, right) => right.id - left.id)[0];

    if (open) return { conversationId: open.id, created: false };
  }

  const sourceId = await resolveSourceId(ctx, contactId, inboxId);

  if (typeof sourceId !== 'string') return sourceId;

  const created = await request<{ id?: number; payload?: { id?: number } }>(ctx, 'POST', '/conversations', {
    inbox_id: inboxId,
    contact_id: contactId,
    source_id: sourceId,
  });
  const id = created.data?.id ?? created.data?.payload?.id;

  if (!created.ok || typeof id !== 'number') {
    return fail(`Chatwoot could not open a conversation: ${JSON.stringify(created.data).slice(0, 200)}`);
  }

  return { conversationId: id, created: true };
};

// Lo puro de las plantillas —renderizar, armar `template_params`, validar— vive
// en `shared/`, donde también lo lee la bandeja para su vista previa. Se
// reexporta aquí para que los llamantes de siempre no cambien.
export type { TemplateForSending } from 'src/shared/whatsapp-template';
export {
  buildTemplateParams,
  cleanTemplateValue,
  missingTemplateValues,
  renderTemplate,
  templateBlockText,
  templateBlocker,
  validateTemplateValues,
} from 'src/shared/whatsapp-template';
import { type OperationErrorCode, failure } from 'src/shared/operation-errors';

export const sendTemplateMessage = async (
  ctx: OperationContext,
  { conversationId, template, values }: { conversationId: number; template: TemplateForSending; values: string[] },
) =>
  request<{ id?: number }>(ctx, 'POST', `/conversations/${conversationId}/messages`, {
    content: renderTemplate(template, values),
    message_type: 'outgoing',
    template_params: buildTemplateParams(template, values),
  });

export const sendTextMessage = async (
  ctx: OperationContext,
  { conversationId, content }: { conversationId: number; content: string },
) =>
  request<{ id?: number }>(ctx, 'POST', `/conversations/${conversationId}/messages`, {
    content,
    message_type: 'outgoing',
  });

/** Una plantilla del espejo, lista para mandar, con el id de Chatwoot de su bandeja. `null` si no existe. */
export const loadTemplateForSending = async (
  client: CoreApiClient,
  templateId: string,
): Promise<{ template: TemplateForSending; inboxId: number | null } | null> => {
  const found = await client.query({
    chatWhatsappTemplates: {
      __args: { filter: { id: { eq: templateId } }, first: 1 },
      edges: {
        node: {
          id: true,
          name: true,
          language: true,
          category: true,
          status: true,
          parameterFormat: true,
          provider: true,
          bodyText: true,
          variableNames: true,
          sendLimitation: true,
          chatInbox: { chatwootInboxId: true },
        },
      },
    },
  });
  const node = found.chatWhatsappTemplates?.edges?.[0]?.node as
    | (TemplateForSending & { chatInbox: { chatwootInboxId: number | null } | null })
    | undefined;

  if (!node) return null;

  const inboxId = node.chatInbox?.chatwootInboxId;

  return {
    template: {
      name: node.name,
      language: node.language,
      category: node.category ?? '',
      status: node.status,
      parameterFormat: node.parameterFormat,
      // Decide si los valores van planos (Twilio) o bajo `body` (Meta).
      provider: node.provider ?? null,
      bodyText: node.bodyText ?? '',
      variableNames: Array.isArray(node.variableNames) ? node.variableNames : [],
      sendLimitation: node.sendLimitation ?? '',
    },
    inboxId: typeof inboxId === 'number' ? inboxId : null,
  };
};

export type SendConversationTemplateInput = {
  conversationId?: unknown;
  templateId?: unknown;
  /** Por nombre de variable: `{ customer_name: 'Ana' }`, `{ '1': 'Ana' }`. */
  values?: unknown;
};

/**
 * Manda una plantilla en una conversación que ya existe: la del selector de la bandeja.
 *
 * Todo lo que puede fallar se comprueba **antes** de llamar a Chatwoot, porque
 * después ya no se entera nadie: Chatwoot acepta la petición y el fallo llega
 * más tarde como `failed` en el hilo, o no llega nunca —una variable que falta
 * la rellena Twilio con su ejemplo (#77)—. Y cada envío lo cobra el proveedor.
 *
 * Los valores vienen **por nombre** y no en orden: si la reconciliación cambió la
 * plantilla entre que el agente abrió el formulario y pulsó enviar, un array se
 * desplazaría en silencio y cada valor caería en el hueco de al lado. Por
 * nombre, lo que no casa se rechaza.
 */
export const sendConversationTemplate = async (
  ctx: OperationContext,
  client: CoreApiClient,
  input: SendConversationTemplateInput,
): Promise<(ChatwootResult<{ id?: number }> & { content: string }) | Failure> => {
  const conversationId = typeof input.conversationId === 'number' ? input.conversationId : Number.NaN;
  const templateId = typeof input.templateId === 'string' ? input.templateId.trim() : '';
  const values =
    input.values !== null && typeof input.values === 'object' && !Array.isArray(input.values)
      ? (input.values as Record<string, unknown>)
      : null;

  if (!Number.isInteger(conversationId) || conversationId <= 0) return failure('INVALID_REQUEST', 'invalid conversationId');
  if (templateId === '') return failure('INVALID_REQUEST', 'invalid templateId');
  if (!values) return failure('TEMPLATE_VALUES_MISSING', 'the template values are missing', { names: '' });

  const loaded = await loadTemplateForSending(client, templateId);

  if (!loaded) return failure('TEMPLATE_GONE', 'The template is no longer in the catalog.');

  const { template, inboxId } = loaded;
  const blocker = templateBlocker(template);

  if (blocker) return failure(blocker.code, templateBlockText(blocker), blocker.code === 'TEMPLATE_LIMITED' ? { limitation: blocker.limitation } : undefined);

  const names = Object.keys(values);
  const changed =
    names.length !== template.variableNames.length ||
    template.variableNames.some((name) => !names.includes(name));

  if (changed) return failure('TEMPLATE_CHANGED', 'The template changed since it was picked.');

  const list = template.variableNames.map((name) => {
    const value = values[name];

    return typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value);
  });
  const missing = missingTemplateValues(template, list);

  if (missing.length > 0) {
    const names = missing.map((name) => `{{${name}}}`).join(', ');

    return failure('TEMPLATE_VALUES_MISSING', `Values missing: ${names}.`, { names });
  }

  if (list.some(hasLiquid)) {
    return failure('TEMPLATE_VALUE_LIQUID', 'A value has «{{» or «{%»: Chatwoot would read it as a variable and it would arrive empty.');
  }

  // La conversación de verdad, no la del espejo: su bandeja decide por dónde
  // sale, y una plantilla de otra bandeja no existe en ese canal.
  const conversation = await request<{ inbox_id?: number }>(ctx, 'GET', `/conversations/${conversationId}`);

  if (!conversation.ok) {
    return failure('NOT_FOUND', `Chatwoot did not find conversation ${conversationId} (${chatwootReason(conversation)}).`, { thing: 'CONVERSATION' });
  }

  if (typeof inboxId !== 'number' || conversation.data?.inbox_id !== inboxId) {
    return failure('TEMPLATE_OTHER_INBOX', 'The template is of another inbox than the conversation.');
  }

  const sent = await sendTemplateMessage(ctx, { conversationId, template, values: list });

  if (!sent.ok) return failure('CHATWOOT_REJECTED', `Chatwoot refused the template: ${chatwootReason(sent)}`, { reason: chatwootReason(sent) });

  return { ...sent, content: renderTemplate(template, list) };
};
