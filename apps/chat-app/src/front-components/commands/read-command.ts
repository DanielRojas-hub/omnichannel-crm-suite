import { enqueueSnackbar,
  t,
} from 'twenty-sdk/front-component';

import { runOnSelected } from 'src/front-components/commands/bulk-command';

// Marcar como leídas o no leídas (#13), como el menú de la tarjeta de Chatwoot.
// Las dos operaciones escriben también el espejo, porque Chatwoot no manda
// webhook de esto; ver `handlers/chatwoot/read-state.ts`.
export const setReadOnSelected = async (recordIds: string[], read: boolean) => {
  const { hechas, fallidas } = await runOnSelected(
    recordIds,
    read ? 'mark-read' : 'mark-unread',
    (conversationId) => ({ conversationId }),
  );
  const listas =
    hechas === 1
      ? read
        ? t('Marked as read')
        : t('Marked as unread')
      : read
      ? t('{hechas} marked as read', { hechas })
      : t('{hechas} marked as unread', { hechas });

  enqueueSnackbar({
    message: fallidas === 0 ? listas : `${listas}, ${fallidas} fallaron`,
    variant: fallidas === 0 ? 'success' : 'warning',
  });
};
