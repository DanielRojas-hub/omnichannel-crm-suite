import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_SNOOZE_NOTICE_HOUR_FC } from 'src/constants/universal-identifiers';
import { snoozeSelectedNotices } from 'src/front-components/commands/snooze-notices';

// Posponer los avisos elegidos una hora (#12). Ver snooze-notices.ts.
const SnoozeNoticesHour = () => {
  const recordIds = useSelectedRecordIds();

  return <Command execute={() => snoozeSelectedNotices(recordIds, 'hour')} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_SNOOZE_NOTICE_HOUR_FC,
  name: 'snooze-notices-hour-command',
  description: 'Snoozes the selected notices for an hour.',
  isHeadless: true,
  component: SnoozeNoticesHour,
});
