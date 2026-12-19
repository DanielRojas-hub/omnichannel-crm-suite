import { defineCommandMenuItem, everyEquals, selectedRecords, targetObjectWritePermissions } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_REOPEN,
  CMD_REOPEN_FC,
} from 'src/constants/universal-identifiers';

// Solo si alguna de las elegidas no está abierta; ver resolve.command-menu-item.ts.
export default defineCommandMenuItem({
  universalIdentifier: CMD_REOPEN,
  label: 'Reopen conversation',
  shortLabel: 'Reopen',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_REOPEN_FC,
  conditionalAvailabilityExpression:
    targetObjectWritePermissions.chatConversation &&
    !everyEquals(selectedRecords, 'status', 'OPEN'),
});
