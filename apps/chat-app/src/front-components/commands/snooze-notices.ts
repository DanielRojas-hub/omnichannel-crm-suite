import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import { snoozeNotices } from 'src/ui/chat-api';
import { type SnoozePreset, snoozeUntil, whenLabel } from 'src/ui/snooze';

// Posponer avisos (#12), con las tres salidas de Chatwoot que se pueden pedir sin
// fecha libre. Mientras tanto, los avisos no salen en las vistas de avisos; al
// vencer, el barrido de SLA los devuelve sin leer y arriba.
export const snoozeSelectedNotices = async (ids: string[], option: SnoozePreset): Promise<void> => {
  if (ids.length === 0) return;

  const ahora = new Date();
  const hasta = snoozeUntil(option, ahora);
  const { hechos, fallidos } = await snoozeNotices(ids, hasta.toISOString());
  const cuando = whenLabel(hasta, ahora);

  enqueueSnackbar({
    message:
      fallidos === 0
        ? hechos === 1
          ? t('Notice snoozed until {when}', { when: cuando })
          : t('{count} notices snoozed until {when}', { count: hechos, when: cuando })
        : t('{count} snoozed until {when}; {failed} failed', {
            count: hechos,
            when: cuando,
            failed: fallidos,
          }),
    variant: fallidos === 0 ? 'success' : 'warning',
  });
};
