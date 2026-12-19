import { CoreApiClient } from 'twenty-client-sdk/core';

import { type TemplateProvider, extractVariables } from 'src/shared/whatsapp-template';

import { onlyChanged } from '../chatwoot-webhook/diff';
import { createUnlessRaced, includingDeleted } from '../chatwoot-webhook/mirror-shared';
import { callChatwoot } from './client';
import type { OperationContext } from './operations';

// Las plantillas de WhatsApp, espejadas.
//
// DOS PROVEEDORES, UNA FORMA
// Chatwoot guarda las plantillas tal cual se las da el proveedor: Meta (Cloud
// API y 360dialog) en `channel.message_templates`, con `components[]` y
// `parameter_format`; Twilio en `channel.content_templates`, con `friendly_name`,
// `body` y un mapa `variables`. `GET /inboxes/{id}/message_templates` devuelve
// una lista u otra según la bandeja, y aquí se aplanan a lo que el paso de
// workflow necesita: nombre, idioma, cuerpo, y la lista ordenada de huecos.
//
// LOS HUECOS SE EXTRAEN AQUÍ, NO EN EL PASO
// El formulario del paso es estático (docs/pendientes.md): no puede leer la
// plantilla elegida y pintar sus variables. Así que la ficha de la plantilla
// enseña la lista numerada, y el paso tiene seis huecos fijos que se rellenan en
// ese orden. La extracción sigue la de Chatwoot (`TemplateNormalizer.js`):
// `{{1}}`, `{{2}}` o `{{nombre}}`, en orden de aparición y sin repetir. Vive en
// `shared/whatsapp-template.ts` porque el selector de la bandeja la usa igual.
//
// LO QUE NO SE PUEDE MANDAR DESDE TWENTY
// Ni el paso ni la bandeja saben pedir más que el cuerpo: una cabecera con
// imagen, una variable en la cabecera o en la URL de un botón, o un código de
// un solo uso piden datos que no preguntan, y sin ellos el proveedor rechaza la
// plantilla después de que Chatwoot la haya aceptado. `sendLimitation` lo dice
// al espejarla, y el menú la enseña apagada con el motivo.

export type { TemplateProvider } from 'src/shared/whatsapp-template';
export { extractVariables } from 'src/shared/whatsapp-template';

export type NormalizedTemplate = {
  chatwootKey: string;
  name: string;
  language: string;
  category: string;
  status: 'APPROVED';
  parameterFormat: 'POSITIONAL' | 'NAMED';
  provider: TemplateProvider;
  bodyText: string;
  headerFormat: string;
  footerText: string;
  /** Por qué Twenty no puede mandarla; `''` si puede. */
  sendLimitation: string;
  variableNames: string[];
  variableCount: number;
  exampleValues: string[];
};

export const templateKey = (inboxId: number, name: string, language: string): string =>
  `${inboxId}:${name}:${language.toLowerCase()}`;

const isApproved = (status: unknown): boolean =>
  typeof status === 'string' && status.toLowerCase() === 'approved';

type MetaButton = {
  type?: string;
  url?: string;
  text?: string;
};

type MetaComponent = {
  type?: string;
  format?: string;
  text?: string;
  buttons?: MetaButton[];
  example?: {
    body_text?: string[][];
    body_text_named_params?: { param_name?: string; example?: string }[];
  };
};

export type MetaTemplateRow = {
  name?: string;
  language?: string;
  category?: string;
  status?: string;
  parameter_format?: string;
  components?: MetaComponent[];
};

const MEDIA_HEADERS: Record<string, string> = {
  IMAGE: 'necesita una imagen en la cabecera',
  VIDEO: 'necesita un vídeo en la cabecera',
  DOCUMENT: 'necesita un documento en la cabecera',
  LOCATION: 'necesita una ubicación en la cabecera',
};

const UNSUPPORTED_BUTTONS: Record<string, string> = {
  COPY_CODE: 'tiene un botón de código',
  OTP: 'tiene un botón de código de un solo uso',
  FLOW: 'tiene un botón de formulario (Flow)',
  CATALOG: 'tiene un botón de catálogo',
  MPM: 'tiene un botón de catálogo',
};

/** Por qué Twenty no puede mandar esta plantilla de Meta, o `''` si puede. */
export const metaSendLimitation = (row: MetaTemplateRow): string => {
  if ((row.category ?? '').toUpperCase() === 'AUTHENTICATION') {
    return 'es de autenticación: lleva un código de un solo uso';
  }

  for (const component of row.components ?? []) {
    const type = (component.type ?? '').toUpperCase();

    if (type === 'CAROUSEL') return 'es un carrusel';
    if (type === 'LIMITED_TIME_OFFER') return 'es una oferta con tiempo límite';

    if (type === 'HEADER') {
      const format = (component.format ?? '').toUpperCase();

      if (MEDIA_HEADERS[format]) return MEDIA_HEADERS[format];
      if (format === 'TEXT' && extractVariables(component.text).length > 0) return 'la cabecera tiene variables';
    }

    if (type === 'BUTTONS') {
      for (const button of component.buttons ?? []) {
        const kind = (button.type ?? '').toUpperCase();

        if (UNSUPPORTED_BUTTONS[kind]) return UNSUPPORTED_BUTTONS[kind];
        if (kind === 'URL' && (button.url ?? '').includes('{{')) return 'tiene un botón con enlace variable';
      }
    }
  }

  return '';
};

