import { AppPath, enqueueSnackbar, navigate, t } from 'twenty-sdk/front-component';

import { resolveInboxPageLayoutId } from 'src/ui/chat-api';
import { rememberSelectedConversation } from 'src/ui/inbox-memory';

// Llevar una conversación a la bandeja, desde donde se esté (#12, #235).
//
// La bandeja es una página propia, así que no se le puede decir «abre esta»:
// se le deja apuntada en el almacenamiento que comparten los front components
// de la app (`ui/inbox-memory.ts`), y al montar la abre aunque no entre en sus
// filtros. Si la bandeja no aparece se dice y no se navega: llegar sin la
// conversación abierta confundiría más que quedarse donde se estaba.
//
// `beforeLeaving` corre justo antes de navegar, que desmonta el comando: es donde
// el aviso se marca leído.

export const openConversationInInbox = async (
  conversationId: string,
  beforeLeaving?: () => Promise<void>,
): Promise<void> => {
  const pageLayoutId = await resolveInboxPageLayoutId();

  if (!pageLayoutId) {
    enqueueSnackbar({ message: t('The inbox was not found'), variant: 'error' });

    return;
  }

  rememberSelectedConversation(conversationId);
  await beforeLeaving?.();
  await navigate(AppPath.PageLayoutPage, { pageLayoutId });
};
