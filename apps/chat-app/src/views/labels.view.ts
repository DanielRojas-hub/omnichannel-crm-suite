import { ViewFilterOperand, ViewSortDirection, ViewType, defineView } from 'twenty-sdk/define';

import {
  CHAT_LABEL_OBJECT,
  LABELS_VIEW_IDS,
  LABEL_AUTOMATION_FIELD,
  LABEL_COLOR_FIELD,
  LABEL_DESCRIPTION_FIELD,
  LABEL_IS_ACTIVE_FIELD,
  LABEL_TITLE_FIELD,
  VIEW_LABELS,
} from 'src/constants/universal-identifiers';

// Las etiquetas que se le pueden poner a una conversación, en una tabla.
//
// Lo pidió el cliente final: el agente no sabía cuáles existían, y el campo
// Labels de la ficha de la conversación es de texto libre —una errata crea una
// etiqueta nueva en Chatwoot—. El catálogo ya se espejaba (`chatLabel`, lo trae
// el barrido cada quince minutos), pero nada lo enseñaba.
//
// Solo las activas: una etiqueta que se borra en Chatwoot se apaga en vez de
// borrarse (reconcile.ts), y ya no se puede poner. El color, oculto: es el hex
// de Chatwoot y a quien atiende no le dice nada; quien lo quiera lo enciende.
// «Automation» dice qué hace otra app con la etiqueta: mover al cliente de
// etapa, darle plataforma (chat-label.object.ts).
export default defineView({
  universalIdentifier: VIEW_LABELS,
  name: 'Available',
  objectUniversalIdentifier: CHAT_LABEL_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconTag',
  position: 0,
  fields: [
    // El campo del título, primero: Twenty lo da por hecho en la primera
    // posición (ver conversations-by-channel.view.ts).
    { universalIdentifier: LABELS_VIEW_IDS.title, fieldMetadataUniversalIdentifier: LABEL_TITLE_FIELD, position: 0, isVisible: true, size: 200 },
    { universalIdentifier: LABELS_VIEW_IDS.description, fieldMetadataUniversalIdentifier: LABEL_DESCRIPTION_FIELD, position: 1, isVisible: true, size: 400 },
    { universalIdentifier: LABELS_VIEW_IDS.automation, fieldMetadataUniversalIdentifier: LABEL_AUTOMATION_FIELD, position: 2, isVisible: true, size: 300 },
    { universalIdentifier: LABELS_VIEW_IDS.color, fieldMetadataUniversalIdentifier: LABEL_COLOR_FIELD, position: 3, isVisible: false, size: 110 },
  ],
  filters: [
    {
      universalIdentifier: LABELS_VIEW_IDS.activeFilter,
      fieldMetadataUniversalIdentifier: LABEL_IS_ACTIVE_FIELD,
      operand: ViewFilterOperand.IS,
      value: true,
    },
  ],
  sorts: [
    {
      universalIdentifier: LABELS_VIEW_IDS.titleSort,
      fieldMetadataUniversalIdentifier: LABEL_TITLE_FIELD,
      direction: ViewSortDirection.ASC,
    },
  ],
});
