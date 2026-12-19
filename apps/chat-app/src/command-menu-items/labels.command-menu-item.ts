import { defineCommandMenuItem, numberOfSelectedRecords } from 'twenty-sdk/define';

import { CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER, CMD_LABELS, CMD_LABELS_FC } from 'src/constants/universal-identifiers';

// «Etiquetas», en la ficha de una conversación: el selector con el catálogo, las
// sugeridas primero. Desde el PR14 el campo Labels de la ficha no se edita a
// mano: una errata creaba una etiqueta nueva en Chatwoot.
//
// Sin fijar desde #235: su sitio es de «Abrir en la Bandeja». Sigue en «⋯» y en
// ⌘K, y en la bandeja cada fila tiene su propio submenú de etiquetas.
export default defineCommandMenuItem({
  universalIdentifier: CMD_LABELS,
  label: 'Labels',
  shortLabel: 'Labels',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CMD_LABELS_FC,
  conditionalAvailabilityExpression: numberOfSelectedRecords === 1,
});
