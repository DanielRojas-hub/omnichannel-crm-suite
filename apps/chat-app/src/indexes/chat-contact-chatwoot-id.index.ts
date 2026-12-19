import { defineIndex } from 'twenty-sdk/define';

import {
  CHAT_CONTACT_OBJECT,
  CONTACT_CHATWOOT_ID_FIELD,
  IDX_CONTACT_CHATWOOT_ID,
  IDX_CONTACT_CHATWOOT_ID_FIELD,
} from 'src/constants/universal-identifiers';

// Un contacto de canal de Chatwoot, una fila. Dos filas romperían el enlace estable a Person que este objeto existe para dar.
export default defineIndex({
  universalIdentifier: IDX_CONTACT_CHATWOOT_ID,
  objectUniversalIdentifier: CHAT_CONTACT_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_CONTACT_CHATWOOT_ID_FIELD,
      fieldUniversalIdentifier: CONTACT_CHATWOOT_ID_FIELD,
    },
  ],
});
