import { defineCommandMenuItem, targetObjectWritePermissions } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_ASSIGN_ME,
  CMD_ASSIGN_ME_FC,
} from 'src/constants/universal-identifiers';

// For quien puede editar conversaciones. Sin más condición: la expresión no
// sabe quién mira, así que no puede esconderlo cuando ya es suya.
//
// Sin fijar desde el 2026-09-26, como «Resolver»: sigue en «⋯», en ⌘K y en las
// acciones en bloque de las tablas.
export default defineCommandMenuItem({
  universalIdentifier: CMD_ASSIGN_ME,
  label: 'Assign to me',
  shortLabel: 'Assign to me',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_ASSIGN_ME_FC,
  conditionalAvailabilityExpression: targetObjectWritePermissions.chatConversation,
});
