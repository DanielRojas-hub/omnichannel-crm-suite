import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_MARK_UNREAD_FC } from 'src/constants/universal-identifiers';
import { setReadOnSelected } from 'src/front-components/commands/read-command';

// Marcar como no leídas las conversaciones elegidas (#13). Ver read-command.ts.
const MarkUnread = () => {
  const recordIds = useSelectedRecordIds();

  return <Command execute={() => setReadOnSelected(recordIds, false)} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_MARK_UNREAD_FC,
  name: 'mark-conversations-unread-command',
  description: 'Marks the selected conversations as unread.',
  isHeadless: true,
  component: MarkUnread,
});
