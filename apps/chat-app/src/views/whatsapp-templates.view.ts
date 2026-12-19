import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  CHAT_WHATSAPP_TEMPLATE_OBJECT,
  TEMPLATE_BODY_FIELD,
  TEMPLATE_CATEGORY_FIELD,
  TEMPLATE_INBOX_FIELD,
  TEMPLATE_LANGUAGE_FIELD,
  TEMPLATE_NAME_FIELD,
  TEMPLATE_SEND_LIMITATION_FIELD,
  TEMPLATE_STATUS_FIELD,
  TEMPLATE_VARIABLE_COUNT_FIELD,
  VIEW_WHATSAPP_TEMPLATES,
} from 'src/constants/universal-identifiers';

// Las plantillas que se pueden enviar hoy. Es la lista que el dueño consulta al
// montar un paso «Enviar plantilla de WhatsApp»: nombre, idioma, cuántos
// huecos hay que rellenar, y si Twenty puede mandarla o necesita algo que no
// sabe pedir.
export default defineView({
  universalIdentifier: VIEW_WHATSAPP_TEMPLATES,
  name: 'Approved',
  objectUniversalIdentifier: CHAT_WHATSAPP_TEMPLATE_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconTemplate',
  position: 0,
  fields: [
    { universalIdentifier: '5c0c7e2c-7b6c-4a6f-9c1e-2c8e3a4d5f60', fieldMetadataUniversalIdentifier: TEMPLATE_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '6d1d8f3d-8c7d-4b70-8d2f-3d9f4b5e6a71', fieldMetadataUniversalIdentifier: TEMPLATE_INBOX_FIELD, position: 1, isVisible: true, size: 160 },
    { universalIdentifier: '7e2e9a4e-9d8e-4c81-9e30-4ea05c6f7b82', fieldMetadataUniversalIdentifier: TEMPLATE_LANGUAGE_FIELD, position: 2, isVisible: true, size: 90 },
    { universalIdentifier: '8f3fab5f-ae9f-4d92-8f41-5fb16d708c93', fieldMetadataUniversalIdentifier: TEMPLATE_CATEGORY_FIELD, position: 3, isVisible: true, size: 120 },
    { universalIdentifier: '904abc60-bfa0-4ea3-9052-60c27e819da4', fieldMetadataUniversalIdentifier: TEMPLATE_VARIABLE_COUNT_FIELD, position: 4, isVisible: true, size: 110 },
    { universalIdentifier: 'a15bcd71-c0b1-4fb4-8163-71d38f92aeb5', fieldMetadataUniversalIdentifier: TEMPLATE_BODY_FIELD, position: 5, isVisible: true, size: 360 },
    { universalIdentifier: 'b26cde82-d1c2-40c5-9274-82e49aa3bfc6', fieldMetadataUniversalIdentifier: TEMPLATE_STATUS_FIELD, position: 6, isVisible: true, size: 110 },
    { universalIdentifier: 'ac8fac62-314c-4665-916a-4d11cfe11a72', fieldMetadataUniversalIdentifier: TEMPLATE_SEND_LIMITATION_FIELD, position: 7, isVisible: true, size: 240 },
  ],
  filters: [
    {
      universalIdentifier: 'c37def93-e2d3-41d6-8385-93f5abb4c0d7',
      fieldMetadataUniversalIdentifier: TEMPLATE_STATUS_FIELD,
      operand: ViewFilterOperand.IS,
      value: ['APPROVED'],
    },
  ],
});
