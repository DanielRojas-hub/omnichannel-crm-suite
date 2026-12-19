import { FieldType, defineObject } from 'twenty-sdk/define';

import {
  CHAT_LABEL_OBJECT,
  LABEL_AUTOMATION_FIELD,
  LABEL_CHATWOOT_ID_FIELD,
  LABEL_COLOR_FIELD,
  LABEL_DESCRIPTION_FIELD,
  LABEL_IS_ACTIVE_FIELD,
  LABEL_TITLE_FIELD,
} from 'src/constants/universal-identifiers';

// Catálogo de etiquetas de la cuenta de Chatwoot.
//
// Las etiquetas son la forma en que un equipo de soporte clasifica el trabajo
// —«facturación», «bug», «cancelación»—, así que sin espejarlas esa
// clasificación se queda fuera del CRM y no se puede cruzar con oportunidades.
//
// Esto es el **catálogo**, no la asignación: qué etiquetas tiene una
// conversación concreta vive en su campo `labels`, que es lo que Chatwoot manda
// en cada webhook (`cached_label_list`). El catálogo hace falta aparte para
// pintar el selector con sus colores y para poder crear una vista por etiqueta.
//
// Se lee, no se edita: lo trae el barrido cada quince minutos desde Chatwoot y
// pisaría cualquier cambio hecho aquí. Una etiqueta que desaparece de Chatwoot
// se apaga (`isActive`) en vez de borrarse, como las bandejas.
//
// `automation` tampoco viene de Chatwoot: lo escribe la app que reacciona a la
// etiqueta (Subscriptions, con «Arrange pages»: «Etapa · Stage → Cotizado ·
// Quoted», «Plataforma · Platform → ENLINEA»), para que quien etiqueta sepa lo
// que va a pasar. El barrido no lo toca.
export default defineObject({
  universalIdentifier: CHAT_LABEL_OBJECT,
  nameSingular: 'chatLabel',
  namePlural: 'chatLabels',
  labelSingular: 'Chat label',
  labelPlural: 'Chat labels',
  description: 'A label from Chatwoot\'s catalog',
  icon: 'IconTag',
  isSearchable: true,
  // Lo llena solo la sincronización con Chatwoot: uno creado a mano en Twenty no
  // existe allí. Sin «+ Nuevo» para nadie; es la interfaz, no un cerrojo (#234).
  isUICreatable: false,
  labelIdentifierFieldMetadataUniversalIdentifier: LABEL_TITLE_FIELD,
  fields: [
    {
      universalIdentifier: LABEL_TITLE_FIELD,
      type: FieldType.TEXT,
      label: 'Title',
      description: 'The name it is applied with, exactly as it travels in the webhook',
      icon: 'IconAbc',
      name: 'title',
      isUIEditable: false,
    },
    {
      universalIdentifier: LABEL_CHATWOOT_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Chatwoot ID',
      description: 'Correlation key with Chatwoot\'s catalog',
      icon: 'IconHash',
      name: 'chatwootLabelId',
      isUIEditable: false,
    },
    {
      universalIdentifier: LABEL_COLOR_FIELD,
      type: FieldType.TEXT,
      label: 'Color',
      description:
        'Chatwoot\'s hex value. Stored as is, not as a Twenty color, so the chip looks the same on both sides.',
      icon: 'IconPalette',
      name: 'color',
      isUIEditable: false,
    },
    {
      universalIdentifier: LABEL_DESCRIPTION_FIELD,
      type: FieldType.TEXT,
      label: 'Description',
      description: 'What the label is for, according to whoever created it',
      icon: 'IconFileDescription',
      name: 'description',
      isUIEditable: false,
    },
    {
      universalIdentifier: LABEL_IS_ACTIVE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Active',
      description:
        'Turned off when the label disappears from Chatwoot, instead of deleting the record. Only active labels can be put on a conversation.',
      icon: 'IconPower',
      name: 'isActive',
      defaultValue: true,
      isUIEditable: false,
    },
    {
      universalIdentifier: LABEL_AUTOMATION_FIELD,
      type: FieldType.TEXT,
      label: 'Automation',
      description:
        'What another app does when this label is put on a conversation, written by that app: moving the customer to a stage, giving them a platform. Empty: nothing.',
      icon: 'IconBolt',
      name: 'automation',
      isUIEditable: false,
    },
  ],
});
