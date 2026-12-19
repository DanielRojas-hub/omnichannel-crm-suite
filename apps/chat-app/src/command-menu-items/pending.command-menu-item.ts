import { defineCommandMenuItem, everyEquals, selectedRecords, targetObjectWritePermissions } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_PENDING,
  CMD_PENDING_FC,
} from 'src/constants/universal-identifiers';

// Solo si alguna de las elegidas no está pendiente; ver resolve.command-menu-item.ts.
export default defineCommandMenuItem({
  universalIdentifier: CMD_PENDING,
  label: 'Mark as pending',
  shortLabel: 'Pending',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_PENDING_FC,
  conditionalAvailabilityExpression:
    targetObjectWritePermissions.chatConversation &&
    !everyEquals(selectedRecords, 'status', 'PENDING'),
});
