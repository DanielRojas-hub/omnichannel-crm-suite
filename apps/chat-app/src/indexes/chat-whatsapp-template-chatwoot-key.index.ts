import { defineIndex } from 'twenty-sdk/define';

import {
  CHAT_WHATSAPP_TEMPLATE_OBJECT,
  IDX_TEMPLATE_CHATWOOT_KEY,
  IDX_TEMPLATE_CHATWOOT_KEY_FIELD,
  TEMPLATE_CHATWOOT_KEY_FIELD,
} from 'src/constants/universal-identifiers';

// Una plantilla por bandeja, nombre e idioma: el mismo cerrojo que el resto del espejo (#44).
export default defineIndex({
  universalIdentifier: IDX_TEMPLATE_CHATWOOT_KEY,
  objectUniversalIdentifier: CHAT_WHATSAPP_TEMPLATE_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_TEMPLATE_CHATWOOT_KEY_FIELD,
      fieldUniversalIdentifier: TEMPLATE_CHATWOOT_KEY_FIELD,
    },
  ],
});
