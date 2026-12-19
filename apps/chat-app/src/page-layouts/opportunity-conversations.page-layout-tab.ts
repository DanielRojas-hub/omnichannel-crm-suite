import {
  PageLayoutTabLayoutMode,
  STANDARD_PAGE_LAYOUT,
  definePageLayoutTab,
} from 'twenty-sdk/define';

import {
  CONVERSATIONS_ON_OPPORTUNITY_FIELD,
  OPPORTUNITY_TAB,
  OPPORTUNITY_TAB_WIDGET,
} from 'src/constants/universal-identifiers';

// Las conversaciones que dieron pie a una oportunidad.
//
// A diferencia de las de Person y Company, esta relación **no se deduce**: la
// escribe quien usa «Create opportunity from this conversation». Es deliberado.
// Adivinar qué conversaciones «pertenecen» a una oportunidad —por contacto, por
// fecha— produciría una lista plausible y falsa, que es peor que una lista corta
// y cierta.
//
// Así que la pestaña estará vacía hasta que alguien cree una oportunidad desde
// la bandeja. Cuando lo haga, el vendedor tiene delante la conversación en la
// que el cliente dijo lo que quería, en sus palabras.
export default definePageLayoutTab({
  universalIdentifier: OPPORTUNITY_TAB,
  pageLayoutUniversalIdentifier:
    STANDARD_PAGE_LAYOUT.opportunityRecordPage.universalIdentifier,
  title: 'Conversations',
  icon: 'IconMessageCircle',
  position: 15, // justo después de Home (10), antes de las estándar (20 en adelante)
  layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
  widgets: [
    {
      universalIdentifier: OPPORTUNITY_TAB_WIDGET,
      title: 'Conversations',
      type: 'FIELD',
      configuration: {
        configurationType: 'FIELD',
        fieldMetadataId: CONVERSATIONS_ON_OPPORTUNITY_FIELD,
        fieldDisplayMode: 'TABLE',
      },
    },
  ],
});
