import { defineCommandMenuItem, numberOfSelectedRecords, selectedRecords, someEquals } from 'twenty-sdk/define';

import {
  CHAT_NOTIFICATION_OBJECT,
  CMD_OPEN_NOTIFICATION,
  CMD_OPEN_NOTIFICATION_FC,
} from 'src/constants/universal-identifiers';

// Anclado, para que salga como botón al abrir un aviso. Con uno solo, y no en
// los avisos que no son de una conversación (#28). Esas dos comprobaciones fallan
// hacia visible —`someEquals` da false con la lista vacía o sin el campo cargado—,
// y en ese caso el comando dice que el aviso no tiene conversación.
export default defineCommandMenuItem({
  universalIdentifier: CMD_OPEN_NOTIFICATION,
  label: 'Open the conversation in the inbox',
  shortLabel: 'Open conversation',
  isPinned: true,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: CHAT_NOTIFICATION_OBJECT,
  frontComponentUniversalIdentifier: CMD_OPEN_NOTIFICATION_FC,
  conditionalAvailabilityExpression:
    numberOfSelectedRecords === 1 &&
    !someEquals(selectedRecords, 'kind', 'WEBHOOKS_LOST') &&
    !someEquals(selectedRecords, 'kind', 'INBOX_SILENT'),
});
