import {
  PageLayoutTabLayoutMode,
  STANDARD_PAGE_LAYOUT,
  definePageLayoutWidget,
} from 'twenty-sdk/define';

import {
  CONVERSATIONS_ON_PERSON_FIELD,
  PERSON_HOME_WIDGET,
} from 'src/constants/universal-identifiers';

// LAS CONVERSACIONES DEL CLIENTE, EN SU HOME (#143)
//
// Twenty 2.41 dejó a una app meter **un widget suelto** en una pestaña que no
// es suya (twentyhq/twenty#25651). Hasta entonces solo se podía añadir una
// pestaña entera, y así estaban las conversaciones: en una pestaña
// «Conversations» propia, a un clic de la ficha.
//
// Esto las trae a la Home. No es un capricho de sitio: en una ficha ancha la
// Home **es la columna izquierda**, siempre a la vista, mires la pestaña que
// mires. Y la pestaña no aportaba nada más: medido en tcs, pintaba exactamente
// el mismo chip con el mismo alto (84 px) y solo cambiaba el ancho —332 px en
// la Home contra 871 px en la pestaña—. Por eso la pestaña se quitó en el mismo
// commit.
//
// Es un widget de campo, el mismo campo de relación de siempre. No es un front
// component, así que no pasa por el sandbox ni depende de la galería del
// renderer.
//
// EL ÍNDICE, Y POR QUÉ ES UNO TAN ALTO
// La Home de Person es VERTICAL_LIST y el orden lo da este número. Primero se
// puso un 3, que en tcs era un hueco entre Opportunityes y Listas. **En
// producción ese hueco no existe**: allí Lists ocupa el 3 (medido el
// 2026-09-17, después de borrar el widget vacío de Company). Dos instancias de
// la misma versión numeran distinto porque el layout se creó en momentos
// distintos, así que no hay número bajo que sea seguro en todas.
//
// Y Twenty **no impide compartir índice**: con dos widgets en el 3, el orden
// entre ellos lo decide lo que devuelva la base, sin un solo error. Por eso va
// un índice por encima de todos los suyos, que es lo que piden sus docs y lo
// que hace su propio ejemplo (1000): queda el último de la columna, igual en
// todas las instancias y sin choque posible.
//
// Lo vigila la sonda de contrato `tests/contract/run.mjs`, que ya no comprueba
// un número concreto sino lo que importa: que nadie comparta índice con el
// nuestro.
//
// OJO CON `heightBehavior`: en un widget suelto va **dentro de `position`**. A
// nivel raíz se pierde sin decir nada — el converter del servidor
// (`from-page-layout-widget-manifest-to-universal-flat-page-layout-widget.util.ts`)
// copia `position` campo a campo y nunca mira `heightBehavior`, y la
// normalización que lo movería solo corre sobre los widgets declarados dentro
// de una pestaña.
export default definePageLayoutWidget({
  universalIdentifier: PERSON_HOME_WIDGET,
  pageLayoutTabUniversalIdentifier:
    STANDARD_PAGE_LAYOUT.personRecordPage.tabs.home.universalIdentifier,
  title: 'Conversations',
  type: 'FIELD',
  position: {
    layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
    index: 1000,
  },
  configuration: {
    configurationType: 'FIELD',
    fieldMetadataId: CONVERSATIONS_ON_PERSON_FIELD,
    fieldDisplayMode: 'TABLE',
  },
});
