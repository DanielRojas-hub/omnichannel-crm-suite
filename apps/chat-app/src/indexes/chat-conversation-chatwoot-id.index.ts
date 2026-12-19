import { defineIndex } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CONV_CHATWOOT_ID_FIELD,
  IDX_CONVERSATION_CHATWOOT_ID,
  IDX_CONVERSATION_CHATWOOT_ID_FIELD,
} from 'src/constants/universal-identifiers';

// Una conversación de Chatwoot, una fila. Es el cerrojo contra la carrera entre conversation_created y message_created (#44).
export default defineIndex({
  universalIdentifier: IDX_CONVERSATION_CHATWOOT_ID,
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_CONVERSATION_CHATWOOT_ID_FIELD,
      fieldUniversalIdentifier: CONV_CHATWOOT_ID_FIELD,
    },
  ],
});
