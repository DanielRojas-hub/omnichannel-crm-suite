import { defineCommandMenuItem, targetObjectWritePermissions } from 'twenty-sdk/define';

import {
  CHAT_NOTIFICATION_OBJECT,
  CMD_SNOOZE_NOTICE_HOUR,
  CMD_SNOOZE_NOTICE_HOUR_FC,
} from 'src/constants/universal-identifiers';

// Snooze avisos una hora, como Chatwoot (#12). Sin anclar: son tres, y la
// cabecera de un aviso ya lleva «Open conversation».
export default defineCommandMenuItem({
  universalIdentifier: CMD_SNOOZE_NOTICE_HOUR,
  label: 'Snooze for an hour',
  shortLabel: 'Snooze 1 h',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_NOTIFICATION_OBJECT,
  frontComponentUniversalIdentifier: CMD_SNOOZE_NOTICE_HOUR_FC,
  conditionalAvailabilityExpression: targetObjectWritePermissions.chatNotification,
});
