import { defineCommandMenuItem, numberOfSelectedRecords } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_AI_SUMMARY,
  CMD_AI_SUMMARY_FC,
} from 'src/constants/universal-identifiers';

// Una sola conversación: `askAiAbout` rechaza varias. Sin condición sobre el
// permiso de IA: todos los roles del diseño lo tienen, y el SDK no exporta
// `permissionFlags` para escribirla.
export default defineCommandMenuItem({
  universalIdentifier: CMD_AI_SUMMARY,
  label: 'Summarize the thread with the assistant',
  shortLabel: 'Summarize',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_AI_SUMMARY_FC,
  conditionalAvailabilityExpression: numberOfSelectedRecords === 1,
});
