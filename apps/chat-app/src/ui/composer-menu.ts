import { t } from 'twenty-sdk/front-component';

import { templateBlocker } from 'src/shared/whatsapp-template';

import type { WhatsappTemplate } from './chat-types';
import type { ReplyWindow } from './reply-window';

// El selector del composer, fuera del componente para poder probarlo.
//
// UN BOTÓN JUNTO A «ENVIAR» (2026-09-26)
// Sustituye a los menús `/` y `#` de Chatwoot, que se abrían escribiendo: el
// dueño quitó todos los atajos de teclado. Lo que ofrece depende de cómo está
// la conversación:
//   · con la ventana abierta, o escribiendo una nota: las respuestas rápidas;
//   · con la ventana de WhatsApp cerrada: las plantillas aprobadas de su
//     bandeja, que es lo único que saldría;
//   · si no se puede escribir, nada, y el botón dice por qué.
// Elegir no envía: la respuesta rápida se pone en el cuadro de texto y la
// plantilla en su formulario, con la vista previa; se envía con «Enviar».
//
// Las macros ya no se ofrecen aquí. Sus funciones se quedan: las usan la IA y el
// workflow «Run a chat macro».

export type CannedEntry = { id: number | string; short_code: string; content: string };

export type PickerMode =
  | { kind: 'canned' }
  | { kind: 'templates' }
  | { kind: 'none'; reason: string };

export type PickerItem =
  | { kind: 'canned'; id: number | string; title: string; preview: string }
  | {
      kind: 'template';
      id: string;
      title: string;
      preview: string;
      /** Por qué no se puede elegir, o `null`. */
      disabled: string | null;
    };

/** Tope de filas: la lista tiene buscador, y más de esto no se lee. */
const MAX_ITEMS = 50;

/** Qué abre el botón, o por qué no abre nada. */
export const pickerModeOf = ({
  isNote,
  replyWindow,
  templateCount,
}: {
  isNote: boolean;
  replyWindow: Pick<ReplyWindow, 'closed' | 'reason' | 'templatesAvailable'>;
  /** Las plantillas aprobadas de la bandeja de la conversación; 0 fuera de WhatsApp. */
  templateCount: number;
}): PickerMode => {
  // Ni respuesta ni nota: la nota también se guarda en Chatwoot (#33).
  if (replyWindow.reason === 'gone') {
    return { kind: 'none', reason: t('This conversation is no longer in Chatwoot: nothing can be written in it.') };
  }

  // Una nota no sale al cliente, y no la frena la ventana.
  if (isNote || !replyWindow.closed) return { kind: 'canned' };

  if (!replyWindow.templatesAvailable) {
    return { kind: 'none', reason: t('The reply window is closed: you have to wait for the customer to write.') };
  }

  return templateCount > 0
    ? { kind: 'templates' }
    : { kind: 'none', reason: t('The window is closed and this inbox has no approved templates.') };
};

/** Lo que lista el selector, filtrado por lo que se busca. */
export const pickerItems = ({
  mode,
  term,
  cannedResponses,
  templates,
}: {
  mode: PickerMode;
  term: string;
  cannedResponses: CannedEntry[];
  templates: WhatsappTemplate[];
}): PickerItem[] => {
  const needle = term.trim().toLowerCase();
  const matches = (...texts: string[]) => needle === '' || texts.some((text) => text.toLowerCase().includes(needle));

  if (mode.kind === 'canned') {
    return cannedResponses
      .filter((entry) => matches(entry.short_code, entry.content))
      .slice(0, MAX_ITEMS)
      .map((entry) => ({ kind: 'canned' as const, id: entry.id, title: entry.short_code, preview: entry.content }));
  }

  if (mode.kind === 'templates') {
    return templates
      .filter((template) => matches(template.name, template.bodyText))
      .slice(0, MAX_ITEMS)
      .map((template) => {
        const blocker = templateBlocker(template);
        // Dicho aquí, en el idioma de quien mira: el motivo llega con un código (#194).
        const reason = !blocker
          ? null
          : blocker.code === 'TEMPLATE_NOT_APPROVED'
            ? t('The template is no longer approved: the provider withdrew it.')
            : t('It cannot be sent from Twenty: {limitation}.', { limitation: blocker.limitation });

        return {
          kind: 'template' as const,
          id: template.id,
          title: `${template.name} · ${template.language}`,
          preview: reason ?? template.bodyText,
          disabled: reason,
        };
      });
  }

  return [];
};

/**
 * La respuesta rápida en el cuadro de texto: sola si estaba vacío, y si no, en
 * una línea nueva debajo de lo escrito. No pisa nada.
 */
export const withCanned = (draft: string, content: string): string => {
  if (draft.trim() === '') return content;

  return draft.endsWith('\n') ? `${draft}${content}` : `${draft}\n${content}`;
};

/**
 * Los valores que llegan rellenados, sin pisar lo que el agente ya escribió:
 * llegan por red, y en ese rato puede haber empezado a teclear.
 */
export const mergeFilledValues = (
  current: Record<string, string>,
  filled: Record<string, string>,
): Record<string, string> => {
  const merged = { ...current };

  for (const [name, value] of Object.entries(filled)) {
    if ((merged[name] ?? '').trim() === '' && value.trim() !== '') merged[name] = value;
  }

  return merged;
};
