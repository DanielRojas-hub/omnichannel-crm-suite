import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_OPEN_NOTIFICATION_FC } from 'src/constants/universal-identifiers';
import { openNotificationInInbox } from 'src/front-components/commands/open-notification';

// «Abrir conversación»: la del aviso, en la bandeja (#12). Ver open-notification.ts.
const OpenNotification = () => {
  const [notificationId] = useSelectedRecordIds();

  return <Command execute={() => openNotificationInInbox(notificationId)} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_OPEN_NOTIFICATION_FC,
  name: 'open-notification-command',
  description: 'Opens the selected notice’s conversation in the inbox, and marks it as read.',
  isHeadless: true,
  component: OpenNotification,
});