export const normalizeMetaTemplate = (
  row: MetaTemplateRow,
  inboxId: number,
): NormalizedTemplate | null => {
  if (!row.name || !row.language || !isApproved(row.status)) return null;

  const components = row.components ?? [];
  const body = components.find((component) => component.type === 'BODY');
  const header = components.find((component) => component.type === 'HEADER');
  const footer = components.find((component) => component.type === 'FOOTER');
  const named = row.parameter_format === 'NAMED';
  const variableNames = extractVariables(body?.text);
  const exampleValues = named
    ? (body?.example?.body_text_named_params ?? []).map((entry) => entry.example ?? '')
    : (body?.example?.body_text?.[0] ?? []).map((value) => String(value));

  return {
    chatwootKey: templateKey(inboxId, row.name, row.language),
    name: row.name,
    language: row.language,
    category: row.category ?? '',
    status: 'APPROVED',
    parameterFormat: named ? 'NAMED' : 'POSITIONAL',
    provider: 'META',
    bodyText: body?.text ?? '',
    headerFormat: header?.format ?? '',
    footerText: footer?.text ?? '',
    sendLimitation: metaSendLimitation(row),
    variableNames,
    variableCount: variableNames.length,
    exampleValues: exampleValues.slice(0, variableNames.length),
  };
};

export type TwilioTemplateRow = {
  content_sid?: string;
  friendly_name?: string;
  language?: string;
  status?: string;
  category?: string;
  template_type?: string;
  media_type?: string | null;
  body?: string;
  variables?: Record<string, string> | null;
  types?: Record<string, { body?: string }> | null;
};

/**
 * Los tipos de Twilio que Chatwoot rellena con las variables del cuerpo
 * (`twilio/template_processor_service.rb`, `build_content_variables`). A
 * cualquier otro le manda `{}`, y `media` además necesita la URL del fichero.
 */
const TWILIO_TEXT_TYPES = new Set(['text', 'quick_reply', 'call_to_action']);

/** Por qué Twenty no puede mandar esta plantilla de Twilio, o `''` si puede. */
export const twilioSendLimitation = (row: TwilioTemplateRow): string => {
  const type = row.template_type;

  if (!type || TWILIO_TEXT_TYPES.has(type)) return '';

  return type === 'media'
    ? 'lleva un fichero (plantilla multimedia)'
    : `es de tipo «${type}», que Chatwoot no sabe rellenar`;
};

export const normalizeTwilioTemplate = (
  row: TwilioTemplateRow,
  inboxId: number,
): NormalizedTemplate | null => {
  if (!row.friendly_name || !row.language || !isApproved(row.status)) return null;

  const bodyText =
    row.body ?? Object.values(row.types ?? {}).find((type) => typeof type?.body === 'string')?.body ?? '';
  const fromBody = extractVariables(bodyText);
  const fromMap = Object.keys(row.variables ?? {}).sort((a, b) => Number(a) - Number(b));
  const variableNames = fromBody.length > 0 ? fromBody : fromMap;

  return {
    chatwootKey: templateKey(inboxId, row.friendly_name, row.language),
    name: row.friendly_name,
    language: row.language,
    category: row.category ?? '',
    status: 'APPROVED',
    parameterFormat: 'POSITIONAL',
    provider: 'TWILIO',
    bodyText,
    headerFormat: '',
    footerText: '',
    sendLimitation: twilioSendLimitation(row),
    variableNames,
    variableCount: variableNames.length,
    exampleValues: variableNames.map((name) => row.variables?.[name] ?? ''),
  };
};

/** Twilio's rows carry a `content_sid`; Meta's never do. */
export const normalizeTemplate = (row: unknown, inboxId: number): NormalizedTemplate | null => {
  const record = (row ?? {}) as Record<string, unknown>;

  return 'content_sid' in record || 'friendly_name' in record
    ? normalizeTwilioTemplate(record as TwilioTemplateRow, inboxId)
    : normalizeMetaTemplate(record as MetaTemplateRow, inboxId);
};

const payloadOf = (data: unknown): unknown[] => {
  if (Array.isArray(data)) return data;

  const wrapped = (data as { payload?: unknown[] } | undefined)?.payload;

  return Array.isArray(wrapped) ? wrapped : [];
};

export type ReconcileTemplatesResult = {
  inboxes: number;
  checked: number;
  updated: number;
  removed: number;
};

