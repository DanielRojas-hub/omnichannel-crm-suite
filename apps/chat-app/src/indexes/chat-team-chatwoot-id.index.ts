import { defineIndex } from 'twenty-sdk/define';

import {
  CHAT_TEAM_OBJECT,
  TEAM_CHATWOOT_ID_FIELD,
  IDX_TEAM_CHATWOOT_ID,
  IDX_TEAM_CHATWOOT_ID_FIELD,
} from 'src/constants/universal-identifiers';

// Un equipo de Chatwoot, una fila.
export default defineIndex({
  universalIdentifier: IDX_TEAM_CHATWOOT_ID,
  objectUniversalIdentifier: CHAT_TEAM_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_TEAM_CHATWOOT_ID_FIELD,
      fieldUniversalIdentifier: TEAM_CHATWOOT_ID_FIELD,
    },
  ],
});
