import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { ATTACHMENT_DELIVERY_STATUS_FIELD } from 'src/constants/universal-identifiers';

// CÓMO FUE LA ENTREGA DE UN ADJUNTO AL CANAL (2026-09-26)
//
// Un fichero que el agente suelta en la pestaña «Adjuntos» de la conversación
// es un `attachment` estándar de Twenty, y `chat-send-attachments` lo manda al
// canal. Esto dice cómo fue, en el propio adjunto, y es lo que impide mandarlo
// dos veces: solo se manda uno sin estado, y lo primero que se escribe al
// empezar es «Enviando».
//
//   · SENDING: se está mandando. Uno que se queda así cinco minutos no se
//     reenvía nunca —pudo haber llegado—: pasa a FAILED y se avisa.
//   · SENT: Chatwoot lo aceptó.
//   · FAILED: se intentó y falló (la descarga, Chatwoot).
//   · REFUSED: no se intentó, por una regla: la conversación ya no está en
//     Chatwoot, la ventana está cerrada o pasa del tope.
//   · SKIPPED: prueba en seco (`CHAT_ATTACHMENTS_DRY_RUN`): se comprobó y se
//     descargó, pero no se mandó.
//
// Vacío en los adjuntos que no son de una conversación, y en los de antes.
// Solo lo escribe la app. Las opciones van en las dos lenguas porque Twenty no
// traduce las de un SELECT, como el motivo de pérdida de Subscriptions.
export default defineField({
  universalIdentifier: ATTACHMENT_DELIVERY_STATUS_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.attachment.universalIdentifier,
  type: FieldType.SELECT,
  name: 'chatDeliveryStatus',
  label: 'Sent to the channel',
  description: 'How sending this file to the conversation’s channel went. Empty for files that are not a conversation’s. Written by the Chat app.',
  icon: 'IconSend',
  isNullable: true,
  isUIEditable: false,
  options: [
    { id: 'fcd6fed9-9de9-40c0-a9a9-5f03f0af11b3', value: 'SENDING', label: 'Enviando · Sending', position: 0, color: 'blue' },
    { id: '59e19f18-06b6-490b-9d14-62f22e6115cc', value: 'SENT', label: 'Enviado · Sent', position: 1, color: 'green' },
    { id: '950339a8-f26c-4243-9251-8d3741bc0b3b', value: 'FAILED', label: 'Falló · Failed', position: 2, color: 'red' },
    { id: '853fda3c-d49e-41fc-88f5-b7079380afcd', value: 'REFUSED', label: 'No enviado · Not sent', position: 3, color: 'orange' },
    { id: '773e6327-ecdc-4c28-9011-d606cb4ed766', value: 'SKIPPED', label: 'Prueba en seco · Dry run', position: 4, color: 'gray' },
  ],
});
