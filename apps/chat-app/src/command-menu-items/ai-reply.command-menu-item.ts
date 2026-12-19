import { defineCommandMenuItem, numberOfSelectedRecords } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_AI_REPLY,
  CMD_AI_REPLY_FC,
} from 'src/constants/universal-identifiers';

// Una sola conversación; ver ai-summary.command-menu-item.ts.
export default defineCommandMenuItem({
  universalIdentifier: CMD_AI_REPLY,
  label: 'Draft a reply with the assistant',
  shortLabel: 'Draft reply',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_AI_REPLY_FC,
  conditionalAvailabilityExpression: numberOfSelectedRecords === 1,
});
