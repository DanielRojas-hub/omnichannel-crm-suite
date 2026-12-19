import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  enqueueSnackbar,
  t,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';

import { CMD_URGENT_FC } from 'src/constants/universal-identifiers';
import { runOnSelected } from 'src/front-components/commands/bulk-command';

// «Marcar urgente».
//
// Es la única de las cuatro prioridades que merece un atajo: las otras tres se
// ponen mirando la conversación con calma, y esta se pone corriendo porque algo
// se está incendiando. Meter las cuatro en ⌘K llenaría el menú de opciones que
// nadie usa y haría más lento llegar a la que sí.
const MarkUrgent = () => {
  const recordIds = useSelectedRecordIds();

  const execute = async () => {
    const { hechas, fallidas } = await runOnSelected(
      recordIds,
      'set-priority',
      (conversationId) => ({ conversationId, priority: 'urgent' }),
    );

    enqueueSnackbar({
      // En el idioma de quien lo pulsa, y con singular (#236).
      message:
        fallidas === 0
          ? hechas === 1
            ? t('1 conversation marked urgent')
            : t('{count} conversations marked urgent', { count: hechas })
          : t('{count} marked urgent, {failed} failed', { count: hechas, failed: fallidas }),
      variant: fallidas === 0 ? 'success' : 'warning',
    });
  };

  return <Command execute={execute} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_URGENT_FC,
  name: 'mark-conversations-urgent-command',
  description: 'Sets urgent priority on the selected conversations.',
  isHeadless: true,
  component: MarkUrgent,
});
