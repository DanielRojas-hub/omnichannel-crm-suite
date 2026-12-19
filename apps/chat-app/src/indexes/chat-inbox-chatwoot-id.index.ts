import { defineIndex } from 'twenty-sdk/define';

import {
  CHAT_INBOX_OBJECT,
  INBOX_CHATWOOT_ID_FIELD,
  IDX_INBOX_CHATWOOT_ID,
  IDX_INBOX_CHATWOOT_ID_FIELD,
} from 'src/constants/universal-identifiers';

// Una bandeja de Chatwoot, una fila. La escriben el webhook y la reconciliación, y cualquiera de los dos puede llegar primero.
export default defineIndex({
  universalIdentifier: IDX_INBOX_CHATWOOT_ID,
  objectUniversalIdentifier: CHAT_INBOX_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_INBOX_CHATWOOT_ID_FIELD,
      fieldUniversalIdentifier: INBOX_CHATWOOT_ID_FIELD,
    },
  ],
});
