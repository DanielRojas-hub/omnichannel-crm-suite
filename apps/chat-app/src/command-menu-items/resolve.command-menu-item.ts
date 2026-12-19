import { defineCommandMenuItem, everyEquals, selectedRecords, targetObjectWritePermissions } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CMD_RESOLVE,
  CMD_RESOLVE_FC,
} from 'src/constants/universal-identifiers';

// Solo si alguna de las elegidas no está resuelta, y para quien puede editar
// conversaciones. `status` es el SELECT del espejo: OPEN, PENDING, SNOOZED o
// RESOLVED (#72).
//
// `!everyEquals` y no `noneEquals`: los dos dicen que no con la lista vacía,
// así que mientras el registro no está cargado el botón se ve en vez de
// esconderse. La condición solo oculta: la ruta decide igual.
//
// Sin fijar desde el 2026-09-26: el pie de la ficha de la conversación se queda
// sin botones de Chat, a petición del dueño. Sigue en «⋯» y en ⌘K, y como acción
// en bloque de las tablas de conversaciones.
export default defineCommandMenuItem({
  universalIdentifier: CMD_RESOLVE,
  label: 'Resolve conversation',
  shortLabel: 'Resolve',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_RESOLVE_FC,
  conditionalAvailabilityExpression:
    targetObjectWritePermissions.chatConversation &&
    !everyEquals(selectedRecords, 'status', 'RESOLVED'),
});