/**
 * Pone al día el catálogo: lee las plantillas de cada bandeja de WhatsApp activa
 * y espeja las aprobadas. Una que ya no está pasa a REMOVED; una fila borrada en
 * el CRM se respeta y no se recrea (#29).
 */
export const reconcileTemplates = async (ctx: OperationContext): Promise<ReconcileTemplatesResult> => {
  const client = new CoreApiClient();

  const inboxes = await client.query({
    chatInboxes: {
      __args: {
        filter: { and: [{ channelType: { eq: 'WHATSAPP' } }, { isActive: { eq: true } }] },
        first: 100,
      },
      edges: { node: { id: true, chatwootInboxId: true, name: true } },
    },
  });

  const inboxRows = ((inboxes.chatInboxes?.edges ?? []) as { node: unknown }[])
    .map((edge) => edge.node as { id: string; chatwootInboxId: number | null })
    .filter((row) => typeof row.chatwootInboxId === 'number');

  const existing = await client.query({
    chatWhatsappTemplates: {
      __args: { first: 500, filter: includingDeleted },
      edges: {
        node: {
          id: true,
          deletedAt: true,
          chatwootKey: true,
          name: true,
          language: true,
          category: true,
          status: true,
          parameterFormat: true,
          provider: true,
          bodyText: true,
          headerFormat: true,
          footerText: true,
          // Se lee aunque aquí no se use: `desired` siempre lo trae, y si no
          // estuviera en la selección `onlyChanged` lo compararía contra
          // `undefined` y reescribiría cada plantilla en cada pasada.
          sendLimitation: true,
          variableNames: true,
          variableCount: true,
          exampleValues: true,
          chatInboxId: true,
        },
      },
    },
  });

  const mirrored = new Map<string, any>();

  for (const edge of existing.chatWhatsappTemplates?.edges ?? []) {
    const node = edge.node as any;

    if (typeof node.chatwootKey === 'string') mirrored.set(node.chatwootKey, node);
  }

  const now = new Date().toISOString();
  let checked = 0;
  let updated = 0;
  let removed = 0;

  for (const inbox of inboxRows) {
    const response = await callChatwoot(
      ctx.session.baseUrl,
      ctx.token,
      'GET',
      ctx.session.account(`/inboxes/${inbox.chatwootInboxId}/message_templates`),
    );

    if (!response.ok) continue;

    const live = new Set<string>();

    for (const raw of payloadOf(response.data)) {
      const template = normalizeTemplate(raw, inbox.chatwootInboxId as number);

      if (!template) continue;

      checked += 1;
      live.add(template.chatwootKey);

      const node = mirrored.get(template.chatwootKey);

      if (node?.deletedAt) continue;

      const desired = { ...template, chatInboxId: inbox.id };

      if (!node) {
        await createUnlessRaced(
          () =>
            client.mutation({
              createChatWhatsappTemplate: {
                __args: { data: { ...desired, lastSyncedAt: now } },
                id: true,
              },
            }),
          async () => null,
        );
        updated += 1;
        continue;
      }

      const changes = onlyChanged(desired as Record<string, unknown>, node);

      if (Object.keys(changes).length === 0) continue;

      await client.mutation({
        updateChatWhatsappTemplate: {
          __args: { id: node.id, data: { ...changes, lastSyncedAt: now } },
          id: true,
        },
      });
      updated += 1;
    }

    // Lo que esta bandeja ya no ofrece se retira, no se borra: un paso de
    // workflow puede seguir apuntándolo y el error tiene que decir por qué.
    for (const [key, node] of mirrored) {
      if (node.chatInboxId !== inbox.id || node.deletedAt || node.status === 'REMOVED') continue;
      if (live.has(key)) continue;

      await client.mutation({
        updateChatWhatsappTemplate: {
          __args: { id: node.id, data: { status: 'REMOVED', lastSyncedAt: now } },
          id: true,
        },
      });
      removed += 1;
    }
  }

  return { inboxes: inboxRows.length, checked, updated, removed };
};

/** Pide a Chatwoot que vuelva a bajar las plantillas del proveedor. Es asíncrono y de administrador. */
export const requestTemplateSync = async (ctx: OperationContext): Promise<{ requested: number }> => {
  const client = new CoreApiClient();
  const inboxes = await client.query({
    chatInboxes: {
      __args: {
        filter: { and: [{ channelType: { eq: 'WHATSAPP' } }, { isActive: { eq: true } }] },
        first: 100,
      },
      edges: { node: { chatwootInboxId: true } },
    },
  });

  let requested = 0;

  for (const edge of (inboxes.chatInboxes?.edges ?? []) as { node: unknown }[]) {
    const inboxId = (edge.node as { chatwootInboxId: number | null }).chatwootInboxId;

    if (typeof inboxId !== 'number') continue;

    const response = await callChatwoot(
      ctx.session.baseUrl,
      ctx.token,
      'POST',
      ctx.session.account(`/inboxes/${inboxId}/sync_templates`),
      {},
    );

    if (response.ok) requested += 1;
  }

  return { requested };
};
