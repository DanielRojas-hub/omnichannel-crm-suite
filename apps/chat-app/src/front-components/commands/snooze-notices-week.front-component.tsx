import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_SNOOZE_NOTICE_WEEK_FC } from 'src/constants/universal-identifiers';
import { snoozeSelectedNotices } from 'src/front-components/commands/snooze-notices';

// Posponer los avisos elegidos hasta el lunes a las 9 (#12). Ver snooze-notices.ts.
const SnoozeNoticesWeek = () => {
  const recordIds = useSelectedRecordIds();

  return <Command execute={() => snoozeSelectedNotices(recordIds, 'next-week')} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_SNOOZE_NOTICE_WEEK_FC,
  name: 'snooze-notices-week-command',
  description: 'Snoozes the selected notices until Monday at 9.',
  isHeadless: true,
  component: SnoozeNoticesWeek,
});
