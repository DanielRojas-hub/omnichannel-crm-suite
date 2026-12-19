import { defineCommandMenuItem, everyEquals, selectedRecords, targetObjectWritePermissions } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_URGENT,
  CMD_URGENT_FC,
} from 'src/constants/universal-identifiers';

// Sin `isPinned`: desde el 2026-09-26 ningún comando de Chat se fija en la
// ficha de la conversación. Este se busca escribiendo, que es lo que uno hace
// cuando pasa algo raro — y marcar urgente es, por definición, algo raro. Solo
// si alguna de las elegidas no es ya urgente; ver resolve.command-menu-item.ts.
export default defineCommandMenuItem({
  universalIdentifier: CMD_URGENT,
  label: 'Mark as urgent',
  shortLabel: 'Urgent',
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_URGENT_FC,
  conditionalAvailabilityExpression:
    targetObjectWritePermissions.chatConversation &&
    !everyEquals(selectedRecords, 'priority', 'URGENT'),
});
