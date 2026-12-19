import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  enqueueSnackbar,
  t,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';

import { CMD_ASSIGN_ME_FC } from 'src/constants/universal-identifiers';
import { runOnSelected } from 'src/front-components/commands/bulk-command';

// «Asignarme», sin confirmación a propósito.
//
// A diferencia de resolver, cogerte una conversación no le quita nada a nadie y
// se deshace reasignando. Poner un modal delante de una acción reversible que se
// hace veinte veces al día es fricción sin beneficio.
//
// El «yo» lo resuelve el servidor con el token propio del miembro. Si ese token
// no existe todavía, la operación falla con un mensaje claro en vez de asignar
// silenciosamente a la cuenta compartida de administrador — que es lo que
// pasaría si el «yo» se resolviera con el token que hubiera a mano.
const AssignToMe = () => {
  const recordIds = useSelectedRecordIds();

  const execute = async () => {
    const { hechas, fallidas } = await runOnSelected(
      recordIds,
      'assign',
      (conversationId) => ({ conversationId, toSelf: true }),
    );

    enqueueSnackbar({
      // En el idioma de quien lo pulsa, y con singular (#236): decía «1 asignadas a ti».
      message:
        fallidas === 0
          ? hechas === 1
            ? t('1 conversation assigned to you')
            : t('{count} conversations assigned to you', { count: hechas })
          : t('{count} assigned, {failed} failed', { count: hechas, failed: fallidas }),
      variant: fallidas === 0 ? 'success' : 'warning',
    });
  };

  return <Command execute={execute} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_ASSIGN_ME_FC,
  name: 'assign-conversations-to-me-command',
  description: 'Assigns the selected conversations to yourself.',
  isHeadless: true,
  component: AssignToMe,
});
