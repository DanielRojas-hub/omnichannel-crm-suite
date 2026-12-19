import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_CHANNEL_FIELD,
  CONV_INBOX_FIELD,
  CONV_IS_LIVE_FIELD,
  CONV_PERSON_FIELD,
  CONV_STATUS_SELECT_FIELD,
  INBOX_COLUMN_IDS,
  LIVE_FILTER_IDS,
  STATUS_VIEW_ITEM_IDS,
  VIEW_BY_CHANNEL,
  VIEW_FIELD_IDS,
} from 'src/constants/universal-identifiers';

// «Por dónde nos escriben.» Responde si vale la pena mantener un canal, que es
// la decisión cara: cada canal tiene coste de licencia, de número o de
// aprobación, y sin este dato se sostienen por inercia.
export default defineView({
  universalIdentifier: VIEW_BY_CHANNEL,
  name: 'By channel',
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  type: ViewType.TABLE,
  icon: 'IconPlug',
  position: 1,
  fields: [
    // El campo identificador tiene que ocupar la posición más baja: es la
    // columna que Twenty usa para abrir el registro.
    { universalIdentifier: VIEW_FIELD_IDS[7], fieldMetadataUniversalIdentifier: CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER, position: 0, isVisible: true, size: 220 },
    // «Por dónde nos escriben» es la bandeja: «WhatsApp Twilio», y no la clase cruda del canal, «Channel::TwilioSms» (#243).
    { universalIdentifier: INBOX_COLUMN_IDS.byChannel, fieldMetadataUniversalIdentifier: CONV_INBOX_FIELD, position: 1, isVisible: true, size: 160 },
    { universalIdentifier: VIEW_FIELD_IDS[6], fieldMetadataUniversalIdentifier: CONV_CHANNEL_FIELD, position: 4, isVisible: false, size: 140 },
    { universalIdentifier: STATUS_VIEW_ITEM_IDS.byChannelField, fieldMetadataUniversalIdentifier: CONV_STATUS_SELECT_FIELD, position: 2, isVisible: true, size: 110 },
    { universalIdentifier: VIEW_FIELD_IDS[9], fieldMetadataUniversalIdentifier: CONV_PERSON_FIELD, position: 3, isVisible: true, size: 180 },
  ],
  filters: [
    // Only what is still in Chatwoot (#243): a conversation that is gone stays readable, but not in the lists.
    { universalIdentifier: LIVE_FILTER_IDS.byChannel, fieldMetadataUniversalIdentifier: CONV_IS_LIVE_FIELD, operand: ViewFilterOperand.IS, value: true },
  ],
});
