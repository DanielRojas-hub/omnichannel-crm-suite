import { senderLabel } from './chat-format';
import type { AskAiIntent, Message } from './chat-types';
import { t } from 'twenty-sdk/front-component';

// La pregunta que los comandos de IA dejan escrita en el asistente de Twenty, y
// el UUID de una pestaña de la ficha para abrirla desde fuera.
//
// Puro a propósito —sin React ni SDK— para que `node --test` lo cargue. La usan
// los tres comandos ⌘K del asistente («Resumir el hilo», «Proponer respuesta»,
// «Sugerir etiquetas»), que es donde acabaron esos botones cuando la columna de
// acciones de la bandeja se fue.

// Función y no constante (#236): una constante de módulo con `t()` se evalúa al
// importarla, que puede ser antes de que el catálogo esté cargado, y el
// asistente recibía la pregunta en inglés con la interfaz en español.
const askOf = (intent: Exclude<AskAiIntent, 'labels'>): string =>
  intent === 'summary'
    ? t('Summarize this support conversation: what the customer wanted, what was done and what is left.')
    : t('Draft the next reply to the customer. Do not send it: I review it first.');

/**
 * Solo los últimos treinta mensajes con texto: mandar el hilo entero costaría
 * contexto y traería lo que ya nadie recuerda, y el asistente puede pedir más
 * con sus herramientas porque los objetos del espejo son buscables.
 */
export const askAiPrompt = (
  intent: AskAiIntent,
  displayId: number | null,
  messages: Message[],
  labelTitles: string[],
): string => {
  // Fuera también las de actividad («X set the priority to high», «marked as
  // pending»): son Chatwoot contando lo que pasó, no conversación, y con la voz
  // de «Agente» se leerían como si alguien se lo hubiera dicho al cliente.
  const thread = messages
    .filter(
      (message) =>
        !message.isDeleted &&
        message.messageType !== 'ACTIVITY' &&
        (message.content ?? '').trim().length > 0,
    )
    .slice(-30)
    .map((message) => {
      const voice = message.isPrivate
        ? t('Internal note')
        : message.messageType === 'INCOMING'
          ? `${t('Customer')}${senderLabel(message) ? ` (${senderLabel(message)})` : ''}`
          : `${t('Agent')}${senderLabel(message) ? ` (${senderLabel(message)})` : ''}`;

      return `${voice}: ${(message.content ?? '').trim()}`;
    })
    .join('\n');

  const ask =
    intent === 'labels'
      ? t('Suggest at most two labels for this conversation, choosing only among these: {labels}.', {
          labels: labelTitles.join(', '),
        })
      : askOf(intent);

  return `${ask}\n\n${t('Conversation')} #${displayId ?? ''}:\n${thread}`;
};

type LayoutNode = {
  universalIdentifier?: string | null;
  tabs?: { id?: string | null; universalIdentifier?: string | null }[] | null;
};

/**
 * El UUID de base de datos de una pestaña, que es lo que `openSidePanelPage`
 * espera en `tab`: el universalIdentifier del manifiesto no le sirve, y el UUID
 * lo genera cada instalación.
 */
export const pickTabId = (
  layouts: LayoutNode[],
  layoutUniversalIdentifier: string,
  tabUniversalIdentifier: string,
): string | null =>
  layouts
    .find((layout) => layout.universalIdentifier === layoutUniversalIdentifier)
    ?.tabs?.find((tab) => tab.universalIdentifier === tabUniversalIdentifier)?.id ?? null;

/**
 * El UUID de base de datos de un page layout, para
 * `navigate(AppPath.PageLayoutPage)`. Como con las pestañas: la ruta quiere el id
 * que genera cada instalación, no el universalIdentifier del manifiesto.
 */
export const pickPageLayoutId = (
  layouts: { id?: string | null; universalIdentifier?: string | null }[],
  layoutUniversalIdentifier: string,
): string | null =>
  layouts.find((layout) => layout.universalIdentifier === layoutUniversalIdentifier)?.id ?? null;
