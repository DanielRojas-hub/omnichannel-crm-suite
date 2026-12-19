import { enqueueSnackbar,
  t,
} from 'twenty-sdk/front-component';

import { runOnSelected } from 'src/front-components/commands/bulk-command';

// El cuerpo de los comandos «Reabrir» y «Marcar como pendiente».
//
// El estado se edita también en la ficha desde que es SELECT (#72); estos
// comandos quedan para cambiar varias conversaciones a la vez desde una tabla.
// Posponer ya no está aquí (2026-09-26): se hace poniendo la fecha en el campo
// «Pospuesto hasta» de la ficha, que `chat-push-conversation-edit` lleva a
// Chatwoot.
//
// Sin confirmación, a diferencia de «Resolver»: reabrir o dejar pendiente no
// sacan nada de la vista de nadie de forma difícil de deshacer.

// Función y no constante: una constante de módulo con `t()` se evalúa al
// importarlo, que puede ser antes de que el catálogo esté cargado.
const doneLabel = (status: 'open' | 'pending'): string =>
  ({
    open: t('reopened'),
    pending: t('marked pending'),
  })[status];

export const setStatusOnSelected = async (
  recordIds: string[],
  status: 'open' | 'pending',
) => {
  const { hechas, fallidas } = await runOnSelected(
    recordIds,
    'toggle-status',
    (conversationId) => ({ conversationId, status }),
  );

  enqueueSnackbar({
    message:
      fallidas === 0
        ? t('{count} {done}', { count: hechas, done: doneLabel(status) })
        : t('{count} {done}, {failed} failed', {
            count: hechas,
            done: doneLabel(status),
            failed: fallidas,
          }),
    variant: fallidas === 0 ? 'success' : 'warning',
  });
};
