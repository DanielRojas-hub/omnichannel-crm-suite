import { defineCommandMenuItem, numberOfSelectedRecords } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_OPEN_IN_INBOX,
  CMD_OPEN_IN_INBOX_FC,
} from 'src/constants/universal-identifiers';

// «Abrir en la Bandeja» (#235): desde la persona, una vista o Inicio es la forma
// de ir a contestar una conversación. Dentro de la bandeja cierra la ficha y deja
// el hilo.
//
// Sin fijar desde el 2026-09-26: el pie de la ficha se queda sin botones de Chat,
// a petición del dueño. Sigue en «⋯» y en ⌘K. Fijarlo solo fuera de la bandeja no
// se puede: dentro del panel lateral el contexto es el de una ficha, sea cual sea
// la página de detrás (medido: `pageType` es RECORD_PAGE ahí).
export default defineCommandMenuItem({
  universalIdentifier: CMD_OPEN_IN_INBOX,
  label: 'Open in Inbox',
  shortLabel: 'Open in Inbox',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_OPEN_IN_INBOX_FC,
  conditionalAvailabilityExpression: numberOfSelectedRecords === 1,
});
