import { defineIndex } from 'twenty-sdk/define';

import {
  CHAT_ATTACHMENT_OBJECT,
  ATT_CHATWOOT_ID_FIELD,
  IDX_ATTACHMENT_CHATWOOT_ID,
  IDX_ATTACHMENT_CHATWOOT_ID_FIELD,
} from 'src/constants/universal-identifiers';

// Un adjunto de Chatwoot, una fila. Un webhook reintentado no puede duplicar el adjunto igual que no duplica el mensaje.
export default defineIndex({
  universalIdentifier: IDX_ATTACHMENT_CHATWOOT_ID,
  objectUniversalIdentifier: CHAT_ATTACHMENT_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_ATTACHMENT_CHATWOOT_ID_FIELD,
      fieldUniversalIdentifier: ATT_CHATWOOT_ID_FIELD,
    },
  ],
});
