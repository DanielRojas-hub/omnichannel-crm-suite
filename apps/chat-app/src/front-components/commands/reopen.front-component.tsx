import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_REOPEN_FC } from 'src/constants/universal-identifiers';
import { setStatusOnSelected } from 'src/front-components/commands/status-command';

// «Reabrir»: devuelve a abiertas lo resuelto, pendiente o pospuesto.
const Reopen = () => {
  const recordIds = useSelectedRecordIds();

  return <Command execute={() => setStatusOnSelected(recordIds, 'open')} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_REOPEN_FC,
  name: 'reopen-conversations-command',
  description: 'Reopens the selected conversations.',
  isHeadless: true,
  component: Reopen,
});
