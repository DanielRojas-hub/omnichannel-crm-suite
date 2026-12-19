import { ViewFilterOperand, ViewSortDirection, ViewType, defineView } from 'twenty-sdk/define';

import {
  CHANNELS_VIEW_IDS,
  CHAT_INBOX_OBJECT,
  INBOX_BRAND_FIELD,
  INBOX_CHANNEL_TYPE_FIELD,
  INBOX_IDENTIFIER_FIELD,
  INBOX_IS_ACTIVE_FIELD,
  INBOX_NAME_FIELD,
  INBOX_PROVIDER_FIELD,
  VIEW_CHANNELS,
} from 'src/constants/universal-identifiers';

// Los números y canales conectados, en una tabla.
//
// Hasta ahora la única lista estaba en los ajustes de la app, leída en vivo de
// Chatwoot y con nombre y tipo nada más. Aquí sale del espejo (`chatInbox`), así
// que se filtra, se ordena y se exporta como cualquier vista de Twenty.
//
// Solo las activas: una bandeja que desapareció de Chatwoot se apaga en vez de
// borrarse, para que sus conversaciones sigan apuntando a algo, y no es un
// canal conectado. Las apagadas siguen en la vista por defecto del objeto.
//
// La marca es la única columna que se escribe aquí, a mano (chat-inbox.object.ts).
export default defineView({
  universalIdentifier: VIEW_CHANNELS,
  name: 'Channels',
  objectUniversalIdentifier: CHAT_INBOX_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconBroadcast',
  position: 0,
  fields: [
    // El campo del título, primero: Twenty lo da por hecho en la primera
    // posición (ver conversations-by-channel.view.ts).
    {
      universalIdentifier: CHANNELS_VIEW_IDS.name,
      fieldMetadataUniversalIdentifier: INBOX_NAME_FIELD,
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: CHANNELS_VIEW_IDS.channelType,
      fieldMetadataUniversalIdentifier: INBOX_CHANNEL_TYPE_FIELD,
      position: 1,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: CHANNELS_VIEW_IDS.provider,
      fieldMetadataUniversalIdentifier: INBOX_PROVIDER_FIELD,
      position: 2,
      isVisible: true,
      size: 190,
    },
    {
      universalIdentifier: CHANNELS_VIEW_IDS.identifier,
      fieldMetadataUniversalIdentifier: INBOX_IDENTIFIER_FIELD,
      position: 3,
      isVisible: true,
      size: 240,
    },
    {
      universalIdentifier: CHANNELS_VIEW_IDS.brand,
      fieldMetadataUniversalIdentifier: INBOX_BRAND_FIELD,
      position: 4,
      isVisible: true,
      size: 150,
    },
  ],
  filters: [
    {
      universalIdentifier: CHANNELS_VIEW_IDS.activeFilter,
      fieldMetadataUniversalIdentifier: INBOX_IS_ACTIVE_FIELD,
      operand: ViewFilterOperand.IS,
      value: true,
    },
  ],
  sorts: [
    {
      universalIdentifier: CHANNELS_VIEW_IDS.nameSort,
      fieldMetadataUniversalIdentifier: INBOX_NAME_FIELD,
      direction: ViewSortDirection.ASC,
    },
  ],
});
