import {
  SidePanelPages,
  enqueueSnackbar,
  openSidePanelPage,
  t,
} from 'twenty-sdk/front-component';

import { assistantIsConfigured, fetchConversation, fetchThread, listLabels } from 'src/ui/chat-api';
import type { AskAiIntent } from 'src/ui/chat-types';
import { askAiPrompt } from 'src/ui/conversation-ops';

// El cuerpo de los tres comandos del asistente.
//
// Abren **el asistente de Twenty**, no uno nuestro (F10): la pregunta queda
// escrita con el hilo dentro y la envía la persona —el asistente redacta, la
// persona firma—.
//
// Desde un comando de la ficha, Twenty sí abre el panel del asistente con la
// pregunta escrita (medido). Desde otros sitios —la bandeja— solo la deja
// escrita sin abrir nada, así que el aviso sirve para los dos casos: dice que
// la pregunta está lista y que la envía la persona.

export const askAiAbout = async (recordIds: string[], intent: AskAiIntent) => {
  if (recordIds.length !== 1) {
    enqueueSnackbar({
      message: t('The assistant works on a single conversation: pick one.'),
      variant: 'info',
    });

    return;
  }

  const [recordId] = recordIds;

  // Sin proveedor de IA, un solo mensaje que lo diga (#238). Ocultar los
  // comandos no se puede en 2.41: la condición de un comando no ve ni los
  // ajustes de la app ni la configuración de la IA.
  if (!(await assistantIsConfigured())) {
    enqueueSnackbar({
      message: t('The assistant has no AI provider in this workspace: ask the administrator to set one up.'),
      variant: 'info',
      dedupeKey: 'chat-ask-ai',
    });

    return;
  }

  try {
    const [conversation, { messages }, labels] = await Promise.all([
      fetchConversation(recordId),
      fetchThread(recordId),
      intent === 'labels' ? listLabels() : Promise.resolve([]),
    ]);

    // Sin catálogo no hay nada entre lo que elegir: la pregunta saldría con una
    // lista vacía y el asistente se inventaría las etiquetas. Pasa de verdad en
    // una cuenta recién creada, y las etiquetas solo se crean en Chatwoot.
    if (intent === 'labels' && labels.length === 0) {
      enqueueSnackbar({
        message: t('The account has no labels yet: they are created in Chatwoot.'),
        variant: 'info',
        dedupeKey: 'chat-ask-ai',
      });

      return;
    }

    await openSidePanelPage({
      page: SidePanelPages.AskAI,
      pageTitle: t('Assistant'),
      preprompt: {
        text: askAiPrompt(
          intent,
          conversation?.displayId ?? null,
          messages,
          labels.map((label) => label.title),
        ),
        mode: 'PREFILL',
      },
    });

    enqueueSnackbar({
      message: t('The question is ready in the assistant: review it and send it.'),
      variant: 'info',
      dedupeKey: 'chat-ask-ai',
    });
  } catch {
    enqueueSnackbar({ message: t('The thread could not be read for the assistant'), variant: 'error' });
  }
};
