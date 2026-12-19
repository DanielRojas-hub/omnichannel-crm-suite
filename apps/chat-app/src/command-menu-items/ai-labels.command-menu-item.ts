import { defineCommandMenuItem, numberOfSelectedRecords } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_AI_LABELS,
  CMD_AI_LABELS_FC,
} from 'src/constants/universal-identifiers';

// Una sola conversación; ver ai-summary.command-menu-item.ts.
export default defineCommandMenuItem({
  universalIdentifier: CMD_AI_LABELS,
  label: 'Suggest labels with the assistant',
  shortLabel: 'Suggest labels',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_AI_LABELS_FC,
  conditionalAvailabilityExpression: numberOfSelectedRecords === 1,
});
