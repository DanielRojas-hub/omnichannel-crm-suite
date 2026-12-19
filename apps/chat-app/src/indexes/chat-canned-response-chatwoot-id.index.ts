import { defineIndex } from 'twenty-sdk/define';

import {
  CANNED_CHATWOOT_ID_FIELD,
  CHAT_CANNED_RESPONSE_OBJECT,
  IDX_CANNED_CHATWOOT_ID,
  IDX_CANNED_CHATWOOT_ID_FIELD,
} from 'src/constants/universal-identifiers';

// Una fila por respuesta rápida de Chatwoot: la reconciliación y el alta desde el CRM se cruzan sin duplicar.
export default defineIndex({
  universalIdentifier: IDX_CANNED_CHATWOOT_ID,
  objectUniversalIdentifier: CHAT_CANNED_RESPONSE_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_CANNED_CHATWOOT_ID_FIELD,
      fieldUniversalIdentifier: CANNED_CHATWOOT_ID_FIELD,
    },
  ],
});
