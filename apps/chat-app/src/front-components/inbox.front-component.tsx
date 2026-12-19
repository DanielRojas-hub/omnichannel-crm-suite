import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  SidePanelPages,
  copyToClipboard,
  enqueueSnackbar,
  // `t` suelto y `msg`: los mapas de etiquetas se declaran en el módulo, antes
  // de saber el idioma del workspace, y se resuelven al pintar.
  msg,
  openSidePanelPage,
  t,
  uploadFile,
} from 'twenty-sdk/front-component';
import { Status, Tag } from 'twenty-ui/primitives/data-display';
import { Callout } from 'twenty-ui/components';
import {
  IconCheck,
  IconChevronLeft,
  IconSparkles,
} from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';

import {
  APP_DISPLAY_NAME,
  CONV_TAB_ATTACH,
  INBOX_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';
import { type CannedResponse, ChatComposer } from 'src/ui/ChatComposer';
import { ChatConversationList } from 'src/ui/ChatConversationList';
import { ChatRowMenu } from 'src/ui/ChatRowMenu';
import { ChannelAvatar } from 'src/ui/ChannelIcon';
import { ChatThread } from 'src/ui/ChatThread';
import {
  callOperation,
  fetchAttachments,
  fetchConversation,
  fetchContentMatches,
  fetchCustomerMatches,
  fetchConversations,
  fetchCustomerStage,
  fetchNextNotice,
  fetchPulse,
  fetchTemplateValues,
  fetchThread,
  listAgents,
  listCannedResponses,
  listInboxNames,
  listLabelCatalog,
  listTemplates,
  markNotificationRead,
  createConversationAttachment,
  resolveConversationTabId,
  resolveAttachmentFileFieldId,
} from 'src/ui/chat-api';
import { type ComposerDrafts, draftOf, restored, sent, withNote, withReplyTo, withText } from 'src/ui/composer-drafts';
import { stageColor } from 'src/ui/customer-bridge';
import {
  SLA_COLORS,
  slaLabel,
  STATUS_COLORS,
  statusLabel,
  channelOf,
  contextLabel,
  conversationName,
  isActivity,
  isOutgoing,
  previewText,
  quoteOf,
  shortTime,
  durationLabel,
  slaAtRisk,
  waitingIsNotable,
} from 'src/ui/chat-format';
import {
  anchorSelected,
  ghostOf,
  mergeMessages,
  unechoed,
} from 'src/ui/inbox-merge';
import {
  type InboxMemory,
  readMemory,
  writeMemory,
} from 'src/ui/inbox-memory';
import { type NextNotice, noticesLabel } from 'src/ui/notices';
import { pressable } from 'src/ui/pressable';
import { mirrorStatusOf } from 'src/shared/conversation-status';
import { contentSearchTerm } from 'src/ui/content-search';
import type { CustomerMatches } from 'src/ui/customer-search';
import { type MenuPlacement, type RowAction, canChange, mirrorPriority } from 'src/ui/row-menu';
import { snoozeUntil, whenLabel } from 'src/ui/snooze';
import { type UnreadMark, unreadMarkOf } from 'src/ui/unread';
import { type ReplyWindow, replyWindowOf } from 'src/ui/reply-window';
import { createGlobalStyle, styled } from 'src/ui/chat-styled';
import { useBeatLoop, useHeartbeat } from 'src/ui/use-heartbeat';
import { useOptimisticHolds } from 'src/ui/use-optimistic-holds';
import { usePendingMessages } from 'src/ui/use-pending-messages';
import { ICON_SIZE, T } from 'src/ui/chat-tokens';
import type {
  Agent,
  AssigneeTab,
  Attachment,
  Conversation,
  LabelDefinition,
  Message,
  Preview,
  SortOption,
  StatusFilter,
  WhatsappTemplate,
} from 'src/ui/chat-types';
import { WINDOW_CLOSED_CODE } from 'src/shared/channel';
import { sayOperationError } from 'src/ui/operation-errors';
import { renderTemplate } from 'src/shared/whatsapp-template';

// Las etapas del cliente de Subscriptions, con contexto propio en el catálogo:
// «Active» de una etapa no es «Activa» de una bandeja (ui/customer-bridge.ts).
const CUSTOMER_STAGE_LABELS: Record<string, ReturnType<typeof msg>> = {
  LEAD: msg({ message: 'Lead', context: 'customer stage' }),
  QUOTED: msg({ message: 'Quoted', context: 'customer stage' }),
  TRIAL: msg({ message: 'On trial', context: 'customer stage' }),
  ACTIVE: msg({ message: 'Active', context: 'customer stage' }),
  RENEWAL: msg({ message: 'Renewal due', context: 'customer stage' }),
  INACTIVE: msg({ message: 'Inactive', context: 'customer stage' }),
  LOST: msg({ message: 'Lost', context: 'customer stage' }),
  BLOCKED: msg({ message: 'Blocked', context: 'customer stage' }),
};

// Bandeja del agente.
//
// Restricciones que vienen de ADR-0001, medidas y no supuestas:
//   · Ventana de 50 mensajes con carga hacia atrás. Cada burbuja cuesta ~4.5 ms
//     al cruzar al host, así que un hilo entero congela la pantalla.
//   · Sin portales: `createPortal` no pinta nada. Los desplegables son overlays
//     inline o `<select>` nativos.
//   · Sin foco programático: `ref.focus()` lanza dentro del sandbox.
//   · Refresco por polling, y **no hay alternativa**. ADR-0001 concluyó que
//     había tiempo real porque `WebSocket` existe en el worker; existe, pero no
//     conecta. El sandbox corre en un iframe `sandbox="allow-scripts"` sin
//     `allow-same-origin`, así que su origen es opaco y el navegador le corta
//     toda salida de red directa: WebSocket cierra con 1006, EventSource falla
//     y un fetch cruzado no sale. Lo único que cruza es el puente del host.
//     Medido con una prueba aislada; ver ADR-0001.
//
// PERO EL POLLING NO OBLIGA A ESPERAR CINCO SEGUNDOS
// Lo caro de un poll no es la frecuencia: es lo que se pide. Antes esto pedía 30
// conversaciones con sus relaciones **más** 50 mensajes **más** sus adjuntos,
// cada cinco segundos, se mirara o no la pantalla. Ahora hay un latido de
// agregados —`fetchPulse`, ni una fila— que responde «¿cambió algo?» por poco
// más que nada, y la carga completa solo se relee cuando la respuesta es que sí.
// Ver `docs/tres-huecos-medidas-alternas.md`, §1.2.

/**
 * Relectura completa cada minuto **pase lo que pase**, se haya movido el cursor
 * o no.
 *
 * No es cinturón y tirantes: hay al menos un cambio que ningún agregado ve.
 * `mirrorAttachments` crea el `chatAttachment` sin tocar la fila del mensaje, así
 * que un `message_updated` que solo añade un adjunto no mueve `maxUpdatedAt` ni
 * `totalCount` de nadie. Sin este suelo, esa conversación se quedaría congelada
 * hasta que alguien la reabriera; con él, el peor caso es «tan bueno como un poll
 * de sesenta segundos».
 */
const FULL_RESYNC_MS = 60_000;

const SEARCH_DEBOUNCE_MS = 300;

/** Un parpadeo suelto a un latido por segundo no debe pintar la franja roja. */
const BEAT_FAILURES_BEFORE_ERROR = 3;

const SORT_LABELS: Record<SortOption, ReturnType<typeof msg>> = {
  lastActivityDesc: msg('Recent activity'),
  lastActivityAsc: msg('Oldest activity'),
  createdDesc: msg('Recently created'),
  createdAsc: msg('Oldest created'),
  waitingLongest: msg('Waiting longest'),
  unread: msg('Unread first'),
};

// Con `context`, que es lo que separa estas de las del estado de UNA
// conversación. La misma palabra inglesa vale para las dos; en español el
// filtro va en plural —«Abiertas»— y el estado en singular —«Abierta»—, y sin
// contexto comparten clave de catálogo y la cabecera acababa diciendo
// «Abiertas» de una sola conversación.
const STATUS_TABS: { value: StatusFilter; label: ReturnType<typeof msg> }[] = [
  { value: 'open', label: msg({ message: 'Open', context: 'inbox filter' }) },
  // Las abiertas sin primera respuesta o esperando una (#13); ver `StatusFilter`.
  { value: 'unattended', label: msg({ message: 'Unattended', context: 'inbox filter' }) },
  { value: 'pending', label: msg({ message: 'Pending', context: 'inbox filter' }) },
  { value: 'snoozed', label: msg({ message: 'Snoozed', context: 'inbox filter' }) },
  { value: 'resolved', label: msg({ message: 'Resolved', context: 'inbox filter' }) },
  { value: 'all', label: msg({ message: 'All', context: 'inbox filter' }) },
];


// EL RESPONSIVE DE LA BANDEJA VA EN CSS, Y MIDE EL CONTENEDOR
//
// Dos decisiones, las dos medidas en la fase 0 (docs/front-sonda-componentes.md):
//
// **1 · En CSS y no en React.** Dentro del sandbox no existe `matchMedia` —así
// que `useIsMobile` de twenty-ui no sirve— ni `ResizeObserver`, y no hay evento
// de cambio de tamaño: medir sería sondear con un `setInterval`, y cada sondeo
// cruza el puente. Las `@media` y las `@container` sí lo cruzan: el host copia
// el CSS literal a su `head`.
//
// **2 · El contenedor manda sobre la ventana.** Con la misma ventana de 1400 px,
// esta tarjeta mide 744 px con el panel lateral cerrado y **384 con él abierto**,
// mientras una `@media` sigue diciendo «escritorio» en los dos casos. El panel
// de Twenty son 500 px fijos (`sidePanelWidth`), y ninguna consulta de medios se
// entera de que nos los quitó. Por eso lo que decide la maqueta aquí dentro es
// `@container`, y `@media` queda para lo que de verdad depende del dispositivo.
//
// Los cortes de contenedor: **900** (la barra se estrecha), **640** (una sola
// columna) y **520/420** en la cabecera, donde está el orden de sacrificio.
const Shell = styled.div`
  container-type: inline-size;
  container-name: bandeja;
  display: flex;
  height: 100%;
  min-height: 520px;
  background-color: ${T.background.primary};
  color: ${T.font.primary};
  font-size: ${T.font.md};
`;

// EL MARCO DE LA TARJETA ES DE TWENTY, NO NUESTRO
//
// Twenty enmarca todo widget de una página independiente —`getWidgetCardVariant`
// devuelve 'framed' para STANDALONE_PAGE—: borde, esquinas redondeadas, fondo
// secondary y 8px de padding alrededor del contenido. No hay propiedad del
// widget ni del page layout que lo quite, y corremos la imagen oficial de
// Twenty. La bandeja es la página entera, así que ese marco solo resta sitio.
//
// Y hay un segundo marco dentro del primero: `StyledWidgetContentFrame`, un
// borde de 1px con `radius.md` que Twenty pone alrededor de todo contenido de
// terceros («containment boundary»). Quitar solo la tarjeta dejaba ese a la
// vista, con sus esquinas redondeadas a 1px del borde de la página.
//
// La regla se acota a la tarjeta que contiene `[data-chat-inbox]` —marcado
// nuestro— y no a las clases de Linaria, que son hashes. La segunda alcanza a
// **todos** los ancestros de la bandeja dentro de la tarjeta, sin contar
// niveles: el contenido, el marco de contención y el envoltorio del renderer,
// hoy; lo que Twenty meta en medio, mañana. Si Twenty cambia `.widget` o
// `data-widget-id`, deja de casar y vuelven los marcos de siempre: nada se
// rompe. Efecto colateral asumido: en el modo edición del layout tampoco se ve
// el borde azul de esta tarjeta.
//
// Especificidad (0,3,0) y (0,4,0): gana a las clases de Linaria —una o dos— y a
// su `:hover` sin `!important`.
const FlushWidgetFrame = createGlobalStyle`
  .widget[data-widget-id]:has([data-chat-inbox]) {
    border: none;
    border-radius: 0;
    background: transparent;
    padding: 0;
    --widget-card-padding-inline: 0px;
  }

  .widget[data-widget-id]:has([data-chat-inbox]) :has([data-chat-inbox]) {
    border: none;
    border-radius: 0;
    padding: 0;
    margin: 0;
  }
`;

/**
 * Abre la ficha nativa de la conversación en el panel lateral de Twenty.
 *
 * Es lo único que va a la derecha de la bandeja. La pestaña «Conversación», con
 * prioridad, agente y etiquetas editables en su sitio —un listener lleva el
 * cambio a Chatwoot, ver `chat-push-conversation-edit`—; la pestaña «Cliente»,
 * con todo lo del cliente (2026-09-27); y el resto de acciones como comandos en
 * el pie del panel.
 *
 * Con `resetNavigationStack`: cada conversación reemplaza a la anterior en vez
 * de apilarse, así que «Atrás» no recorre las diez que el agente miró antes. Lo
 * que se abra desde la ficha —la persona, la empresa— sí se apila encima.
 */
const openConversationPanel = (conversation: Pick<Conversation, 'id'>) => {
  void openSidePanelPage({
    page: SidePanelPages.ViewRecord,
    objectNameSingular: 'chatConversation',
    recordId: conversation.id,
    resetNavigationStack: true,
  }).catch(() => undefined);
};

/**
 * La barra: 320 px, 260 cuando el sitio aprieta, y toda la columna cuando solo
 * cabe una.
 *
 * El escalón de 640 es el que arregla la mitad del issue #35: por debajo de ese
 * ancho **el hilo desaparecía** porque la barra y el panel no cedían. Ahora se
 * enseña una de las dos cosas —lista o hilo—, que es lo que hace cualquier
 * bandeja en un teléfono, y quien manda es `data-view`: lo pone React según haya
 * conversación abierta o no, y el CSS decide si eso importa (solo por debajo de
 * 640).
 */
const Sidebar = styled.div`
  width: 320px;
  flex-shrink: 0;
  border-right: 1px solid ${T.border.light};
  display: flex;
  flex-direction: column;

  @container bandeja (max-width: 900px) {
    width: 260px;
  }

  @container bandeja (max-width: 640px) {
    width: 100%;
    border-right: none;

    [data-view='thread'] & {
      display: none;
    }
  }
`;

const SidebarHead = styled.div`
  padding: ${T.space(2)} ${T.space(3)};
  border-bottom: 1px solid ${T.border.light};
`;

const Spacer = styled.div`
  flex: 1;
`;

const Muted = styled.span`
  color: ${T.font.light};
  font-size: ${T.font.xs};
`;

const HeadMeta = styled.span`
  color: ${T.font.light};
  font-size: ${T.font.md};
`;

/*
 * 32 px de alto, que es el input por defecto de Twenty: su `TextInput` define
 * xs 20, sm 24, md 28 y, sin variante, 32 — la misma altura que sus botones, y
 * por eso un campo y un botón en la misma fila quedan alineados. Los nuestros
 * medían 26 y 28, que no es ninguna de las cuatro.
 */
const SearchBox = styled.input`
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  margin-top: ${T.space(2)};
  padding: 0 ${T.space(2)};
  border-radius: ${T.border.radiusSm};
  border: 1px solid ${T.border.medium};
  background-color: ${T.background.secondary};
  color: ${T.font.primary};
  font-size: ${T.font.md};

  /* EL AZUL CLARO DE CHROME
   *
   * Cuando el navegador autorrellena un campo le pinta su propio fondo
   * (-webkit-autofill) y en tema oscuro sale una caja azul pálido con texto
   * negro: nada que ver con el resto de la pantalla. No se arregla con
   * background-color, porque el navegador lo pinta por encima; el rodeo
   * conocido es una sombra interior del tamaño de la caja, y el color del texto
   * por -webkit-text-fill-color.
   * (Sin acentos graves aquí dentro: cierran el template de styled-components.)
   */
  &:-webkit-autofill,
  &:-webkit-autofill:hover,
  &:-webkit-autofill:focus {
    -webkit-box-shadow: 0 0 0 1000px ${T.background.primary} inset;
    -webkit-text-fill-color: ${T.font.primary};
    caret-color: ${T.font.primary};
    transition: background-color 100000s ease-in-out 0s;
  }
`;

const FilterRow = styled.div`
  display: flex;
  gap: ${T.space(1)};
  margin-top: ${T.space(2)};

  /* La de disponibilidad abre la columna desde que no hay título encima: el
     padding de SidebarHead ya la separa del borde. */
  &:first-child {
    margin-top: 0;
  }
`;

const TAB_LABELS: Record<AssigneeTab, ReturnType<typeof msg>> = {
  all: msg('All'),
  mine: msg('Mine'),
  unassigned: msg('Unassigned'),
};

const TabChip = styled.div<{ $active: boolean }>`
  cursor: pointer;
  padding: ${T.space(1)} ${T.space(2)};
  border-radius: ${T.border.radiusSm};
  font-size: ${T.font.md};
  background-color: ${({ $active }) =>
    $active ? T.background.transparentLight : 'transparent'};
  color: ${({ $active }) => ($active ? T.font.primary : T.font.light)};

  &:focus-visible {
    outline: 2px solid ${T.color.blue};
    outline-offset: 1px;
  }
`;

const Dropdown = styled.select`
  box-sizing: border-box;
  flex: 1;
  height: 32px;
  padding: 0 ${T.space(2)};
  border-radius: ${T.border.radiusSm};
  border: 1px solid ${T.border.medium};
  background-color: ${T.background.secondary};
  color: ${T.font.primary};
  font-size: ${T.font.md};
`;

const Scroller = styled.div`
  flex: 1;
  overflow-y: auto;
`;

/**
 * La columna del hilo, que además es **su propio contenedor**: la cabecera
 * decide qué se cae mirando lo que mide esta columna, no la ventana ni la
 * tarjeta entera.
 */
const Main = styled.div`
  container-type: inline-size;
  container-name: hilo;
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;

  @container bandeja (max-width: 640px) {
    [data-view='list'] & {
      display: none;
    }
  }
`;

const ThreadHead = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${T.space(2)};
  row-gap: ${T.space(1)};
  padding: ${T.space(2)} ${T.space(3)};
  border-bottom: 1px solid ${T.border.light};

  /* Con el panel lateral abierto la columna del hilo se estrecha a la mitad, y
     cada dato de aquí se partía en dos o tres líneas —«SLA / vencido»,
     «espera / hace 6 / h»—. Mejor que salte el dato entero a una segunda línea
     que leerlo en columna. */
  & > * {
    white-space: nowrap;
  }
`;

/**
 * EL ORDEN DE SACRIFICIO DE LA CABECERA — issue #35
 *
 * #35 pedía decidir **qué se cae y a qué ancho**, y decía por qué el arreglo
 * obvio no valía: recortar el nombre con elipsis lo hacía desaparecer a 1100 px,
 * y entonces la cabecera dejaba de decir con quién hablás.
 *
 * Lo que se cae, en este orden, y siempre mirando **el ancho de la columna del
 * hilo** y no el de la ventana:
 *
 *   ≤ 640 px → la espera y el «pospuesta hasta». Son contexto: cuánto lleva
 *              esperando se ve en la lista, y el SLA ya avisa de lo urgente.
 *   ≤ 320 px → la etapa del cliente (#238): con la ficha al lado la columna
 *              mide unos 420, y ahí la etapa sí cuenta.
 *
 * **Nunca se caen el estado, el SLA ni «Resolver»**, que son los tres que
 * deciden qué hacer con la conversación. Y el nombre no se recorta: cede el
 * resto.
 *
 * El número de la conversación, que caía a 520, salió de la cabecera el
 * 2026-09-26 junto con el sobre de «Marcar como no leída» y el botón
 * «Cliente»: el dueño los quiso fuera. Copiar el número y marcar como no leída
 * siguen en el menú «⋯» de la fila, y al cliente se llega por la ficha de la
 * conversación. El mismo día se fue el botón de los atajos (420), con los
 * atajos.
 */
const Sacrificable = styled.span<{ $bajo: 640 | 320 }>`
  display: contents;

  @container hilo (max-width: ${({ $bajo }) => $bajo}px) {
    display: none;
  }
`;

/**
 * Volver a la lista, que solo existe cuando solo cabe una columna.
 *
 * `display: contents` fuera de ese tramo: el botón no ocupa ni se ve, y no hace
 * falta que React sepa el ancho para decidirlo.
 */
const BackToList = styled.span`
  display: none;

  @container bandeja (max-width: 640px) {
    display: flex;
  }
`;

/**
 * «Resolver», la ficha del CRM, el número y los atajos: los cuatro son `Button`
 * de `twenty-ui`, no cuatro formas nuestras.
 *
 * Eran un `<button>` propio con borde y fondo `secondary`, dos `<span>` con
 * `cursor: pointer` y un `Muted` con un `onClick`. Los cuatro hacían lo mismo
 * —una acción de una barra— con cuatro aspectos distintos, y ninguno se
 * enfocaba con el teclado salvo el primero.
 *
 * Resolver es `primary`/`blue` porque es la acción más repetida del día; los
 * otros tres `tertiary`, que es el peso que Twenty le da a lo accesorio de una
 * cabecera.
 *
 * La franja de error pasa a ser un `Callout` con su aspa: antes era una tira
 * roja que se cerraba haciendo clic en cualquier punto, cosa que no se veía.
 */
const ErrorRow = styled.div`
  padding: ${T.space(2)} ${T.space(3)};
`;

/**
 * El resumen de la IA, plegado a una línea encima del hilo.
 *
 * Está aquí y no en el panel derecho por a quién sirve: lo escribe
 * `chat-summarize-conversation` al resolverse, y quien lo lee es el que abre la
 * conversación meses después. Ese abre el hilo, no el panel de acciones, y lo
 * que necesita es no tener que leer sesenta mensajes — así que va en el camino,
 * antes del hilo, no a un lado.
 *
 * Plegado por defecto y a una sola línea: en una conversación viva el resumen es
 * historia, y robarle tres líneas al hilo por algo que casi nunca se lee sería
 * el mismo error que se acaba de quitar de la cabecera.
 */
const SummaryStrip = styled.div`
  display: flex;
  align-items: baseline;
  gap: ${T.space(2)};
  padding: ${T.space(2)} ${T.space(3)};
  border-bottom: 1px solid ${T.border.light};
  background-color: ${T.background.secondary};
  color: ${T.font.secondary};
  font-size: ${T.font.md};
  cursor: pointer;
`;

/**
 * Desplegado tiene tope y scroll propio, y no es un detalle: sin el tope, la
 * tira **se come el hilo**.
 *
 * `ThreadScroller` es `flex: 1`, o sea `flex-basis: 0`, y en una columna flex un
 * hijo con base cero tiene factor de encogimiento escalado **cero**: no cede
 * nunca. Así que el que reparte es el otro, y un resumen largo se lleva todo lo
 * que pida. Medido en un banco aparte con la misma maqueta y un resumen de nueve
 * párrafos, en una columna de 400 px:
 *
 *   sin tope: la tira 380 px, el hilo 16 px
 *   con tope: la tira 112 px, el hilo 256 px
 *
 * Ocho líneas cubren un resumen normal entero; lo que pase de ahí se lee
 * scrolleando dentro de la tira, que es lo que se esperaría, en vez de
 * quedarse cortado sin decirlo.
 */
const SummaryText = styled.div<{ $open: boolean }>`
  flex: 1;
  min-width: 0;

  ${({ $open }) =>
    $open
      ? `
        white-space: pre-wrap;
        max-height: 8em;
        overflow-y: auto;
      `
      : `
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      `}
`;

const Placeholder = styled.div`
  padding: ${T.space(6)};
  color: ${T.font.light};
`;

const LabelChip = styled.div`
  margin-top: ${T.space(1)};
  font-size: ${T.font.xs};
  color: ${T.font.secondary};
  cursor: pointer;
`;

/**
 * «Siguiente aviso» (#12): debajo de las pestañas, en el azul de las acciones.
 * Mientras abre se apaga, para que un doble clic no abra dos.
 */
const NoticeChip = styled.div<{ $busy: boolean }>`
  margin-top: ${T.space(2)};
  padding: ${T.space(1, 2)};
  border-radius: ${T.border.radiusSm};
  font-size: ${T.font.sm};
  color: ${T.color.blue};
  background-color: ${T.background.transparentLight};
  cursor: ${({ $busy }) => ($busy ? 'progress' : 'pointer')};
  opacity: ${({ $busy }) => ($busy ? 0.6 : 1)};
  transition: ${T.clickableTransition};

  &:focus-visible {
    outline: 2px solid ${T.color.blue};
    outline-offset: 1px;
  }
`;

/** Cada cuánto se vuelven a contar los avisos: no van en el latido, que corre cada segundo. */
const NOTICES_REFRESH_MS = 60_000;


const Inbox = () => {
  // Se lee **una sola vez**, con el inicializador perezoso de `useState`, y de ahí
  // salen los valores iniciales de todo lo demás. Leerlo en un efecto pintaría
  // primero la bandeja por defecto y luego saltaría a la recordada: un parpadeo,
  // y además una carga de conversaciones que no le sirve a nadie.
  const [recordado] = useState(readMemory);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [outOfFilterId, setOutOfFilterId] = useState<string | null>(null);

  // La conversación abierta también se recuerda, y ese es el mismo mecanismo que
  // permite **entrar a la bandeja por una conversación concreta**: quien escriba
  // aquí el id antes de navegar —el registro de un aviso, por ejemplo— consigue
  // que la bandeja abra ese hilo. Es el rodeo que hace falta mientras un
  // `STANDALONE_PAGE` no acepte parámetros de entrada (#12).
  //
  // Para que eso funcione de verdad hace falta la pieza de abajo, `rescatarAbierta`:
  // sin ella la conversación solo aparecía si caía entre las treinta primeras
  // del filtro puesto, que es justo lo que no pasa con la que un aviso quiere
  // enseñar.
  const [selectedId, setSelectedId] = useState<string | null>(recordado.selectedId);
  const [messages, setMessages] = useState<Message[]>([]);
  const [attachments, setAttachments] = useState<Map<string, Attachment[]>>(new Map());
  const [threadCursor, setThreadCursor] = useState<string | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [tab, setTab] = useState<AssigneeTab>(recordado.tab);
  const [status, setStatus] = useState<StatusFilter>(recordado.status);
  const [sort, setSort] = useState<SortOption>(recordado.sort);
  // La búsqueda **no** se recuerda a propósito: es una pregunta puntual, no una
  // forma de trabajar. Volver a la bandeja y encontrarla filtrada por un texto
  // que se escribió ayer se lee como una bandeja vacía.
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Lo buscado, junto con las conversaciones cuyos mensajes lo contienen (#13).
  // Los dos cambian a la vez, cuando llegan las coincidencias: así la lista se
  // pide una vez por búsqueda, ya completa, en vez de enseñar primero lo que
  // casa por nombre y crecer medio segundo después.
  //
  // Y, desde #241, con los contactos y las personas que casan por teléfono,
  // correo o nombre de la persona: llegan en la misma vuelta que los mensajes.
  const [searchQuery, setSearchQuery] = useState<{
    term: string;
    matches: string[] | null;
    customers: CustomerMatches | null;
  }>({
    term: '',
    matches: null,
    customers: null,
  });

  useEffect(() => {
    const term = debouncedSearch.trim();

    if (contentSearchTerm(term) === null) {
      setSearchQuery({ term, matches: null, customers: null });

      return;
    }

    let cancelled = false;

    // Cada una por su lado: si una falla, la otra sigue sumando, y el nombre y el
    // número se buscan igual, que es lo que había.
    Promise.all([fetchContentMatches(term).catch(() => null), fetchCustomerMatches(term).catch(() => null)]).then(
      ([matches, customers]) => {
        if (!cancelled) setSearchQuery({ term, matches, customers });
      },
    );

    return () => {
      cancelled = true;
    };
  }, [debouncedSearch]);
  const [label, setLabel] = useState<string | null>(recordado.label);
  const [inboxName, setInboxName] = useState<string | null>(recordado.inboxName);
  const [inboxes, setInboxes] = useState<string[]>([]);

  // El borrador y el modo, uno por conversación (#219): ver `composer-drafts.ts`.
  // Antes eran uno para toda la bandeja, y abrir otra conversación por un aviso
  // dejaba lo escrito para un cliente listo para salir hacia otro.
  const [drafts, setDrafts] = useState<ComposerDrafts>({});
  const draftsRef = useRef(drafts);

  draftsRef.current = drafts;

  const { text: draft, isNote, replyTo } = draftOf(drafts, selectedId);
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const { pending, addPending, failPending, confirmPending, prunePending, expirePending } =
    usePendingMessages();

  // El error está partido en dos a propósito.
  //
  // Antes era uno solo, y lo limpiaba la carga de la lista al salir bien. Con un
  // latido por segundo eso significaría que un «no se pudo enviar» desaparece
  // antes de que nadie lo lea. Ahora el del agente se queda hasta su siguiente
  // acción, y el de sincronización se enciende y se apaga solo.
  const [actionError, setActionError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);


  // La disponibilidad no se lee: se declara.
  //
  // Se podría consultar a Chatwoot al abrir la bandeja, y no se hace porque
  // sería una petición más en cada carga para un dato que casi nunca cambia. El
  // desplegable arranca en «online», que es el valor por defecto de Chatwoot
  // para un agente recién creado, y a partir de ahí refleja lo que uno elija.
  //
  // La consecuencia honesta: si alguien se puso «ausente» ayer desde el panel de
  // Chatwoot, aquí verá «online» hasta que vuelva a elegir. Es un desfase
  // aceptable para un selector, y se cierra el día que haya tiempo real.

  // Quién soy, en Twenty. Llega con el catálogo de agentes y es lo único que
  // hace posible la pestaña «Mías»: el espejo guarda el asignado como relación a
  // `WorkspaceMember`, no como texto. Hasta que llega, «Mías» no enseña nada —
  // ver `MATCHES_NOTHING` en chat-api.
  const [myMemberId, setMyMemberId] = useState<string | null>(null);

  // El menú «⋯» de las filas (#13) y lo que ofrece. Los agentes llegan al montar
  // con el mismo `list-agents` de arriba; las etiquetas se vuelven a pedir la
  // primera vez que se abre su página. «Asignar equipo» salió del menú el
  // 2026-09-26: el dueño quiere fuera la asignación de equipos.
  const [menu, setMenu] = useState<{ conversationId: string; placement: MenuPlacement } | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [labelDefs, setLabelDefs] = useState<LabelDefinition[] | null>(null);
  const catalogsRequestedRef = useRef(false);

  // El catálogo de etiquetas se pide al montar, no al abrir el menú: la lista
  // pinta cada chip en su color. Del catálogo de Twenty, que no toca Chatwoot.
  useEffect(() => {
    void listLabelCatalog()
      .then(setLabelDefs)
      .catch(() => undefined);
  }, []);

  const labelColors = useMemo(
    () => new Map((labelDefs ?? []).map((label) => [label.title, label.color ?? null])),
    [labelDefs],
  );

  const loadCatalogs = useCallback(() => {
    if (catalogsRequestedRef.current) return;

    catalogsRequestedRef.current = true;

    // Un fallo deja la lista vacía y suelta la marca, para que la siguiente vez
    // que se abra el menú se vuelva a intentar en vez de quedarse en «Cargando…».
    listLabelCatalog()
      .then(setLabelDefs)
      .catch(() => {
        catalogsRequestedRef.current = false;
        setLabelDefs([]);
      });
  }, []);

  // Los avisos sin leer de quien mira (#12): cuántos quedan y cuál es el
  // siguiente, en el orden de «Mis avisos». Se piden al saber quién soy, y cada
  // minuto.
  const [notices, setNotices] = useState<NextNotice | null>(null);
  const [openingNotice, setOpeningNotice] = useState(false);

  useEffect(() => {
    if (!myMemberId) return undefined;

    let cancelado = false;
    let temporizador: ReturnType<typeof setTimeout> | undefined;

    const contar = async () => {
      try {
        const leidos = await fetchNextNotice(myMemberId);

        if (!cancelado) setNotices(leidos);
      } catch {
        // Sin avisos que enseñar no es un error de la bandeja.
      }

      if (!cancelado) temporizador = setTimeout(contar, NOTICES_REFRESH_MS);
    };

    void contar();

    return () => {
      cancelado = true;

      if (temporizador) clearTimeout(temporizador);
    };
  }, [myMemberId]);
  const [canned, setCanned] = useState<CannedResponse[]>([]);

  /**
   * Si las acciones salen firmadas por el agente o por el token compartido.
   *
   * Empieza en `undefined` —«todavía no se sabe»— y no en `true`: durante el
   * montaje no hay nada que afirmar, y el aviso solo se pinta ante un `false`
   * explícito. Lo pone `list-agents`, que corre al montar.
   */
  const [signedByMember, setSignedByMember] = useState<boolean | undefined>(undefined);

  // El resumen empieza plegado, y esto se resetea al cambiar de conversación:
  // desplegar uno no puede dejar desplegado el de la siguiente, que es otro
  // texto y de otra longitud.
  const [summaryOpen, setSummaryOpen] = useState(false);

  // El id de metadatos del campo de fichero de los adjuntos de Twenty. Se
  // resuelve una vez al montar: cada instalación tiene el suyo, y `uploadFile`
  // rechaza cualquier otra cosa.
  const [attachmentFileFieldId, setAttachmentFileFieldId] = useState<string | null>(null);

  const selected = useMemo(
    () => conversations.find((entry) => entry.id === selectedId) ?? null,
    [conversations, selectedId],
  );

  // La etapa del cliente en la cabecera del hilo (ui/customer-bridge.ts), cada
  // vez que cambia la persona del hilo. Sin Subscriptions no hay etapa:
  // `fetchCustomerStage` devuelve null y no sale el chip.
  const [customerStage, setCustomerStage] = useState<{ personId: string; stage: string | null } | null>(null);
  const selectedPersonId = selected?.personId ?? null;

  useEffect(() => {
    if (!selectedPersonId) {
      setCustomerStage(null);
      return;
    }

    let alive = true;

    void fetchCustomerStage(selectedPersonId).then((stage) => {
      if (alive) setCustomerStage({ personId: selectedPersonId, stage });
    });

    return () => {
      alive = false;
    };
  }, [selectedPersonId]);

  useEffect(() => {
    setSummaryOpen(false);
  }, [selectedId]);

  /**
   * El separador de «sin leer» (#13), fijado al abrir la conversación.
   *
   * Se toma del primer render con la conversación elegida porque abrirla la
   * marca leída —el efecto de más abajo— y al siguiente latido el contador ya
   * vale cero: calculado en cada render, el separador se vería un segundo y se
   * iría. Chatwoot lo deja cuatro segundos (`markMessagesRead`); aquí se queda
   * mientras la conversación siga abierta, que es mientras sirve, o hasta que el
   * agente contesta: quien responde ya leyó, y «1 mensaje sin leer» encima de su
   * propia respuesta se quedaba mintiendo (#238).
   */
  const [unreadMark, setUnreadMark] = useState<{ id: string; mark: UnreadMark | null } | null>(
    null,
  );

  useEffect(() => {
    if (!selected) {
      setUnreadMark(null);

      return;
    }

    setUnreadMark((current) =>
      current?.id === selected.id ? current : { id: selected.id, mark: unreadMarkOf(selected) },
    );
  }, [selected]);

  const threadUnread = selected && unreadMark?.id === selected.id ? unreadMark.mark : null;

  /**
   * La conversación que el agente acaba de marcar como no leída.
   *
   * Mientras siga elegida, el efecto de marcar leída no la toca. La marca sube el
   * contador, el latido lo trae y, sin esto, la bandeja la volvería a marcar
   * leída al instante, deshaciendo lo que el agente pidió antes de volver a la
   * lista. Se suelta en cuanto se elige otra cosa, para que al reabrirla se
   * marque leída como siempre.
   */
  const keepUnreadRef = useRef<string | null>(null);

  useEffect(() => {
    if (keepUnreadRef.current !== selectedId) keepUnreadRef.current = null;
  }, [selectedId]);

  // Se guarda lo que el agente eligió, no lo que la bandeja tiene en pantalla.
  // La diferencia importa en un caso: `anchorSelected` puede mantener visible una
  // conversación que ya no cumple el filtro, y eso no cambia el filtro elegido.
  useEffect(() => {
    const memoria: InboxMemory = { tab, status, sort, label, inboxName, selectedId };

    writeMemory(memoria);
  }, [tab, status, sort, label, inboxName, selectedId]);

  // Un menú abierto no sobrevive a un cambio de filtro: su fila puede no estar.
  useEffect(() => {
    setMenu(null);
  }, [tab, status, sort, label, inboxName]);

  // El estado vive en refs además de en el state porque los atajos de teclado se
  // registran una vez y no pueden capturar valores viejos, y porque el latido se
  // registra una vez y tiene que leer lo último sin volver a montarse por cada
  // tecla del composer.
  const selectedRef = useRef<Conversation | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const listRef = useRef<Conversation[]>([]);
  const messagesRef = useRef<Message[]>([]);
  const attachmentsRef = useRef<Map<string, Attachment[]>>(new Map());

  selectedRef.current = selected;
  selectedIdRef.current = selectedId;
  listRef.current = conversations;
  messagesRef.current = messages;
  attachmentsRef.current = attachments;

  const { applyPatch, revertPatch, holdOver } = useOptimisticHolds(listRef, setConversations);

  // `endCursor` era estado y estaba en las dependencias de `loadConversations`,
  // que es la propia función que lo escribe: cada página remontaba el efecto del
  // poll y disparaba una carga de más. Como cursor solo lo lee quien pagina, un
  // ref hace el trabajo sin arrastrar el ciclo.
  const endCursorRef = useRef<string | null>(null);

  // Guardas de secuencia, no `AbortController`: `CoreApiClient.query()` no expone
  // `signal`, y el fetch del sandbox va por el puente del host. Abortar ahorraría
  // un ancho de banda que no se puede reclamar; la guarda arregla la corrección,
  // que es lo que estaba roto — una respuesta lenta podía pintar el hilo de una
  // conversación bajo la cabecera de otra.
  const listSeq = useRef(0);
  const threadSeq = useRef(0);

  /** A qué conversación pertenece lo que hay hoy en `messages`. */
  const threadOwnerRef = useRef<string | null>(null);

  const listLoadedRef = useRef(false);
  const listPulseRef = useRef('');
  const threadPulseRef = useRef('');
  const lastFullSyncRef = useRef(0);
  const beatFailuresRef = useRef(0);

  const query = useMemo(
    () => ({
      tab,
      status,
      sort,
      search: searchQuery.term,
      contentMatches: searchQuery.matches,
      customerMatches: searchQuery.customers,
      label,
      inboxName,
      myMemberId,
    }),
    [tab, status, sort, searchQuery, label, inboxName, myMemberId],
  );

  const heartbeat = useHeartbeat();
  const { kick, noteActivity, markActivity } = heartbeat;

  /**
   * Trae la conversación abierta cuando la lista no la incluye.
   *
   * Pasa en los dos casos que dan sentido a recordarla: la última que se miró
   * estaba resuelta y el filtro es «Abiertas», o el aviso apunta a una que está
   * en la página cuatro. En los dos, sin esto, la bandeja abre con el hilo vacío
   * y un «Elegí una conversación» — que es exactamente el fallo que se quería
   * quitar.
   *
   * Se mete en la lista, no en un estado aparte: a partir de ahí `anchorSelected`
   * la mantiene sola en cada relectura, porque ya está en `previous`. Y se marca
   * como fuera del filtro, que es lo que es, para que la fila lo diga.
   *
   * Una sola vez por id: el ref evita que un latido que llega antes de la carga
   * dispare una segunda consulta por lo mismo.
   */
  const rescatadaRef = useRef<string | null>(null);

  useEffect(() => {
    const id = selectedId;

    // `listLoadedRef` y no `conversations.length`: una lista vacía es un
    // resultado legítimo —«Abiertas» sin ninguna abierta— y con la comprobación
    // de longitud el rescate no llegaba a correr precisamente ahí, que es el
    // caso que más falta hace.
    if (!id || selected || !listLoadedRef.current) return;
    if (rescatadaRef.current === id) return;

    rescatadaRef.current = id;

    fetchConversation(id)
      .then((fila) => {
        // Ya no existe: se olvida, en vez de dejar la bandeja intentándolo en
        // cada montaje para siempre.
        if (!fila) {
          setSelectedId(null);

          return;
        }

        setConversations((previous) =>
          previous.some((entry) => entry.id === fila.id) ? previous : [...previous, fila],
        );
        setOutOfFilterId(fila.id);
      })
      .catch(() => {
        // Se suelta la marca: un fallo de red no puede dejar la conversación
        // irrecuperable hasta el siguiente montaje.
        if (rescatadaRef.current === id) rescatadaRef.current = null;
      });
    // `conversations` está en las dependencias aunque no se lea: es lo que hace
    // que el efecto se vuelva a evaluar cuando la carga termina, que es cuando
    // `listLoadedRef` ya vale true.
  }, [selectedId, selected, conversations]);

  // La ficha no se abre sola al volver a la bandeja (#233), en ningún ancho: en
  // tableta y móvil el panel lateral de Twenty ocupa toda la pantalla, tapaba la
  // lista y el hilo, y «Atrás» volvía a la misma ficha. La conversación
  // recordada se abre en el hilo, y la ficha, al elegir: clic en la fila,
  // siguiente/anterior o abrir el siguiente aviso.

  /**
   * Marcar como visto lo que el agente está mirando.
   *
   * Sin esto `unreadCount` **no bajaba nunca** desde Twenty: el contador de la
   * fila se quedaba en «3» para siempre y la ordenación «sin leer primero» dejaba
   * arriba conversaciones leídas hace días. Solo bajaba si alguien abría la
   * conversación en el propio Chatwoot.
   *
   * No pasa por `runOperation` a propósito: aquel enciende `busy` —que apaga los
   * selectores del panel— y pinta la franja de error. Esto no es una acción del
   * agente, es una consecuencia de mirar; ni debe bloquear la interfaz ni debe
   * gritar si falla. Si falla, el contador se queda como estaba y el barrido de
   * `chat-reconcile` lo recogerá.
   *
   * El disparo es `unreadCount > 0`, así que se apaga solo: en cuanto la
   * escritura vuelve por el latido, la condición deja de cumplirse.
   *
   * La marca del ref lleva el contador además del id, y esa es la parte que
   * cuesta ver. El efecto depende de `selected`, que cambia de identidad en
   * **cada latido** porque la lista llega en un array nuevo; sin marca, un
   * latido mientras el POST está en vuelo dispararía un segundo POST. Con el id
   * solo, el contador no volvería a bajar si entran mensajes nuevos con la
   * conversación abierta. Con los dos, se intenta una vez por cada valor del
   * contador: ni repite ni se queda dormido.
   */
  const markingRef = useRef<string | null>(null);

  useEffect(() => {
    const abierta = selected;

    if (!abierta?.chatwootConversationId) return;
    if (keepUnreadRef.current === abierta.id) return;

    const sinLeer = abierta.unreadCount ?? 0;

    if (sinLeer === 0) return;

    const marca = `${abierta.id}:${sinLeer}`;

    if (markingRef.current === marca) return;

    markingRef.current = marca;

    callOperation('mark-read', { conversationId: abierta.chatwootConversationId })
      .then(() => kick())
      .catch(() => {
        // Se suelta la marca para que el siguiente latido pueda reintentar: un
        // fallo de red no puede dejar el contador congelado hasta que el agente
        // cambie de conversación.
        if (markingRef.current === marca) markingRef.current = null;
      });
  }, [selected, kick]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [search]);

  const loadConversations = useCallback(
    async (append = false) => {
      const seq = ++listSeq.current;

      try {
        const result = await fetchConversations({
          ...query,
          after: append ? endCursorRef.current : null,
        });

        if (seq !== listSeq.current) return;

        endCursorRef.current = result.endCursor;
        setHasMore(result.hasNextPage);

        // La lista ya se leyó una vez, aunque haya venido vacía. Distinguir eso
        // de «todavía no ha cargado» es lo que permite rescatar la conversación
        // abierta cuando el filtro no devuelve **ninguna**, que es justo el caso
        // de un aviso que apunta a una conversación resuelta.
        listLoadedRef.current = true;

        if (append) {
          setConversations((previous) => [...previous, ...result.conversations]);
        } else {
          const held = holdOver(result.conversations);
          const anchored = anchorSelected(
            held.rows,
            selectedIdRef.current,
            listRef.current,
          );

          setConversations(anchored.rows);
          setOutOfFilterId(anchored.outOfFilterId);

          // La abierta que salió del filtro se queda en la lista, pero con los
          // datos de cuando cumplía. Sin releerla, la cabecera seguiría diciendo
          // «Abierta» después de que alguien la pusiera en «Pendiente» desde la
          // ficha, que desde #72 se puede. Una consulta más, solo mientras está
          // fuera.
          if (anchored.outOfFilterId) {
            const fueraId = anchored.outOfFilterId;

            fetchConversation(fueraId)
              .then((fresca) => {
                if (!fresca || seq !== listSeq.current) return;

                const [sostenida] = holdOver([fresca]).rows;

                setConversations((previous) =>
                  previous.map((row) => (row.id === fueraId ? sostenida : row)),
                );
              })
              .catch(() => undefined);
          }

          // Cada cambio que no llegó se dice sobre su conversación: el de la
          // abierta, encima de su hilo; el de otra, con su nombre. Antes todos
          // salían encima del hilo abierto, aunque fueran de otra fila (#223).
          for (const id of held.expired) {
            if (id === selectedIdRef.current) {
              setActionError(t('The change did not make it through; check it in Chatwoot.'));
            } else {
              const row = result.conversations.find((entry) => entry.id === id);

              void enqueueSnackbar({
                message: t('The change to {name} did not make it through; check it in Chatwoot.', {
                  name: (row ? conversationName(row) : null) ?? t('No name'),
                }),
                variant: 'error',
              });
            }
          }
        }
      } catch (caught) {
        if (seq !== listSeq.current) return;

        throw caught instanceof Error
          ? caught
          : new Error(t('The inbox could not be read'));
      }
    },
    [query, holdOver],
  );

  const syncAttachments = useCallback(async (rows: Message[], seq: number) => {
    const missing = rows
      .map((message) => message.id)
      .filter((id) => !id.startsWith('pending:') && !attachmentsRef.current.has(id));

    if (missing.length === 0) return;

    const more = await fetchAttachments(missing);

    if (seq !== threadSeq.current) return;

    setAttachments((previous) => {
      const next = new Map(previous);

      for (const [messageId, list] of more) next.set(messageId, list);

      // Podar lo que ya no está en el hilo, para que el mapa no crezca durante
      // todo un turno de trabajo.
      const live = new Set(rows.map((message) => message.id));

      for (const messageId of [...next.keys()]) {
        if (!live.has(messageId)) next.delete(messageId);
      }

      return next;
    });
  }, []);

  /** Carga el hilo desde cero. Solo al cambiar de conversación. */
  const loadThread = useCallback(
    async (conversationId: string) => {
      const seq = ++threadSeq.current;
      const result = await fetchThread(conversationId);

      if (seq !== threadSeq.current || conversationId !== selectedIdRef.current) {
        return;
      }

      threadOwnerRef.current = conversationId;
      setMessages(result.messages);
      setThreadCursor(result.endCursor);
      setHasOlder(result.hasNextPage);
      setAttachments(new Map());
      attachmentsRef.current = new Map();
      prunePending(conversationId, result.messages);
      await syncAttachments(result.messages, seq);
    },
    [prunePending, syncAttachments],
  );

  /** Refresca el hilo **fundiendo**, para no perder las páginas ya cargadas. */
  const refreshThread = useCallback(
    async (conversationId: string) => {
      const seq = ++threadSeq.current;
      const result = await fetchThread(conversationId);

      if (seq !== threadSeq.current || conversationId !== selectedIdRef.current) {
        return;
      }

      const merged = mergeMessages(messagesRef.current, result.messages);

      setMessages(merged.messages);

      // El cursor hacia atrás solo se toca si hubo reemplazo: si la fusión
      // conservó páginas viejas, el cursor bueno sigue siendo el de la más
      // antigua que se cargó, no el de la ventana recién leída.
      if (merged.replaced) {
        setThreadCursor(result.endCursor);
        setHasOlder(result.hasNextPage);
      }

      prunePending(conversationId, merged.messages);
      await syncAttachments(merged.messages, seq);
    },
    [prunePending, syncAttachments],
  );

  const loadOlder = useCallback(async () => {
    const conversationId = selectedIdRef.current;

    if (!conversationId || !threadCursor) return;

    noteActivity();
    setLoadingOlder(true);

    try {
      const result = await fetchThread(conversationId, threadCursor);
      const older = result.messages;

      setMessages((previous) => [...older, ...previous]);
      setThreadCursor(result.endCursor);
      setHasOlder(result.hasNextPage);
      await syncAttachments(older, threadSeq.current);
    } catch (caught) {
      setActionError(
        caught instanceof Error ? caught.message : t('The earlier ones could not be loaded'),
      );
    } finally {
      setLoadingOlder(false);
    }
  }, [threadCursor, noteActivity, syncAttachments]);

  /**
   * El latido: una consulta de agregados, y relectura completa solo si se movió.
   *
   * La comparación es por **igualdad de la tupla, nunca por orden**. Los
   * agregados bajan por caminos legítimos —resolver una conversación la saca
   * del filtro y `totalCount` cae; un mensaje borrado en suave baja el máximo—
   * y cualquier comparación con `>` se perdería esos cambios. (Durante un
   * tiempo bajaban además por un fallo: `mirror-conversation` escribía
   * `lastMessageAt` hacia atrás en cada evento de conversación, #43. Ya no, y
   * la igualdad sigue siendo lo correcto.)
   */
  const beat = useCallback(async () => {
    const startedAt = Date.now();

    try {
      const pulse = await fetchPulse(query, selectedId);

      beatFailuresRef.current = 0;
      setSyncError(null);

      const listKey = JSON.stringify(pulse.list);
      const threadKey = JSON.stringify(pulse.thread);
      const listMoved = listKey !== listPulseRef.current;
      const threadMoved = threadKey !== threadPulseRef.current;
      const due = startedAt - lastFullSyncRef.current > FULL_RESYNC_MS;

      // Los cursores se marcan como vistos **después** de que la relectura salga
      // bien. Marcarlos antes haría que un fallo de red se tragara el cambio: el
      // latido siguiente vería el mismo valor, lo daría por conocido, y el dato
      // no aparecería hasta el barrido de los sesenta segundos.
      if (listMoved || due) {
        await loadConversations();
        lastFullSyncRef.current = startedAt;
      }

      listPulseRef.current = listKey;

      if (selectedId && (threadMoved || due)) {
        // Reemplazo cuando el hilo que hay en pantalla es de otra conversación;
        // fusión cuando es de esta.
        await (threadOwnerRef.current === selectedId
          ? refreshThread(selectedId)
          : loadThread(selectedId));
      }

      threadPulseRef.current = threadKey;

      // Que el servidor se mueva cuenta como actividad: ver `beatDelay`.
      if (listMoved || threadMoved) markActivity();


      expirePending();

      // Aquí se pintaba el sello de sincronía —`14:32:05 · 1s · 210ms`— con toda
      // la maquinaria para no reescribirlo sesenta veces por minuto. Se fue con
      // él: era la sonda de ADR-0001 que se quedó puesta, y decía tres cosas
      // útiles para depurar el latido y ninguna para atender. Lo que sí importa
      // —que el latido lleve rato fallando— ya lo dice la franja roja.
    } catch (caught) {
      beatFailuresRef.current += 1;

      if (beatFailuresRef.current >= BEAT_FAILURES_BEFORE_ERROR) {
        setSyncError(
          caught instanceof Error ? caught.message : t('The inbox could not be read'),
        );
      }
    }
  }, [
    query,
    selectedId,
    loadConversations,
    loadThread,
    refreshThread,
    expirePending,
    markActivity,
  ]);

  // Al cambiar de conversación se limpia lo que hay en pantalla y se invalidan
  // los cursores; el latido, que se remonta con `selectedId`, carga el hilo nuevo
  // en su primer tick. Así hay **un solo sitio** que carga el hilo.
  useEffect(() => {
    threadOwnerRef.current = null;
    threadPulseRef.current = '';
    setMessages([]);
    setAttachments(new Map());
    attachmentsRef.current = new Map();
    setThreadCursor(null);
    setHasOlder(false);
  }, [selectedId]);

  // Y al cambiar de filtro, lo mismo con la lista.
  useEffect(() => {
    listLoadedRef.current = false;
    listPulseRef.current = '';
    lastFullSyncRef.current = 0;
    endCursorRef.current = null;
    setOutOfFilterId(null);
  }, [query]);

  // El bucle del latido; ver `use-heartbeat.ts`.
  useBeatLoop(heartbeat, beat);

  // Catálogos de la cuenta: bandejas y respuestas rápidas. Se piden una vez al
  // montar y no se refrescan solos: cambian cuando alguien los edita, que es
  // raro comparado con el ritmo del chat. Las macros ya no se piden: el composer
  // dejó de ofrecerlas el 2026-09-26 (sus funciones siguen, para la IA y los
  // workflows).
  //
  // Las respuestas rápidas van por su cuenta (#238): esperaban a la más lenta de
  // las peticiones, y el menú tardaba más de un segundo en tenerlas.
  useEffect(() => {
    void listCannedResponses()
      .then(setCanned)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const load = async () => {
      const [loadedAgents, loadedInboxes] = await Promise.all([
        // Solo por quién soy y por la firma: los dos datos viajan en la
        // respuesta de `list-agents`.
        listAgents(),
        // Del espejo, no de Chatwoot: el filtro compara contra `inboxName` de
        // `chatConversation`, así que la lista tiene que salir de la misma
        // fuente. `chat-reconcile` la mantiene al día cada quince minutos.
        listInboxNames(),
      ]);

      setMyMemberId(loadedAgents.myMemberId);
      setAgents(loadedAgents.agents);
      setSignedByMember(loadedAgents.signedByMember);
      setInboxes(loadedInboxes);
    };

    load();
  }, []);

  useEffect(() => {
    let cancelled = false;

    resolveAttachmentFileFieldId().then((id) => {
      if (!cancelled) setAttachmentFileFieldId(id);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Devuelve si la operación salió adelante.
   *
   * Casi todos los llamantes lo ignoran —les basta con el parche optimista y la
   * franja de error—, pero aplicar una etiqueta propuesta necesita saberlo: solo
   * se retira de las propuestas lo que de verdad llegó a Chatwoot.
   */
  const runOperationOn = useCallback(
    async (
      conversation: Conversation | null,
      path: string,
      body: Record<string, unknown>,
      patch?: Partial<Conversation>,
    ): Promise<boolean> => {
      if (!conversation?.chatwootConversationId) return false;

      noteActivity();
      setActionError(null);
      setBusy(true);

      const id = conversation.id;

      if (patch) applyPatch(id, patch);

      try {
        const result = await callOperation(path, {
          conversationId: conversation.chatwootConversationId,
          ...body,
        });

        if (result.ok === false) {
          if (patch) revertPatch(id);

          const reason = sayOperationError(result, t('The operation failed'));

          // Desde el menú de otra fila, el error va con su nombre y no encima del
          // hilo abierto, que es de otra conversación (#223).
          if (id === selectedIdRef.current) {
            setActionError(reason);
          } else {
            void enqueueSnackbar({
              message: t('It could not be done in {name}: {reason}', { name: conversationName(conversation) ?? t('No name'), reason }),
              variant: 'error',
            });
          }

          return false;
        }

        // Adelanta el latido en vez de esperar 1200 ms a ciegas.
        kick();

        return true;
      } finally {
        setBusy(false);
      }
    },
    [applyPatch, revertPatch, kick, noteActivity],
  );

  /** Lo mismo sobre la conversación abierta, que es lo que usan la cabecera y el composer. */
  const runOperation = useCallback(
    (path: string, body: Record<string, unknown>, patch?: Partial<Conversation>) =>
      runOperationOn(selectedRef.current, path, body, patch),
    [runOperationOn],
  );

  /**
   * «Marcar como no leída» (#13). Como en Chatwoot, marca y vuelve a la lista
   * (`markAsUnread` → `redirectToConversationList`): quedarse en el hilo sería
   * seguir leyendo la conversación que el agente quiere encontrar sin leer.
   */
  const markUnread = useCallback(async () => {
    const conversation = selectedRef.current;

    if (!conversation) return;

    keepUnreadRef.current = conversation.id;

    const ok = await runOperation('mark-unread', {});

    if (!ok) {
      keepUnreadRef.current = null;

      return;
    }

    setSelectedId((current) => (current === conversation.id ? null : current));
  }, [runOperation]);

  /**
   * Lo que hace cada entrada del menú de la fila (#13), sobre **esa** fila, que
   * no tiene por qué ser la abierta.
   *
   * Cada una lleva su parche optimista, como la cabecera, y un aviso al acabar:
   * la fila puede irse de la lista en el siguiente latido —resolver desde
   * «Abiertas»— y sin el aviso no quedaría constancia de que salió bien.
   */
  const rowAction = useCallback(
    async (conversation: Conversation, action: RowAction) => {
      noteActivity();

      const avisar = (message: string) => void enqueueSnackbar({ message, variant: 'success' });

      switch (action.kind) {
        case 'mark-read':
          if (await runOperationOn(conversation, 'mark-read', {}, { unreadCount: 0 })) {
            avisar(t('Marked as read'));
          }

          return;

        case 'mark-unread':
          // La abierta pasa por el mismo camino que el botón de la cabecera: si
          // no, el efecto de marcar leída la volvería a marcar al instante.
          if (conversation.id === selectedIdRef.current) {
            await markUnread();
          } else if (await runOperationOn(conversation, 'mark-unread', {})) {
            avisar(t('Marked as unread'));
          }

          return;

        case 'status': {
          const hechas = { resolved: t('Resolved'), open: t('Reopened'), pending: t('Marked as pending') };

          if (
            await runOperationOn(
              conversation,
              'toggle-status',
              { status: action.status },
              // El parche va como lo guarda el espejo; la operación, como lo pide Chatwoot.
              { status: mirrorStatusOf(action.status), snoozedUntil: null },
            )
          ) {
            avisar(hechas[action.status]);
          }

          return;
        }

        case 'snooze': {
          const ahora = new Date();
          const hasta = action.preset === null ? null : snoozeUntil(action.preset, ahora);

          if (
            await runOperationOn(
              conversation,
              'toggle-status',
              { status: 'snoozed', ...(hasta ? { snoozedUntil: hasta.toISOString() } : {}) },
              { status: 'SNOOZED', snoozedUntil: hasta?.toISOString() ?? null },
            )
          ) {
            avisar(
              hasta
                ? t('Snoozed until {when}', { when: whenLabel(hasta, ahora) })
                : t('Snoozed until they reply'),
            );
          }

          return;
        }

        case 'priority':
          if (
            await runOperationOn(
              conversation,
              'set-priority',
              { priority: action.priority },
              { priority: mirrorPriority(action.priority) },
            )
          ) {
            avisar(action.priority === null ? t('No priority') : t('Priority changed'));
          }

          return;

        case 'labels':
          // Sin aviso: la marca de la etiqueta en el menú ya lo dice.
          await runOperationOn(conversation, 'set-labels', { labels: action.labels }, { labels: action.labels });

          return;

        case 'agent':
          if (
            await runOperationOn(
              conversation,
              'assign',
              { assigneeId: action.agent?.id ?? null },
              { assigneeName: action.agent?.name ?? null, assigneeMemberId: action.agent?.memberId ?? null },
            )
          ) {
            avisar(
              action.agent
                ? t('Assigned to {name}', { name: action.agent.memberName?.trim() || action.agent.name })
                : t('No agent'),
            );
          }

          return;

        case 'copy-number':
          try {
            await copyToClipboard(String(conversation.displayId ?? ''));
            avisar(t('Copied #{number}', { number: conversation.displayId ?? '?' }));
          } catch {
            void enqueueSnackbar({ message: t('It could not be copied to the clipboard'), variant: 'error' });
          }

          return;

        case 'open-record':
          openConversationPanel(conversation);

          return;
      }
    },
    [markUnread, noteActivity, runOperationOn],
  );

  // LAS PLANTILLAS Y LA VENTANA DE LA CONVERSACIÓN ABIERTA
  //
  // Las plantillas se piden por bandeja la primera vez que hacen falta —al abrir
  // una conversación de WhatsApp de esa bandeja— y quedan en memoria el resto del
  // turno, como las respuestas rápidas. Una que se sincronice después aparece al
  // volver a entrar a la bandeja.
  const [templatesByInbox, setTemplatesByInbox] = useState<Map<string, WhatsappTemplate[]>>(
    new Map(),
  );
  const templatesLoadingRef = useRef<Set<string>>(new Set());
  const selectedInboxId = selected?.chatInboxId ?? null;
  const selectedIsWhatsapp = selected ? channelOf(selected) === 'WHATSAPP' : false;

  useEffect(() => {
    const inboxId = selectedInboxId;

    if (!inboxId || !selectedIsWhatsapp) return;
    if (templatesByInbox.has(inboxId) || templatesLoadingRef.current.has(inboxId)) return;

    templatesLoadingRef.current.add(inboxId);

    listTemplates(inboxId)
      .then((rows) => setTemplatesByInbox((previous) => new Map(previous).set(inboxId, rows)))
      // Sin plantillas el composer lo dice y remite a sincronizarlas; un fallo de
      // red se reintenta al abrir otra conversación de esa bandeja.
      .catch(() => undefined)
      .finally(() => templatesLoadingRef.current.delete(inboxId));
  }, [selectedInboxId, selectedIsWhatsapp, templatesByInbox]);

  const selectedTemplates = useMemo(
    () =>
      selectedInboxId && selectedIsWhatsapp ? (templatesByInbox.get(selectedInboxId) ?? []) : [],
    [selectedInboxId, selectedIsWhatsapp, templatesByInbox],
  );

  // La ventana, con el hilo **solo si es el de esta conversación**: al cambiar
  // de una a otra, `messages` se vacía antes de que llegue el nuevo, y un hilo
  // vacío leído como «el cliente no escribió nunca» la cerraría medio segundo.
  const [clock, setClock] = useState(() => Date.now());
  const threadIsSelected = selectedId !== null && threadOwnerRef.current === selectedId;

  const replyWindow = useMemo(
    () =>
      selected
        ? replyWindowOf(
            selected,
            threadIsSelected ? messages : null,
            hasOlder,
            Math.max(clock, Date.now()),
          )
        : null,
    [selected, threadIsSelected, messages, hasOlder, clock],
  );

  const replyWindowRef = useRef<ReplyWindow | null>(null);

  replyWindowRef.current = replyWindow;

  // Un solo temporizador, al minuto en que la ventana caduca. Sin él, una
  // conversación abierta en pantalla seguiría ofreciendo texto libre hasta el
  // siguiente evento, que en una conversación quieta no llega nunca.
  const closesAt = replyWindow && !replyWindow.closed ? replyWindow.closesAt : null;

  useEffect(() => {
    if (closesAt === null) return;

    const timer = setTimeout(
      () => setClock(Date.now()),
      Math.max(0, closesAt - Date.now()) + 1000,
    );

    return () => clearTimeout(timer);
  }, [closesAt]);

  /**
   * Manda algo al hilo con su burbuja optimista.
   *
   * La burbuja ocupa su sitio en el acto y se casa con el eco por el id que
   * devuelve Chatwoot. Si la operación falla, se va; o se queda «sin confirmar»
   * cuando la petición ni contestó y así se pidió, porque no se sabe si salió y
   * quitarla invitaría a repetirla. Lo usan el texto y las plantillas, que solo
   * difieren en qué operación llaman y en qué hacen al fallar.
   */
  const sendWithGhost = useCallback(
    async (
      conversation: Conversation,
      content: string,
      isPrivate: boolean,
      call: () => ReturnType<typeof callOperation>,
      keepIfUnanswered = false,
      inReplyToId: number | null = null,
    ): ReturnType<typeof callOperation> => {
      noteActivity();
      setActionError(null);

      const key = addPending(conversation.id, content, isPrivate, inReplyToId);

      setSending(true);

      try {
        const result = await call();

        if (result.ok === false) {
          failPending(key, keepIfUnanswered && result.transport === true);

          const error = sayOperationError(result, t('It could not be sent'));

          // El error se pinta encima del hilo abierto, que puede ser ya otro: sin
          // el nombre, el agente leería que falló lo que tiene delante (#219).
          setActionError(
            selectedRef.current?.id === conversation.id
              ? error
              : t('It could not be sent to {name}: {error}', {
                  name: conversation.contactName || conversation.title || t('another conversation'),
                  error,
                }),
          );

          return result;
        }

        // El POST devuelve el mensaje creado con su id, y ese id es la clave con la
        // que el espejo desduplica: el cotejo con el eco es exacto, no heurístico.
        const created = (result.data as { id?: unknown } | undefined)?.id;

        confirmPending(key, typeof created === 'number' ? created : null);
        kick();

        return result;
      } finally {
        setSending(false);
      }
    },
    [kick, noteActivity, addPending, failPending, confirmPending],
  );

  const send = useCallback(async () => {
    const conversation = selectedRef.current;

    if (!conversation?.chatwootConversationId) return;

    // Lo escrito **en esta conversación**, con su modo y su cita: el borrador es suyo.
    const written = draftOf(draftsRef.current, conversation.id);
    const { isNote } = written;
    const inReplyTo = written.replyTo?.chatwootMessageId ?? null;
    const content = written.text.trim();

    if (content === '') return;

    // Segunda línea de defensa: el composer ya apaga el envío con la ventana
    // cerrada, pero un clic a destiempo no debería poder mandar un texto que el
    // proveedor va a rechazar.
    if (!isNote && replyWindowRef.current?.closed) {
      setActionError(
        t('The reply window is closed: free text would not reach them. Pick an approved template with the button next to Send.'),
      );

      return;
    }

    // El draft se limpia **ya**, no después del await: la burbuja optimista ocupa
    // su sitio en el acto, y dejar además el texto en el composer lo pondría dos
    // veces en pantalla.
    setDrafts((current) => sent(current, conversation.id));
    // Quien contesta ya leyó: el separador de «sin leer» sobra (#238).
    if (!isNote) setUnreadMark((current) => (current?.id === conversation.id ? { id: conversation.id, mark: null } : current));

    const result = await sendWithGhost(
      conversation,
      content,
      isNote,
      () =>
        callOperation(isNote ? 'add-private-note' : 'send-message', {
          conversationId: conversation.chatwootConversationId,
          ...(isNote ? { note: content } : { content }),
          // La cita viaja en los dos: una nota interna también puede citar (#293).
          ...(inReplyTo !== null ? { inReplyTo } : {}),
        }),
      // Un texto que se queda sin respuesta, como una plantilla: «sin
      // confirmar» y no de vuelta al borrador (#342). La nota es interna:
      // repetirla no le llega a nadie, y se devuelve como siempre.
      !isNote,
      inReplyTo,
    );

    if (result.ok !== false) return;

    // La petición ni contestó (el servidor se reinició a media petición, se
    // cortó la red): el mensaje puede haber salido. Devolverlo al borrador
    // invitaba a reenviarlo y el cliente lo recibía dos veces (#342). Se queda
    // en el hilo como «sin confirmar», con su texto a la vista, y el eco del
    // espejo lo casa si salió.
    if (!isNote && result.transport === true) {
      setActionError(t('It may have gone out: check the thread before sending it again'));
      return;
    }

    // No se envió nada: se devuelve el texto **literal**, con sus saltos de
    // línea y su modo, a **su** conversación, para poder reintentar sin
    // reescribir. Aunque el agente esté ya en otra: antes volvía al composer de
    // la que estuviera abierta, y una nota podía volver como respuesta (#219).
    // Se respeta lo que haya empezado a escribir allí mientras tanto.
    setDrafts((current) => restored(current, conversation.id, written));

    // Chatwoot dijo que la ventana está cerrada y el espejo todavía no lo sabía:
    // el composer pasa a plantillas ya, sin esperar al latido que traerá lo que
    // el servidor acaba de apuntar.
    if (result.code === WINDOW_CLOSED_CODE) applyPatch(conversation.id, { canReply: false });
  }, [sendWithGhost, applyPatch]);

  /** Una plantilla con sus valores por nombre. Devuelve si salió, para que el composer suelte el formulario. */
  const sendTemplate = useCallback(
    async (template: WhatsappTemplate, values: Record<string, string>): Promise<boolean> => {
      const conversation = selectedRef.current;

      if (!conversation?.chatwootConversationId) return false;

      const content = renderTemplate(
        template,
        template.variableNames.map((name) => values[name] ?? ''),
      );

      // Con la burbuja «sin confirmar» si la petición no contesta: una plantilla
      // la cobra el proveedor, y reenviarla porque la burbuja desapareció la
      // cobraría dos veces.
      const result = await sendWithGhost(
        conversation,
        content,
        false,
        () =>
          callOperation('send-template', {
            conversationId: conversation.chatwootConversationId,
            templateId: template.id,
            values,
          }),
        true,
      );

      return result.ok !== false;
    },
    [sendWithGhost],
  );

  /**
   * Sube la grabación y la deja como adjunto de la conversación, igual que un
   * fichero soltado en su pestaña «Adjuntos» (2026-09-26).
   *
   * No manda nada a Chatwoot directamente: crear el adjunto dispara
   * `chat-send-attachments`, la misma vía que un fichero soltado a mano, así que
   * hay una sola salida para las dos formas de adjuntar. Si no llega al cliente,
   * quien la grabó recibe un aviso en «Mis avisos».
   */
  const sendVoiceNote = useCallback(
    // La de la conversación **donde se grabó**, que llega del composer, y no la
    // abierta al terminar: parar la grabación y abrir otra antes de que el host
    // entregue el audio la mandaba a la otra (#219).
    async (blob: Blob, extension: string, conversationId: string) => {
      if (!attachmentFileFieldId) return;

      noteActivity();
      setActionError(null);

      // El prefijo no es decorativo: es lo que el envío mira para marcar el
      // adjunto como nota de voz en Chatwoot. Va documentado en `attachments.ts`.
      const fileName = `nota-de-voz-${Date.now()}.${extension}`;

      const uploaded = await uploadFile(blob, {
        fieldMetadataId: attachmentFileFieldId,
        fileName,
      });

      if (uploaded.status !== 'uploaded') {
        setActionError(t('The voice note could not be uploaded.'));

        return;
      }

      try {
        await createConversationAttachment(conversationId, { fileId: uploaded.file.fileId, label: fileName });
      } catch (caught) {
        setActionError(caught instanceof Error ? caught.message : t('The voice note could not be queued'));

        return;
      }

      kick();
    },
    [attachmentFileFieldId, kick, noteActivity],
  );

  /**
   * El clip del composer, y arrastrar un fichero sobre él: abre la pestaña
   * «Adjuntos» de la conversación en el panel lateral, donde la zona de soltar y
   * el selector de ficheros son los nativos.
   *
   * No hay otra forma de adjuntar desde aquí: dentro del sandbox, un
   * `<input type="file">` llega con el nombre y el tamaño pero sin el contenido
   * (`serializeFileList`, comprobado en Twenty 2.39.1), y al soltar llegan solo
   * coordenadas; `uploadFile` pide ese contenido. Soltar el fichero en «Adjuntos»
   * es lo que lo envía.
   *
   * El UUID de la pestaña se resuelve una vez por bandeja; si no se encuentra,
   * se abre la ficha igual y se dice dónde soltarlo.
   */
  const attachTabRef = useRef<string | null>(null);

  const openAttach = useCallback(async () => {
    const conversation = selectedRef.current;

    if (!conversation) return;

    noteActivity();
    attachTabRef.current ??= await resolveConversationTabId(CONV_TAB_ATTACH);

    if (!attachTabRef.current) {
      enqueueSnackbar({
        message: t('Open the conversation’s «Attachments» tab and drop the file there.'),
        variant: 'info',
        dedupeKey: 'chat-attach',
      });
    }

    void openSidePanelPage({
      page: SidePanelPages.ViewRecord,
      objectNameSingular: 'chatConversation',
      recordId: conversation.id,
      ...(attachTabRef.current ? { tab: attachTabRef.current } : {}),
    }).catch(() => undefined);
  }, [noteActivity]);

  /**
   * «Siguiente aviso» (#12): abre la conversación del primero de «Mis avisos» y
   * lo marca como leído, sin salir de la bandeja. Si la conversación no está en
   * la lista, la trae el rescate de `selectedId`, igual que al entrar desde un
   * aviso.
   */
  const openNextNotice = useCallback(async () => {
    if (!myMemberId || openingNotice) return;

    noteActivity();
    setOpeningNotice(true);

    try {
      // Se vuelve a pedir: el que se pintaba puede tener un minuto.
      const actual = await fetchNextNotice(myMemberId);

      if (actual.next) {
        await markNotificationRead(actual.next.id).catch(() => undefined);
        setSelectedId(actual.next.conversationId);
        openConversationPanel({ id: actual.next.conversationId });
      }

      setNotices(await fetchNextNotice(myMemberId));
    } catch {
      setActionError(t('The next notice could not be opened.'));
    } finally {
      setOpeningNotice(false);
    }
  }, [myMemberId, openingNotice, noteActivity]);

  /**
   * El hilo que se pinta: lo del espejo más las burbujas que aún no han vuelto.
   *
   * Los fantasmas van siempre al final y se **filtran** en cuanto aparece su fila
   * real; nunca se «sustituyen». Así `loadThread` puede seguir reemplazando el
   * array entero sin tener que reconciliar nada.
   */
  const threadMessages = useMemo(() => {
    const mine = pending.filter((entry) => entry.conversationId === selectedId);

    if (mine.length === 0) return messages;

    const ghosts = unechoed(mine, messages).map(ghostOf);

    return ghosts.length === 0 ? messages : [...messages, ...ghosts];
  }, [messages, pending, selectedId]);

  /**
   * La última línea de cada fila.
   *
   * El texto lo trae el propio espejo en `lastMessagePreview`, así que la lista
   * no paga ni una consulta más — antes este mapa solo tenía **una** entrada, la
   * de la conversación abierta, y las otras veintinueve filas salían en blanco.
   *
   * Sigue habiendo una excepción, y es la conversación abierta: ahí se prefiere
   * lo que hay en el hilo, incluidas las burbujas optimistas. Es el único sitio
   * donde el cliente sabe algo que el espejo todavía no, y son los milisegundos
   * en que el agente acaba de pulsar «enviar» y mira su propia fila.
   */
  const previews = useMemo(() => {
    const map = new Map<string, Preview>();

    for (const entry of conversations) {
      if (entry.lastMessagePreview) {
        map.set(entry.id, {
          text: entry.lastMessagePreview,
          isOutgoing: entry.lastMessageIsOutgoing === true,
        });
      }
    }

    // El texto y el «Equipo:» salen **de la misma fuente**, siempre. Si el texto
    // viniera del hilo y la dirección del espejo, la fila podría enseñar un
    // mensaje recién enviado sin el prefijo —o al revés— durante el segundo que
    // tarda el eco. Un prefijo que miente sobre quién habló último es peor que
    // no tenerlo: es justo el dato por el que se mira.
    //
    // Sin las líneas de actividad (#238), con el mismo criterio que el espejo
    // (`previewOf`): «X cambió la prioridad» no es algo que nadie haya dicho, y
    // la fila abierta dejaba de enseñar lo último del cliente.
    const last = [...threadMessages].reverse().find((message) => !isActivity(message));

    if (selected && last) {
      map.set(selected.id, {
        text: previewText(last),
        isOutgoing: isOutgoing(last),
      });
    }

    return map;
  }, [conversations, selected, threadMessages]);

  // Se compone una vez y se usa en las dos ramas de la cabecera: el aviso habla
  // de quién firma, no de la conversación abierta, así que también tiene que
  // verse con la bandeja recién abierta y nada seleccionado.
  const signWarning =
    signedByMember === false ? (
      // El `title` va en el envoltorio porque `Tag` no acepta uno, y el aviso
      // necesita explicarse: quien lo lee no puede arreglarlo desde aquí.
      <span
        title={t(
          'You could not be signed in with your own Chatwoot user: whatever you do here goes out as «Twenty Chat». A workspace administrator fixes it.',
        )}
      >
        <Tag color="red" variant="outline" preventShrink>{t('not signed by you')}</Tag>
      </span>
    ) : null;

  // `data-view` dice qué mira el agente: la lista, o el hilo de la conversación
  // abierta. Solo cambia algo por debajo de 640 px de columna, donde no caben
  // las dos; por encima, las dos se ven igual.
  return (
    <Shell data-chat-inbox="" data-view={selected ? 'thread' : 'list'}>
      <FlushWidgetFrame />
      <Sidebar>
        <SidebarHead>
          {/*
            Sin título «Bandeja» encima: la cabecera de la página de Twenty ya
            lo pone, con su icono, y el número que lo acompañaba contaba las
            filas cargadas, no las conversaciones —con paginación mentía—.

            Y sin selector de disponibilidad: ocupaba la primera línea de la
            columna, que es la más cara de la bandeja, para algo que se toca dos
            veces al día. La operación `set-availability` sigue existiendo por si
            vuelve a hacer falta, y la disponibilidad se cambia donde Chatwoot la
            pone, en su propio panel.
          */}
          <SearchBox
            value={search}
            placeholder={t('Search name, number or message…')}
            onChange={(event) => {
              noteActivity();
              setSearch(event.target.value);
            }}
          />

          <FilterRow>
            {(['all', 'mine', 'unassigned'] as const).map((value) => (
              <TabChip
                key={value}
                $active={tab === value}
                onClick={() => {
                  noteActivity();
                  setTab(value);
                }}
                {...pressable(
                  () => {
                    noteActivity();
                    setTab(value);
                  },
                  { pressed: tab === value },
                )}
              >
                {t(TAB_LABELS[value])}
              </TabChip>
            ))}
          </FilterRow>

          {notices && notices.total > 0 ? (
            <NoticeChip
              title={t('Opens the conversation of the most recent notice in «My notices» and marks it as read')}
              $busy={openingNotice}
              onClick={() => void openNextNotice()}
              {...pressable(() => void openNextNotice())}
            >
              {noticesLabel(notices.total)}
            </NoticeChip>
          ) : null}

          <FilterRow>
            <Dropdown
              value={status}
              onChange={(event) => {
                noteActivity();
                setStatus(event.target.value as StatusFilter);
              }}
            >
              {STATUS_TABS.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {t(entry.label)}
                </option>
              ))}
            </Dropdown>

            <Dropdown
              value={sort}
              onChange={(event) => {
                noteActivity();
                setSort(event.target.value as SortOption);
              }}
            >
              {Object.entries(SORT_LABELS).map(([value, text]) => (
                <option key={value} value={value}>
                  {t(text)}
                </option>
              ))}
            </Dropdown>
          </FilterRow>

          {/* Solo cuando hay más de una: un desplegable con una única opción no
              decide nada, y es la misma regla con la que la fila esconde el
              nombre de la bandeja. */}
          {inboxes.length > 1 ? (
            <FilterRow>
              <Dropdown
                value={inboxName ?? ''}
                onChange={(event) => {
                  noteActivity();
                  setInboxName(event.target.value || null);
                }}
              >
                <option value="">{t('All inboxes')}</option>
                {inboxes.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Dropdown>
            </FilterRow>
          ) : null}

          {label ? (
            <LabelChip
              onClick={() => {
                noteActivity();
                setLabel(null);
              }}
            >
              etiqueta: {label} ✕
            </LabelChip>
          ) : null}
        </SidebarHead>

        <Scroller onScroll={noteActivity}>
          <ChatConversationList
            conversations={conversations}
            selectedId={selectedId}
            previews={previews}
            tab={tab}
            // Con una sola bandeja su nombre es una constante en toda la lista:
            // no ayuda a elegir y gasta sitio en la línea que sí decide.
            showInbox={inboxes.length > 1}
            labelColors={labelColors}
            outOfFilterId={outOfFilterId}
            menuOpenId={menu?.conversationId ?? null}
            onMenuToggle={(open) => {
              noteActivity();
              setMenu(open);
            }}
            renderMenu={(conversation) => (
              <ChatRowMenu
                conversation={conversation}
                placement={menu?.placement ?? { kind: 'inline', up: false }}
                agents={agents}
                myMemberId={myMemberId}
                labels={labelDefs}
                onNeedCatalogs={loadCatalogs}
                onAction={(action) => void rowAction(conversation, action)}
                onClose={() => setMenu(null)}
              />
            )}
            onSelect={(conversation) => {
              noteActivity();
              setSelectedId(conversation.id);
              // Nada que vaciar: cada conversación guarda su borrador (#219).
              // Antes se vaciaba aquí, y volver a pulsar la fila abierta borraba
              // lo escrito. El panel se abre también en ese caso: es la forma
              // de recuperarlo si el agente lo cerró.
              openConversationPanel(conversation);
            }}
            // Clic en una etiqueta de la fila = filtrar por ella. Es el único
            // camino que pone `label`, y sin él el chip de arriba no aparecía
            // nunca y la rama `containsIlike` del filtro era inalcanzable.
            onLabelClick={(title) => {
              noteActivity();
              setLabel((current) => (current === title ? null : title));
            }}
            onLoadMore={async () => {
              noteActivity();
              setLoadingMore(true);

              try {
                await loadConversations(true);
              } catch (caught) {
                // `loadConversations` lanza en vez de pintar la franja, porque su
                // llamante habitual es el latido, que cuenta fallos antes de
                // encender nada. Aquí hay una persona esperando, así que se dice.
                setActionError(
                  caught instanceof Error ? caught.message : t('No more could be loaded'),
                );
              } finally {
                setLoadingMore(false);
              }
            }}
            hasMore={hasMore}
            loadingMore={loadingMore}
          />
        </Scroller>
      </Sidebar>

      <Main>
        {/*
          LA CABECERA ES DONDE VIVE EL OJO DEL AGENTE MIENTRAS LEE EL HILO

          Antes llevaba `nombre · #id · canal · estado` y, a la derecha, el sello
          de sincronía del latido —`14:32:05 · 1s · 210ms`—, que era la sonda de
          ADR-0001 que se quedó puesta: tres datos útiles para depurar el latido
          y ninguno para atender. Cuando algo va mal ya está la franja roja.

          En su lugar va lo que decide qué hacer con esta conversación: quién es
          —con acceso a su ficha—, desde cuándo espera, si el SLA aprieta, hasta
          cuándo está pospuesta, y el botón de resolver.
        */}
        <ThreadHead>
          {selected ? (
            <BackToList>
              <Button
                startIcon={<IconChevronLeft />}
                variant="ghost"
                size="sm"
                aria-label={t('Back to the list')}
                onClick={() => setSelectedId(null)}
              />
            </BackToList>
          ) : null}

          {/* El canal a la izquierda del nombre, con el mismo cuadro tintado
              que la tarjeta de la lista. Antes iba como texto dentro del botón
              de copiar —«#6 · WhatsApp · WhatsApp Twilio»—, que mezclaba tres
              datos en un control cuyo trabajo es copiar uno. */}
          {selected ? (
            <ChannelAvatar
              channel={channelOf(selected)}
              title={contextLabel(channelOf(selected), selected.inboxName, inboxes.length > 1)}
            />
          ) : null}

          <strong>{selected?.contactName ?? t('Pick a conversation')}</strong>

          {(() => {
            const stage = selected && customerStage?.personId === selected.personId ? customerStage.stage : null;
            const color = stageColor(stage);

            return stage && color ? (
              // Hasta 320 px, no 420 (#238): con la ficha abierta al lado la columna
              // del hilo vive en unos 420, y la etapa solo se veía con el panel
              // cerrado.
              <Sacrificable $bajo={320}>
                <Tag color={color} variant="solid" preventShrink>{t(CUSTOMER_STAGE_LABELS[stage])}</Tag>
              </Sacrificable>
            ) : null;
          })()}

          {selected ? (
            <>
              <Status
                color={(STATUS_COLORS[selected.status ?? 'OPEN'] ?? 'gray') as never}>{statusLabel(selected.status ?? 'OPEN')}</Status>

              {slaAtRisk(selected.slaState, selected.status) ? (
                <Status
                  color={(SLA_COLORS[selected.slaState as string] ?? 'orange') as never}>{slaLabel(selected.slaState) ?? 'SLA'}</Status>
              ) : null}

              {waitingIsNotable(selected.waitingSince) ? (
                <Sacrificable $bajo={640}>
                  <HeadMeta>{t('waiting {duration}', { duration: durationLabel(selected.waitingSince) })}</HeadMeta>
                </Sacrificable>
              ) : null}

              {selected.snoozedUntil ? (
                <Sacrificable $bajo={640}>
                  <HeadMeta>pospuesta hasta {shortTime(selected.snoozedUntil)}</HeadMeta>
                </Sacrificable>
              ) : null}

              <Spacer />

              {signWarning}

              <Button
                startIcon={<IconCheck />}
                variant="solid"
                color="accent"
                size="sm"
                disabled={busy || selected.status === 'RESOLVED'}
                onClick={() =>
                  runOperation('toggle-status', { status: 'resolved' }, { status: 'RESOLVED' })
                }>{selected.status === 'RESOLVED' ? t('Resolved') : t('Resolve')}</Button>
            </>
          ) : (
            <>
              <Spacer />
              {signWarning}
            </>
          )}
        </ThreadHead>

        {/* El error del agente manda sobre el de sincronización: si acaba de
            fallarle un envío, eso es lo que tiene que leer. Se descarta al
            tocarlo, porque ningún latido lo va a borrar por él. */}
        {actionError ?? syncError ? (
          <ErrorRow>
            <Callout
              variant="error"
              title={(actionError ?? syncError) as string}
              description=""
              isClosable
              onClose={() => setActionError(null)}
            />
          </ErrorRow>
        ) : null}

        {selected?.aiSummary ? (
          <SummaryStrip
            onClick={() => setSummaryOpen((open) => !open)}
            title={summaryOpen ? t('Collapse the summary') : t('See the whole summary')}
          >
            <IconSparkles size={ICON_SIZE.sm} />
            <SummaryText $open={summaryOpen}>{selected.aiSummary}</SummaryText>
            <Muted>{summaryOpen ? t('Collapse') : t('See')}</Muted>
          </SummaryStrip>
        ) : null}

        {/* El hilo trae su propio contenedor de scroll y no va envuelto en
            `Scroller`. Tiene que ser así: el anclaje abajo lo da
            `flex-direction: column-reverse` sobre **el elemento que scrollea**,
            y con un envoltorio en medio el contenedor tendría un solo hijo y no
            anclaría nada. Ver el comentario de `ThreadScroller`. */}
        {selected ? (
          <ChatThread
            messages={threadMessages}
            attachments={attachments}
            hasOlder={hasOlder}
            loadingOlder={loadingOlder}
            onLoadOlder={loadOlder}
            onScroll={noteActivity}
            unread={threadUnread}
            // Citar deja la cita en el borrador de **esta** conversación (#293).
            // En una que ya no se puede cambiar no se ofrece: no se podría enviar.
            onReply={
              canChange(selected)
                ? (message) => setDrafts((current) => withReplyTo(current, selected.id, quoteOf(message)))
                : undefined
            }
          />
        ) : (
          <Scroller onScroll={noteActivity}>
            <Placeholder>{t('Pick a conversation on the left.')}</Placeholder>
          </Scroller>
        )}

        {selected ? (
          <ChatComposer
            conversation={selected}
            draft={draft}
            isNote={isNote}
            sending={sending}
            cannedResponses={canned}
            templates={selectedTemplates}
            replyWindow={replyWindow ?? replyWindowOf(selected, null, false, Date.now())}
            onSendTemplate={sendTemplate}
            onDraft={(value) => {
              noteActivity();
              setDrafts((current) => withText(current, selected.id, value));
            }}
            onNoteToggle={(value) => setDrafts((current) => withNote(current, selected.id, value))}
            onSend={send}
            // Los valores que se saben del cliente (Subscriptions): ver
            // `fetchTemplateValues`. Sin persona enlazada, ninguno.
            fillTemplate={(template) => fetchTemplateValues(selected.personId, template)}
            canRecord={attachmentFileFieldId !== null}
            onVoiceNote={sendVoiceNote}
            onRecordError={setActionError}
            onAttach={openAttach}
            replyTo={replyTo ?? null}
            onDropReply={() => setDrafts((current) => withReplyTo(current, selected.id, null))}
          />
        ) : null}
      </Main>

      {/*
        Sin tercera columna: a la derecha va la ficha nativa de la
        conversación, que `openConversationPanel` abre en el panel lateral de
        Twenty al elegir una.
      */}
    </Shell>
  );
};

