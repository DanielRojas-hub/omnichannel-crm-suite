import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { ATTACHMENT_DELIVERY_ERROR_FIELD } from 'src/constants/universal-identifiers';

// Por qué un adjunto no llegó al canal, o por qué se paró (2026-09-26): lo que
// dijo Chatwoot, la regla que lo impidió o la prueba en seco. Vacío si salió.
// Ver attachment-delivery-status.field.ts.
export default defineField({
  universalIdentifier: ATTACHMENT_DELIVERY_ERROR_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.attachment.universalIdentifier,
  type: FieldType.TEXT,
  name: 'chatDeliveryError',
  label: 'Why it was not sent',
  description: 'Why this file did not reach the conversation’s channel: what Chatwoot answered, the rule that stopped it, or a dry run. Written by the Chat app.',
  icon: 'IconAlertTriangle',
  isNullable: true,
  isUIEditable: false,
});
