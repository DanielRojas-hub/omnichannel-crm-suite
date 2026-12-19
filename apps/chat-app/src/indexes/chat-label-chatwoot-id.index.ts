import { defineIndex } from 'twenty-sdk/define';

import {
  CHAT_LABEL_OBJECT,
  LABEL_CHATWOOT_ID_FIELD,
  IDX_LABEL_CHATWOOT_ID,
  IDX_LABEL_CHATWOOT_ID_FIELD,
} from 'src/constants/universal-identifiers';

// Una etiqueta del catálogo de Chatwoot, una fila.
export default defineIndex({
  universalIdentifier: IDX_LABEL_CHATWOOT_ID,
  objectUniversalIdentifier: CHAT_LABEL_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_LABEL_CHATWOOT_ID_FIELD,
      fieldUniversalIdentifier: LABEL_CHATWOOT_ID_FIELD,
    },
  ],
});
