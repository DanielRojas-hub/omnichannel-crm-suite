import { defineIndex } from 'twenty-sdk/define';

import {
  CHAT_MESSAGE_OBJECT,
  MSG_CHATWOOT_ID_FIELD,
  IDX_MESSAGE_CHATWOOT_ID,
  IDX_MESSAGE_CHATWOOT_ID_FIELD,
} from 'src/constants/universal-identifiers';

// Un mensaje de Chatwoot, una fila. Es la suposición sobre la que se apoya el eco optimista de la bandeja: «exacto, no heurístico» (#29, #44).
export default defineIndex({
  universalIdentifier: IDX_MESSAGE_CHATWOOT_ID,
  objectUniversalIdentifier: CHAT_MESSAGE_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_MESSAGE_CHATWOOT_ID_FIELD,
      fieldUniversalIdentifier: MSG_CHATWOOT_ID_FIELD,
    },
  ],
});
