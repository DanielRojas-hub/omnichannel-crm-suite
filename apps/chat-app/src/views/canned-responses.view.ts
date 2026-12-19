import { ViewSortDirection, ViewType, defineView } from 'twenty-sdk/define';

import {
  CANNED_CHATWOOT_ID_FIELD,
  CANNED_CONTENT_FIELD,
  CANNED_SHORT_CODE_FIELD,
  CANNED_SYNC_ERROR_FIELD,
  CHAT_CANNED_RESPONSE_OBJECT,
  VIEW_CANNED_RESPONSES,
} from 'src/constants/universal-identifiers';

// All las respuestas rápidas, con el error de sincronización a la vista: un
// atajo repetido no se pierde en un log, se ve en su fila.
export default defineView({
  universalIdentifier: VIEW_CANNED_RESPONSES,
  name: 'All',
  objectUniversalIdentifier: CHAT_CANNED_RESPONSE_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconBolt',
  position: 0,
  fields: [
    { universalIdentifier: 'd48ef0a4-f3e4-42e7-9496-a406bcc5d1e8', fieldMetadataUniversalIdentifier: CANNED_SHORT_CODE_FIELD, position: 0, isVisible: true, size: 160 },
    { universalIdentifier: 'e59f01b5-04f5-43f8-85a7-b517cdd6e2f9', fieldMetadataUniversalIdentifier: CANNED_CONTENT_FIELD, position: 1, isVisible: true, size: 420 },
    { universalIdentifier: 'f6a012c6-1506-44a9-96b8-c628dee7f30a', fieldMetadataUniversalIdentifier: CANNED_SYNC_ERROR_FIELD, position: 2, isVisible: true, size: 220 },
    { universalIdentifier: '07b123d7-2617-45ba-87c9-d739eff8041b', fieldMetadataUniversalIdentifier: CANNED_CHATWOOT_ID_FIELD, position: 3, isVisible: true, size: 110 },
  ],
  sorts: [
    {
      universalIdentifier: '18c234e8-3728-46cb-98da-e84a0009152c',
      fieldMetadataUniversalIdentifier: CANNED_SHORT_CODE_FIELD,
      direction: ViewSortDirection.ASC,
    },
  ],
});
