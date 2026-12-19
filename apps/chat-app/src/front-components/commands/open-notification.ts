import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import { openConversationInInbox } from 'src/front-components/commands/open-in-inbox';
import { fetchNotificationTarget, markNotificationRead } from 'src/ui/chat-api';

// «Abrir conversación» sobre un aviso (#12).
//
// En Chatwoot, abrir un aviso abre la conversación al lado. Aquí la bandeja es
// una página propia, así que el comando hace el recorrido entero:
//
//   1. busca la conversación del aviso;
//   2. la lleva a la bandeja (`open-in-inbox.ts`, lo mismo que «Abrir en la
//      Bandeja» sobre una conversación);
//   3. y antes de irse marca el aviso como leído.
//
// Lo que falla se dice en pantalla y no navega.

export const openNotificationInInbox = async (notificationId: string | undefined): Promise<void> => {
  if (!notificationId) return;

  const target = await fetchNotificationTarget(notificationId).catch(() => null);

  if (!target) {
    enqueueSnackbar({ message: t('The notice could not be read'), variant: 'error' });

    return;
  }

  if (!target.conversationId) {
    enqueueSnackbar({ message: t('This notice does not belong to any conversation'), variant: 'info' });

    return;
  }

  // Si marcarlo falla —sin permiso de escritura, por ejemplo— se abre igual: lo
  // que se pidió es ver la conversación.
  await openConversationInInbox(target.conversationId, async () => {
    if (!target.isRead) await markNotificationRead(notificationId).catch(() => undefined);
  });
};
