import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_PENDING_FC } from 'src/constants/universal-identifiers';
import { setStatusOnSelected } from 'src/front-components/commands/status-command';

// «Pendiente»: la conversación espera algo de nuestro lado que no es responder.
const MarkPending = () => {
  const recordIds = useSelectedRecordIds();

  return <Command execute={() => setStatusOnSelected(recordIds, 'pending')} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_PENDING_FC,
  name: 'mark-conversations-pending-command',
  description: 'Marks the selected conversations as pending.',
  isHeadless: true,
  component: MarkPending,
});
