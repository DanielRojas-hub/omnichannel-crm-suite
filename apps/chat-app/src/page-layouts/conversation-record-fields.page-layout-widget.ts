import { PageLayoutTabLayoutMode, definePageLayoutWidget } from 'twenty-sdk/define';

import {
  CONV_TAB_FICHA,
  CONV_TAB_FICHA_WIDGET,
  VIEW_CONVERSATION_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// LOS CAMPOS DE LA CONVERSACIÓN, EN LA PESTAÑA «CONVERSACIÓN» (2026-09-26)
//
// Suelto y no dentro de la pestaña, con el mismo identificador de siempre: así
// puede llevar un índice. Va en el 10 porque del 0 al 9 quedan para
// Subscriptions (conversation-record.page-layout.ts). Hasta el 2026-09-27 ponía
// ahí su tarjeta del cliente, que pasó a la pestaña «Cliente». Twenty no impide
// compartir índice, y el orden entre dos iguales lo decidiría la base; lo
// vigilan tests/unit/ficha-de-la-conversacion.test.ts y la sonda de contrato.
//
// Qué campos y en qué grupos, en conversation-record-fields.view.ts.
export default definePageLayoutWidget({
  universalIdentifier: CONV_TAB_FICHA_WIDGET,
  pageLayoutTabUniversalIdentifier: CONV_TAB_FICHA,
  title: 'Fields',
  type: 'FIELDS',
  position: {
    layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
    index: 10,
  },
  configuration: {
    configurationType: 'FIELDS',
    viewUniversalIdentifier: VIEW_CONVERSATION_RECORD_FIELDS,
    // Un campo nuevo del espejo no aparece solo: casi todos son de Chatwoot, y
    // editarlos aquí sería editar una copia.
    newFieldDefaultVisibility: false,
    shouldAllowUserToSeeHiddenFields: false,
  },
});
