import { PageLayoutTabLayoutMode, definePageLayoutWidget } from 'twenty-sdk/define';

import {
  CONVERSATIONS_ON_PERSON_FIELD,
  CONV_PERSON_FIELD,
  CONV_TAB_CUSTOMER,
  CONV_TAB_CUSTOMER_CONVERSATIONS_WIDGET,
  VIEW_CONVERSATION_PERSON_CONVERSATIONS,
} from 'src/constants/universal-identifiers';

// LAS CONVERSACIONES DEL CLIENTE, AL FINAL DE «CLIENTE» (2026-09-27)
//
// Qué más ha hablado este cliente, por qué canal y cómo quedó. Hasta ese día era
// la pestaña «Conversations»; ahora es la última tabla de la pestaña «Cliente»,
// debajo de lo que pone Subscriptions (del 0 al 9). Suelto y con el mismo id de
// siempre, para poder llevar un índice: la pestaña en la que estaba es la misma,
// renombrada, así que un apply lo actualiza en su sitio.
//
// Dos saltos —conversación → persona → sus conversaciones— y de solo lectura:
// ver conversation-record.page-layout.ts y conversation-person-conversations.view.ts.
export default definePageLayoutWidget({
  universalIdentifier: CONV_TAB_CUSTOMER_CONVERSATIONS_WIDGET,
  pageLayoutTabUniversalIdentifier: CONV_TAB_CUSTOMER,
  title: 'Conversations',
  type: 'FIELD',
  conditionalDisplay: { '!=': [{ var: 'selectedRecords.0.personId' }, null] },
  position: {
    layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
    index: 10,
  },
  configuration: {
    configurationType: 'FIELD',
    fieldMetadataId: CONV_PERSON_FIELD,
    nestedRelationFieldMetadataId: CONVERSATIONS_ON_PERSON_FIELD,
    fieldDisplayMode: 'TABLE',
    viewId: VIEW_CONVERSATION_PERSON_CONVERSATIONS,
    isUIEditable: false,
  },
});
