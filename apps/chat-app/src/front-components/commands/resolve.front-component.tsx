import { defineFrontComponent } from 'twenty-sdk/define';
import {
  CommandModal,
  enqueueSnackbar,
  useSelectedRecordIds,
  t,
} from 'twenty-sdk/front-component';

import { CMD_RESOLVE_FC } from 'src/constants/universal-identifiers';
import { runOnSelected } from 'src/front-components/commands/bulk-command';

// «Resolver», el atajo que más veces al día usa un agente.
//
// Confirma antes de escribir, y no es ceremonia: esto se ejecuta sobre lo
// **seleccionado**, y en una vista de tabla es facilísimo tener cincuenta filas
// marcadas sin darse cuenta. Resolver cincuenta conversaciones por error las
// saca de la bandeja de todo el equipo, y deshacerlo es abrirlas de una en una.
const ResolveConversations = () => {
  const recordIds = useSelectedRecordIds();

  const execute = async () => {
    const { hechas, fallidas } = await runOnSelected(
      recordIds,
      'toggle-status',
      (conversationId) => ({ conversationId, status: 'resolved' }),
    );

    enqueueSnackbar({
      message:
        fallidas === 0
          ? `${hechas} resueltas`
          : `${hechas} resueltas, ${fallidas} fallaron`,
      variant: fallidas === 0 ? 'success' : 'warning',
    });
  };

  if (recordIds.length === 0) return null;

  return (
    <CommandModal
      title={
        recordIds.length === 1
          ? t('Resolve this conversation?')
          : t('Resolve {count} conversations?', { count: recordIds.length })
      }
      subtitle={t('They are marked as resolved in Chatwoot and leave the open inbox.')}
      execute={execute}
      confirmButtonText={t('Resolve')}
    />
  );
};

export default defineFrontComponent({
  universalIdentifier: CMD_RESOLVE_FC,
  name: 'resolve-conversations-command',
  description: 'Resolves the selected conversations.',
  isHeadless: true,
  component: ResolveConversations,
});
