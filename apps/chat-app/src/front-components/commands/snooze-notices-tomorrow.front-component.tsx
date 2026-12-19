import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_SNOOZE_NOTICE_TOMORROW_FC } from 'src/constants/universal-identifiers';
import { snoozeSelectedNotices } from 'src/front-components/commands/snooze-notices';

// Posponer los avisos elegidos hasta mañana a las 9 (#12). Ver snooze-notices.ts.
const SnoozeNoticesTomorrow = () => {
  const recordIds = useSelectedRecordIds();

  return <Command execute={() => snoozeSelectedNotices(recordIds, 'tomorrow')} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_SNOOZE_NOTICE_TOMORROW_FC,
  name: 'snooze-notices-tomorrow-command',
  description: 'Snoozes the selected notices until tomorrow at 9.',
  isHeadless: true,
  component: SnoozeNoticesTomorrow,
});
