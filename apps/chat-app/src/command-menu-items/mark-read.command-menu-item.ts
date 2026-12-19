import {
  defineCommandMenuItem,
  everyEquals,
  selectedRecords,
  targetObjectWritePermissions,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_MARK_READ,
  CMD_MARK_READ_FC,
} from 'src/constants/universal-identifiers';

// Como en la tarjeta de Chatwoot, solo si alguna de las elegidas tiene algo sin
// leer. `!everyEquals` para que, con el registro aún sin cargar, se vea; ver
// resolve.command-menu-item.ts.
export default defineCommandMenuItem({
  universalIdentifier: CMD_MARK_READ,
  label: 'Mark as read',
  shortLabel: 'Read',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_MARK_READ_FC,
  conditionalAvailabilityExpression:
    targetObjectWritePermissions.chatConversation &&
    !everyEquals(selectedRecords, 'unreadCount', 0),
});
