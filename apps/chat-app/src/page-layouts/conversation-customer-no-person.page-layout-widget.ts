import { PageLayoutTabLayoutMode, definePageLayoutWidget } from 'twenty-sdk/define';

import { CONV_TAB_CUSTOMER, CONV_TAB_CUSTOMER_NO_PERSON_WIDGET } from 'src/constants/universal-identifiers';

// «CLIENTE» SIN CLIENTE (2026-09-27)
//
// Todo lo demás de la pestaña «Cliente» depende de que la conversación tenga
// persona, y Twenty quita una pestaña cuyos widgets quedan todos ocultos: sin
// este aviso, la pestaña desaparecería sin explicación, y es lo más común al
// empezar una conversación. Solo sale sin persona, y dice cómo enlazarla.
//
// En español y sin traducir: el texto enriquecido de un widget no pasa por el
// catálogo, como las notas del siguiente paso de la persona en Subscriptions. No
// nombra a Subscriptions, porque Chat puede ir solo.
const LINES = ['Esta conversación no tiene cliente. Enlázalo en «Conversación» → Persona.'];

export default definePageLayoutWidget({
  universalIdentifier: CONV_TAB_CUSTOMER_NO_PERSON_WIDGET,
  pageLayoutTabUniversalIdentifier: CONV_TAB_CUSTOMER,
  title: 'No customer',
  type: 'STANDALONE_RICH_TEXT',
  conditionalDisplay: { '==': [{ var: 'selectedRecords.0.personId' }, null] },
  position: {
    layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
    index: 11,
  },
  configuration: {
    configurationType: 'STANDALONE_RICH_TEXT',
    body: {
      blocknote: JSON.stringify(
        LINES.map((text, index) => ({
          id: `${CONV_TAB_CUSTOMER_NO_PERSON_WIDGET}-${index}`,
          type: 'paragraph',
          props: { textColor: 'default', backgroundColor: 'default', textAlignment: 'left' },
          content: [{ type: 'text', text, styles: {} }],
          children: [],
        })),
      ),
      markdown: LINES.join('\n\n'),
    },
  },
});
