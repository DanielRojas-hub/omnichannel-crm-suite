import {
  FieldType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import {
  ATTACHMENTS_ON_MESSAGE_FIELD,
  ATT_CHATWOOT_ID_FIELD,
  ATT_CONTENT_TYPE_FIELD,
  ATT_DATA_URL_FIELD,
  ATT_FILE_SIZE_FIELD,
  ATT_FILE_TYPE_FIELD,
  ATT_MESSAGE_FIELD,
  ATT_NAME_FIELD,
  ATT_THUMB_URL_FIELD,
  ATT_TRANSCRIBED_FIELD,
  CHAT_ATTACHMENT_OBJECT,
  CHAT_MESSAGE_OBJECT,
} from 'src/constants/universal-identifiers';

// Attachment de un mensaje: imagen, audio, vídeo, fichero, ubicación…
//
// **Se guarda la URL, no el fichero.** Chatwoot sirve los adjuntos desde
// ActiveStorage con URLs firmadas y públicas (`app/models/attachment.rb`), así
// que el navegador puede pintarlas directas y no hay CSP en Twenty que lo
// impida. Copiar cada fichero a la biblioteca de Twenty duplicaría el
// almacenamiento y añadiría un punto de fallo por cada mensaje entrante, a
// cambio de nada que el agente note.
//
// El precio de esa decisión, dicho claro: si algún día se borra la instancia de
// Chatwoot, el espejo se queda con enlaces rotos. Es el mismo trato que ya
// hacemos con el hilo completo (ESQUEMA §5): el espejo es parcial a propósito.
export default defineObject({
  universalIdentifier: CHAT_ATTACHMENT_OBJECT,
  nameSingular: 'chatAttachment',
  namePlural: 'chatAttachments',
  labelSingular: 'Attachment',
  labelPlural: 'Attachments',
  description: 'A file sent or received in a conversation',
  icon: 'IconPaperclip',
  // Lo llena solo la sincronización con Chatwoot: uno creado a mano en Twenty no
  // existe allí. Sin «+ Nuevo» para nadie; es la interfaz, no un cerrojo (#234).
  isUICreatable: false,
  labelIdentifierFieldMetadataUniversalIdentifier: ATT_NAME_FIELD,
  fields: [
    {
      universalIdentifier: ATT_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      description: 'File name, when the channel sends one',
      icon: 'IconFile',
      name: 'name',
    },
    {
      universalIdentifier: ATT_CHATWOOT_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Chatwoot ID',
      icon: 'IconHash',
      name: 'chatwootAttachmentId',
    },
    {
      universalIdentifier: ATT_FILE_TYPE_FIELD,
      type: FieldType.SELECT,
      label: 'Type',
      description:
        'Chatwoot\'s `file_type`. It decides how the file is rendered: an image is shown, audio is played, a location is a map.',
      icon: 'IconCategory',
      name: 'fileType',
      options: [
        {
          id: 'd7f4f0d5-6ba1-4d4c-9d0f-1f78cf58a4ad',
          value: 'IMAGE',
          label: 'Image',
          position: 0,
          color: 'blue',
        },
        {
          id: '1a1cbbcf-9d3a-4f4a-9e0b-2b8a8de26c31',
          value: 'AUDIO',
          label: 'Audio',
          position: 1,
          color: 'purple',
        },
        {
          id: '4f8a7b2e-6c3d-4b1a-9f5e-7d2c1e0a3b64',
          value: 'VIDEO',
          label: 'Video',
          position: 2,
          color: 'pink',
        },
        {
          id: '9c2d4e6f-1b3a-4c5d-8e7f-0a1b2c3d4e5f',
          value: 'FILE',
          label: 'File',
          position: 3,
          color: 'gray',
        },
        {
          id: '3e5f7a9b-2c4d-4e6f-8a0b-1c3d5e7f9a0b',
          value: 'LOCATION',
          label: 'Location',
          position: 4,
          color: 'green',
        },
        {
          id: '6b8d0f2a-4c6e-4a8b-9d0f-2e4a6c8e0b2d',
          value: 'CONTACT',
          label: 'Contact',
          position: 5,
          color: 'turquoise',
        },
        {
          id: '8d0f2a4c-6e8b-4a0d-9f2e-4a6c8e0b2d4f',
          value: 'STORY_MENTION',
          label: 'Story mention',
          position: 6,
          color: 'amber',
        },
        {
          id: '2a4c6e8b-0d2f-4a6c-8e0b-2d4f6a8c0e2b',
          value: 'FALLBACK',
          label: 'Unsupported',
          position: 7,
          color: 'red',
        },
      ],
    },
    {
      universalIdentifier: ATT_DATA_URL_FIELD,
      type: FieldType.TEXT,
      label: 'URL',
      description:
        'Chatwoot\'s signed URL. It is rendered straight into the thread; the file is never copied.',
      icon: 'IconLink',
      name: 'dataUrl',
    },
    {
      universalIdentifier: ATT_THUMB_URL_FIELD,
      type: FieldType.TEXT,
      label: 'Thumbnail',
      description: 'Smaller version, images only',
      icon: 'IconPhoto',
      name: 'thumbUrl',
    },
    {
      universalIdentifier: ATT_CONTENT_TYPE_FIELD,
      type: FieldType.TEXT,
      label: 'MIME',
      icon: 'IconFileTypography',
      name: 'contentType',
    },
    {
      universalIdentifier: ATT_FILE_SIZE_FIELD,
      type: FieldType.NUMBER,
      label: 'Size',
      description: 'In bytes',
      icon: 'IconRuler',
      name: 'fileSize',
    },
    {
      universalIdentifier: ATT_TRANSCRIBED_FIELD,
      type: FieldType.TEXT,
      label: 'Transcript',
      description:
        'Text of the voice note. It only arrives if the Chatwoot instance has a commercial licence — transcription is enterprise — so on ours it stays empty and Twenty\'s AI fills the gap.',
      icon: 'IconFileText',
      name: 'transcribedText',
    },
    {
      universalIdentifier: ATT_MESSAGE_FIELD,
      type: FieldType.RELATION,
      label: 'Message',
      icon: 'IconMessage',
      name: 'chatMessage',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier: CHAT_MESSAGE_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        ATTACHMENTS_ON_MESSAGE_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'chatMessageId',
      },
    },
  ],
});
