import {
  defineCommandMenuItem,
  selectedRecords,
  some,
  targetObjectWritePermissions,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_MARK_UNREAD,
  CMD_MARK_UNREAD_FC,
} from 'src/constants/universal-identifiers';

// Como en la tarjeta de Chatwoot, solo si ninguna de las elegidas tiene algo sin
// leer. `!some` y no `none`: con la lista vacía —el registro aún sin cargar—
// `none` dice que no y esconde el botón; `!some` lo deja a la vista. La
// condición solo oculta: la ruta decide igual.
export default defineCommandMenuItem({
  universalIdentifier: CMD_MARK_UNREAD,
  label: 'Mark as unread',
  shortLabel: 'Unread',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_MARK_UNREAD_FC,
  conditionalAvailabilityExpression:
    targetObjectWritePermissions.chatConversation && !some(selectedRecords, 'unreadCount'),
});
