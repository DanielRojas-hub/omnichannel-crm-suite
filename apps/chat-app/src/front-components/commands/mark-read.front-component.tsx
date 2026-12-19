import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_MARK_READ_FC } from 'src/constants/universal-identifiers';
import { setReadOnSelected } from 'src/front-components/commands/read-command';

// Marcar como leídas las conversaciones elegidas (#13). Ver read-command.ts.
const MarkRead = () => {
  const recordIds = useSelectedRecordIds();

  return <Command execute={() => setReadOnSelected(recordIds, true)} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_MARK_READ_FC,
  name: 'mark-conversations-read-command',
  description: 'Marks the selected conversations as read.',
  isHeadless: true,
  component: MarkRead,
});
