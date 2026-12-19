import {
  PageLayoutTabLayoutMode,
  STANDARD_PAGE_LAYOUT,
  definePageLayoutTab,
} from 'twenty-sdk/define';

import {
  COMPANY_TAB,
  COMPANY_TAB_WIDGET,
  CONVERSATIONS_ON_COMPANY_FIELD,
} from 'src/constants/universal-identifiers';

// Las conversaciones de toda la empresa, no las de una persona.
//
// Es la pestaña que más valor tiene en un CRM B2B y la que Chatwoot no puede
// tener: allí «empresa» es premium (`companies` es una flag de cuenta), y aun
// con licencia no hay oportunidades detrás con las que cruzarlo.
//
// Aquí sale casi gratis porque el receptor de webhooks ya enlaza la conversación
// con la empresa por el dominio del email del contacto. Quien prepara una
// renovación ve de un vistazo si soporte lleva tres meses apagando fuegos con
// esa cuenta, que es justo lo que no se sabe cuando las dos herramientas están
// separadas.
//
// HOY NO SE VE, Y SE QUEDA IGUAL (#155)
// Company está desactivada en los dos workspaces —este negocio le vende a
// personas—, así que la ficha de empresa no existe en la interfaz y a esta
// pestaña no se llega. Decisión del dueño el 2026-09-17: **no se quita**.
// Quitarla sería un `destroy` en el próximo `apply` y no ahorra nada —nadie la
// ve—, mientras que dejarla hace que el día que se reactive Company esté donde
// estaba, sin volver a escribir nada. El enlace por dominio queda apagado con
// `CHAT_DISABLE_COMPANY_LINK`, que ya está en `true` en los dos entornos.
export default definePageLayoutTab({
  universalIdentifier: COMPANY_TAB,
  pageLayoutUniversalIdentifier:
    STANDARD_PAGE_LAYOUT.companyRecordPage.universalIdentifier,
  title: 'Conversations',
  icon: 'IconMessageCircle',
  position: 50,
  layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
  widgets: [
    {
      universalIdentifier: COMPANY_TAB_WIDGET,
      title: 'Conversations',
      type: 'FIELD',
      configuration: {
        configurationType: 'FIELD',
        fieldMetadataId: CONVERSATIONS_ON_COMPANY_FIELD,
        fieldDisplayMode: 'TABLE',
      },
    },
  ],
});
