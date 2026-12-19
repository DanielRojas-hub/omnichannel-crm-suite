import { defineCommandMenuItem, targetObjectWritePermissions } from 'twenty-sdk/define';

import {
  CHAT_NOTIFICATION_OBJECT,
  CMD_SNOOZE_NOTICE_TOMORROW,
  CMD_SNOOZE_NOTICE_TOMORROW_FC,
} from 'src/constants/universal-identifiers';

// Snooze avisos hasta mañana a las 9, como Chatwoot (#12). Sin anclar: son tres, y la
// cabecera de un aviso ya lleva «Open conversation».
export default defineCommandMenuItem({
  universalIdentifier: CMD_SNOOZE_NOTICE_TOMORROW,
  label: 'Snooze until tomorrow at 9',
  shortLabel: 'Until tomorrow',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_NOTIFICATION_OBJECT,
  frontComponentUniversalIdentifier: CMD_SNOOZE_NOTICE_TOMORROW_FC,
  conditionalAvailabilityExpression: targetObjectWritePermissions.chatNotification,
});
