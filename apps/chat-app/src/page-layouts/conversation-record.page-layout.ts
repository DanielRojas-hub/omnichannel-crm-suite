import { PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CONVERSATION_RECORD_PAGE_LAYOUT,
  CONV_TAB_ATTACH,
  CONV_TAB_ATTACH_FILES_WIDGET,
  CONV_TAB_CUSTOMER,
  CONV_TAB_FICHA,
  CONV_TAB_NOTES,
  CONV_TAB_NOTES_WIDGET,
  CONV_TAB_TASKS,
  CONV_TAB_TASKS_WIDGET,
  CONV_TAB_TIMELINE,
  CONV_TAB_TIMELINE_WIDGET,
} from 'src/constants/universal-identifiers';

// La ficha de la conversación: lo que la bandeja abre en el panel lateral al
// elegir una, y lo que se abre desde una tabla o desde ⌘K.
//
// Twenty prefiere el RECORD_PAGE que declara una app al que crea él solo
// (`recordPageLayoutByObjectMetadataIdFamilySelector`), así que es esta la que
// se abre, en el panel y a página completa.
//
// DOS PESTAÑAS PARA ATENDER: «CONVERSACIÓN» Y «CLIENTE» (2026-09-27)
// «Conversación» (hasta ese día «Ficha») trae los campos de la conversación: el
// grupo «Attention», editable y llevado a Chatwoot por un listener, y el resto.
// A página completa va fijada a la izquierda, así que su nombre solo se ve en el
// panel lateral y en el móvil.
//
// «Cliente» trae todo lo del cliente, de arriba abajo:
//   0  sus datos, en una lista ordenada        (Subscriptions)
//   1  sus suscripciones                       (Subscriptions)
//   2  sus pagos                               (Subscriptions)
//   10 sus conversaciones                      (esta app)
//   11 el aviso de «sin cliente»               (esta app)
// Sustituye a la tarjeta del cliente que Subscriptions ponía arriba de la Ficha
// y a las pestañas sueltas «Subscriptions», «Payments» y «Conversations». Es la
// que antes se llamaba «Conversations», con el mismo id.
//
// Por qué todo va en widgets sueltos, con índice: en una pestaña VERTICAL_LIST el
// orden de sus propios widgets es el del array, sin `position`, así que
// empezarían en 0, y un índice negativo se rechaza. Los índices del 0 al 9 quedan
// para Subscriptions, y las dos pestañas no declaran ningún widget. Twenty no
// impide compartir índice: lo vigilan tests/unit/ficha-de-la-conversacion.test.ts
// y la sonda de contrato.
//
// SIN CLIENTE, UN AVISO
// Las tablas y los datos dependen de que haya persona, y Twenty quita una
// pestaña cuyos widgets quedan todos ocultos (`getTabsWithVisibleWidgets`). Sin
// persona la pestaña «Cliente» desaparecería sin explicación, y es lo más común
// al empezar una conversación. Por eso lleva un aviso que solo sale sin persona
// y dice cómo enlazarla.
//
// Las tablas saltan dos relaciones: conversación → persona → sus suscripciones,
// pagos o conversaciones (`nestedRelationFieldMetadataId`). Son de solo lectura
// (`isUIEditable: false`: sin la fila «Add New», que crearía un registro
// saltándose su formulario). Dos cosas no se configuran. La cabecera de cada
// tabla lleva el lápiz que cambia la persona de la conversación: el primer salto
// es editable, y tiene que serlo para enlazarla. Y un apply no valida la cadena:
// una mal escrita se instala y no pinta nada.
//
// El precio de un componente como widget, en 2.42.6: la carga inicial de los
// layouts es por GraphQL y trae el `__typename`, pero un cambio en vivo —el
// apply que crea o cambia el widget— llega por SSE como entidad plana y sin él
// (`MetadataStoreSSEEffect`), y así se queda guardada en IndexedDB.
// `FrontComponentWidgetRenderer` decide por `__typename`, así que quien tenga
// Twenty abierto durante ese apply ve «No Data», y recargar no lo arregla: hay
// que borrar la base `twenty-front-metadata-store` del navegador. Se despliega
// sin nadie conectado (decisión del dueño). Los widgets FIELD y FIELDS miran
// `configurationType` y no les pasa.
//
// «Adjuntos» va la última: es una herramienta y no algo que se lee, y el clip
// del composer la abre por su id aunque quede dentro de «+N More». Es el widget
// de ficheros de Twenty, y todo lo que se suelta ahí va al cliente
// (2026-09-26): hasta entonces la pestaña «Files» automática se escondía,
// porque ofrecía soltar un fichero que **no** se enviaba al cliente.
export default definePageLayout({
  universalIdentifier: CONVERSATION_RECORD_PAGE_LAYOUT,
  name: 'Conversation',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  defaultTabToFocusOnMobileAndSidePanelUniversalIdentifier: CONV_TAB_FICHA,
  tabs: [
    {
      universalIdentifier: CONV_TAB_FICHA,
      title: 'Conversation',
      position: 0,
      icon: 'IconMessage',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      // Sin widgets propios: los campos (10) van sueltos. Ver arriba.
      widgets: [],
    },
    {
      universalIdentifier: CONV_TAB_CUSTOMER,
      title: 'Customer',
      position: 10,
      icon: 'IconUser',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      // Sin widgets propios: del 0 al 9 son de Subscriptions, y las
      // conversaciones (10) y el aviso (11) van sueltos. Ver arriba.
      widgets: [],
    },
    {
      universalIdentifier: CONV_TAB_TASKS,
      title: 'Tasks',
      position: 30,
      icon: 'IconCheckbox',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: CONV_TAB_TASKS_WIDGET,
          title: 'Tasks',
          type: 'TASKS',
          configuration: { configurationType: 'TASKS' },
        },
      ],
    },
    {
      universalIdentifier: CONV_TAB_NOTES,
      title: 'Notes',
      position: 40,
      icon: 'IconNotes',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: CONV_TAB_NOTES_WIDGET,
          title: 'Notes',
          type: 'NOTES',
          configuration: { configurationType: 'NOTES' },
        },
      ],
    },
    {
      // Era la 20: pasó detrás de lo del cliente (2026-09-26).
      universalIdentifier: CONV_TAB_TIMELINE,
      title: 'Timeline',
      position: 45,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: CONV_TAB_TIMELINE_WIDGET,
          title: 'Timeline',
          type: 'TIMELINE',
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
    {
      // «Adjuntos» (2026-09-26): el widget de ficheros de Twenty, con su zona de
      // soltar y su selector. Cada fichero que se suelta o se elige aquí es un
      // `attachment` de la conversación, y `chat-send-attachments` lo manda al
      // cliente por el canal; quedan listados, cada uno con su estado de
      // entrega. La abre el clip del composer —el sandbox no deja subir un
      // fichero elegido dentro del componente— y también arrastrar un fichero
      // sobre él. La última, porque se abre por su id.
      universalIdentifier: CONV_TAB_ATTACH,
      title: 'Attachments',
      position: 50,
      icon: 'IconPaperclip',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: CONV_TAB_ATTACH_FILES_WIDGET,
          title: 'Sent to the customer',
          type: 'FILES',
          configuration: { configurationType: 'FILES' },
        },
      ],
    },
  ],
});