// POR QUÉ YA NO HAY `ThemeProvider` AQUÍ
//
// Porque no hacía falta y hacía daño. Medido el 2026-09-11 con la sonda de la
// fase 0, con la hoja de `twenty-ui` ya cargada: el `Button` sale **idéntico
// con y sin** proveedor —mismo azul, mismo radio de 8, misma altura de 32—,
// porque el color lo dan las variables CSS que el host define en `:root` y a
// las que nuestras hojas llegan igual. Lo único que cambiaba el proveedor era
// el tamaño de los iconos que un componente dimensiona desde
// `theme.icon.size.*`: **179 px en vez de 14**, que es la trampa nº 2 de
// docs/design-backlog.md provocada por el propio proveedor.
//
// Lo que decía el comentario que había aquí —que sin él el tema oscuro pintaba
// mal— era el síntoma de la hoja que faltaba: sin una sola regla, lo de
// `twenty-ui` se quedaba con lo que le diera el ambiente. Ver
// docs/front-sonda-componentes.md §2.
const InboxWithStylesheet = () => (
  <>
    <Inbox />
  </>
);

export default defineFrontComponent({
  universalIdentifier: INBOX_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: `${APP_DISPLAY_NAME} — inbox`,
  description: 'The agent’s omnichannel inbox inside Twenty',
  component: InboxWithStylesheet,
});
