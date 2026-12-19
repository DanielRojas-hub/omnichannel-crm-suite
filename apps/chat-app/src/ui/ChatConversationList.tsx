import { type ReactNode, useRef } from 'react';
import { LightIconButton, NotificationCounter } from 'twenty-ui/components';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Loader } from 'twenty-ui/primitives/feedback';
import { IconDotsVertical } from 'twenty-ui/icon';
// `t` suelto: hay cadenas en funciones auxiliares, fuera del cuerpo del
// componente, donde el hook no alcanza.
import { t } from 'twenty-sdk/front-component';
import { Button } from 'twenty-ui/primitives/input';

import { ChannelAvatar } from './ChannelIcon';
import { EmptyState } from './empty-state';

import {
  PRIORITY_COLORS,
  priorityLabel,
  SLA_COLORS,
  slaLabel,
  contextLabel,
  channelOf,
  conversationName,
  shortTime,
  durationLabel,
  sayPreview,
  slaAtRisk,
  waitingIsNotable,
} from './chat-format';
import { styled } from './chat-styled';
import { pressable } from './pressable';
import { T } from './chat-tokens';
import type { AssigneeTab, Conversation, Preview } from './chat-types';
import { type MenuPlacement, menuPlacement } from './row-menu';
import { labelChipColors } from './tag-color';

/**
 * El chip de una etiqueta en su color de Chatwoot. No es el `Tag` de Twenty,
 * que solo pinta los colores de su tema; mide y redondea como él.
 */
const LabelChip = styled.span<{ $background: string; $text: string }>`
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  height: 20px;
  padding: 0 ${T.space(2)};
  border-radius: ${T.border.radiusSm};
  background: ${({ $background }) => $background};
  color: ${({ $text }) => $text};
  font-size: ${T.font.sm};
  cursor: pointer;
  white-space: nowrap;

  &:focus-visible {
    outline: 2px solid ${T.color.blue};
    outline-offset: 1px;
  }
`;

/** El chip de una etiqueta sin color en el catálogo: el `Tag` de Twenty, en un envoltorio que el teclado alcanza (#239). */
const TagPress = styled.span`
  display: inline-flex;
  border-radius: ${T.border.radiusSm};

  &:focus-visible {
    outline: 2px solid ${T.color.blue};
    outline-offset: 1px;
  }
`;

type Props = {
  conversations: Conversation[];
  selectedId: string | null;
  /**
   * La última línea de cada fila. El texto y la dirección viajan juntos porque
   * tienen que salir de la misma fuente: en la conversación abierta manda el
   * hilo, que sabe del mensaje que acaba de salir; en las demás, el espejo.
   */
  previews: Map<string, Preview>;
  /**
   * Qué pestaña está abierta. Decide si el asignado aporta: en «Mías» soy yo en
   * todas las filas, así que repetirlo treinta veces es ruido.
   */
  tab: AssigneeTab;
  /** Falso con una sola bandeja: su nombre sería una constante en toda la lista. */
  showInbox: boolean;
  onSelect: (conversation: Conversation) => void;
  /** Filtrar la bandeja por esta etiqueta. Es el único camino que la pone. */
  onLabelClick: (title: string) => void;
  /** El color de cada etiqueta en Chatwoot, por su título (el catálogo). Sin él, el chip de siempre. */
  labelColors?: Map<string, string | null>;
  onLoadMore: () => void;
  hasMore: boolean;
  loadingMore: boolean;
  /**
   * La conversación abierta que ya no cumple el filtro y se mantiene en la lista
   * a propósito. Resolver desde «Abiertas» la saca del conjunto, y arrancarle el
   * hilo de debajo al agente en el momento en que actúa es peor que enseñar una
   * fila que no encaja: se marca y se queda hasta que él se mueva.
   */
  outOfFilterId?: string | null;
  /**
   * El menú «⋯» de la fila (#13). La lista solo decide dónde va y cuándo se
   * cierra; qué ofrece y qué hace lo pone la bandeja.
   */
  menuOpenId?: string | null;
  onMenuToggle?: (open: { conversationId: string; placement: MenuPlacement } | null) => void;
  renderMenu?: (conversation: Conversation) => ReactNode;
};

/**
 * La fila, con las medidas de la lista de hilos de Twenty
 * (`AiChatThreadListItem`): borde izquierdo de **3 px** —eran 2—, `gap`
 * `spacing[2]` y la transición de fondo del propio tema, que es la que Twenty
 * le pone a todo lo que se pulsa. Inventarse una duración para el mismo gesto
 * es justo lo que hace que una pantalla se sienta de otra aplicación.
 *
 * Seleccionada y sobrevolada se distinguen a propósito: `transparent.light`
 * para la abierta —que se queda— y `transparent.lighter` para la de debajo del
 * cursor, que es pasajera.
 */
const Row = styled.div<{ $selected: boolean }>`
  display: flex;
  gap: ${T.space(2)};
  padding: ${T.space(2, 3)};
  cursor: pointer;
  transition: ${T.clickableTransition};
  border-bottom: 1px solid ${T.border.light};
  border-left: 3px solid
    ${({ $selected }) => ($selected ? T.color.blue : 'transparent')};
  background-color: ${({ $selected }) =>
    $selected ? T.background.transparentLight : 'transparent'};

  &:hover {
    background-color: ${T.background.transparentLighter};
  }

  /* El foco del teclado (#239), dentro de la fila para que no lo corte el scroll. */
  &:focus-visible {
    outline: 2px solid ${T.color.blue};
    outline-offset: -2px;
  }
`;

/**
 * El marco de la fila, que es donde se ancla el menú.
 *
 * El botón «⋯» y el menú van **al lado** de la fila y no dentro, a propósito:
 * `stopPropagation` no funciona en el sandbox, y dentro de la fila cada clic en
 * el menú la abriría además de hacer lo suyo. Fuera, no hay burbujeo que parar.
 */
const RowFrame = styled.div<{ $raised: boolean }>`
  position: relative;
  z-index: ${({ $raised }) => ($raised ? 30 : 'auto')};
`;

/**
 * El «⋯», a la derecha de la hora, en el hueco que le deja la primera línea.
 *
 * Aparece al pasar por la fila, y se queda en la abierta y en la del menú. Sin
 * él a la vista, la fila es la de siempre.
 */
const MoreSlot = styled.div<{ $visible: boolean }>`
  position: absolute;
  top: 6px;
  right: ${T.space(2)};
  display: flex;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};

  ${RowFrame}:hover & {
    opacity: 1;
  }
`;

/**
 * Lo que cierra el menú al pulsar fuera: el sandbox no deja escuchar clics en
 * el documento, así que se pone una capa transparente debajo del menú.
 */
const MenuBackdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 29;
`;

const AvatarSlot = styled.div`
  padding-top: ${T.space(1)};
`;

const Body = styled.div`
  flex: 1;
  min-width: 0;
`;

/**
 * Con menú, la línea deja a la derecha el sitio del «⋯»: el botón va encima de
 * la fila, y sin este hueco taparía media hora («Sep ⋮»).
 */
const TopLine = styled.div<{ $reserve: boolean }>`
  display: flex;
  align-items: center;
  gap: ${T.space(1)};
  padding-right: ${({ $reserve }) => ($reserve ? '26px' : '0')};
`;

// En Twenty la jerarquía la hacen el peso y el color, no el tamaño: medido en
// su lista de registros y en sus ajustes, **todo el texto mide 13 px** y lo que
// cambia es 400 / 500 / 600. Así que el nombre va a 500 siempre y sube a 600
// cuando hay sin leer, en vez de cambiar de tamaño.
const Name = styled.span<{ $unread: boolean }>`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: ${T.font.primary};
  font-size: ${T.font.md};
  font-weight: ${({ $unread }) => ($unread ? T.font.semiBold : T.font.medium)};
`;

const Stamp = styled.span`
  flex-shrink: 0;
  color: ${T.font.light};
  font-size: ${T.font.md};
`;

const PreviewLine = styled.div`
  display: flex;
  align-items: center;
  gap: ${T.space(1)};
  margin-top: ${T.space(1)};
`;

const Mine = styled.span`
  flex-shrink: 0;
  color: ${T.font.light};
  font-size: ${T.font.md};
`;

const Preview = styled.span<{ $unread: boolean }>`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: ${T.font.md};
  color: ${({ $unread }) => ($unread ? T.font.secondary : T.font.light)};
`;

/**
 * LA LÍNEA QUE AVISA: prioridad y SLA, solos.
 *
 * Van aparte de lo demás porque no se leen igual. Las etiquetas, la espera y el
 * canal se leen cuando ya decidiste abrir esta conversación; la prioridad y el
 * SLA son lo que hace que la abras **antes que otra**, y compartir línea con
 * cuatro datos de contexto los convertía en uno más. Si no hay ninguno de los
 * dos, esta línea no existe y la tarjeta vuelve a tener tres.
 */
const AlertLine = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: ${T.space(1)};
  margin-top: ${T.space(1)};
  min-width: 0;
  overflow: hidden;
`;

/**
 * La línea que sitúa —etiquetas, espera, canal— **recorta en vez de
 * envolver**.
 *
 * Envolviendo, una fila pasaba de tres líneas a cuatro o cinco según lo que
 * hubiera dentro, y la lista perdía el ritmo: dos tarjetas seguidas con distinta
 * altura hacen que el ojo tenga que volver a buscar dónde empieza cada una.
 * Twenty resuelve esto en todas sus listas igual, con alto fijo y elipsis.
 *
 * El orden dentro importa, porque es el orden en que se pierde: primero el SLA
 * —lo que decide si esta conversación va antes que otra—, luego las etiquetas,
 * y al final el canal y la bandeja, que son contexto.
 */
const MetaLine = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: ${T.space(1)};
  margin-top: ${T.space(1)};
  min-width: 0;
  overflow: hidden;
`;

/** Empuja al agente al borde derecho de la tarjeta. */
const MetaSpacer = styled.span`
  flex: 1;
  min-width: ${T.space(1)};
`;

/**
 * Quién atiende, al cierre de la fila.
 *
 * Sin dueño va en `font.color.light` y no en rojo: es un aviso de que falta
 * repartirla, no un error. El rojo de la fila ya lo lleva el SLA, y dos rojos
 * compitiendo en la misma línea dejan de significar nada.
 */
const Agente = styled.span<{ $sinDuenyo: boolean }>`
  flex-shrink: 0;
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: ${T.font.light};
  font-size: ${T.font.xs};
  font-style: ${({ $sinDuenyo }) => ($sinDuenyo ? 'italic' : 'normal')};
`;

const Meta = styled.span`
  flex-shrink: 0;
  color: ${T.font.light};
  font-size: ${T.font.xs};
  white-space: nowrap;
`;

const Empty = () => <EmptyState title={t('No conversations')} description={t('There are none with these filters.')} />;

/** El pie de la lista: un botón de verdad, y el `Loader` de Twenty mientras carga. */
const LoadMore = styled.div`
  display: flex;
  justify-content: center;
  padding: ${T.space(3)};
`;

/**
 * Una fila de la bandeja.
 *
 * Lo que se muestra sale de mirar la tarjeta de Chatwoot y quedarse con lo que un
 * agente usa para decidir **cuál abrir**: quién escribe, qué dijo, cuánto lleva
 * esperando, si está sin leer y si es urgente. Lo demás —bandeja, canal,
 * etiquetas— es contexto de segunda línea y va en gris.
 */
const ConversationRow = ({
  conversation,
  isSelected,
  preview,
  outOfFilter,
  tab,
  showInbox,
  withMenu,
  onSelect,
  onLabelClick,
  labelColors,
}: {
  conversation: Conversation;
  isSelected: boolean;
  preview: Preview | null;
  outOfFilter: boolean;
  tab: AssigneeTab;
  showInbox: boolean;
  /** Si la fila lleva el botón «⋯», para dejarle sitio. */
  withMenu: boolean;
  onSelect: () => void;
  onLabelClick: (title: string) => void;
  labelColors?: Map<string, string | null>;
}) => {
  const unread = conversation.unreadCount ?? 0;
  const labels = conversation.labels ?? [];
  const name = conversationName(conversation) ?? t('No name');

  /**
   * La espera va **con el SLA**, no con el contexto: es el número que explica
   * por qué esa etiqueta roja está ahí. Y al asignado le toca la otra línea,
   * junto a las etiquetas, porque responde a otra pregunta —de quién es esto—.
   */
  const espera = waitingIsNotable(conversation.waitingSince)
    ? t('waiting {duration}', { duration: durationLabel(conversation.waitingSince) })
    : null;

  /**
   * Quién lo atiende, al cierre de la tarjeta.
   *
   * Y cuando no lo atiende nadie **se dice**, en vez de dejar el hueco: una
   * conversación sin dueño es justo la que hay que repartir, y un espacio en
   * blanco no se lee como «esta no tiene agente», se lee como que ahí no había
   * nada que poner.
   *
   * En «Mías» no aparece: soy yo en las treinta filas.
   */
  const agente =
    tab === 'mine'
      ? null
      : (conversation.assigneeName ?? '') !== ''
        ? (conversation.assigneeName as string)
        : t('No assigned agent');

  return (
    <Row
      $selected={isSelected}
      onClick={onSelect}
      {...pressable(onSelect)}
      aria-current={isSelected ? 'true' : undefined}>
      <AvatarSlot>
        {/* El canal ocupa el sitio de la inicial del contacto: el nombre ya está
            al lado en letra grande, así que la inicial repetía un dato y el
            canal —que cambia lo que se puede mandar— no estaba en ninguna
            parte salvo en una línea de texto al pie. */}
        <ChannelAvatar
          channel={channelOf(conversation)}
          title={contextLabel(channelOf(conversation), conversation.inboxName, showInbox)}
        />
      </AvatarSlot>

      <Body>
        <TopLine $reserve={withMenu}>
          <Name $unread={unread > 0}>{name}</Name>

          <Stamp>{shortTime(conversation.lastMessageAt)}</Stamp>
        </TopLine>

        {/* «Equipo:» delante cuando la última palabra fue nuestra. Es lo que
            separa «espera respuesta» de «ya se le contestó» sin leer nada más,
            y es el mismo recurso que usa Chatwoot en su MessagePreview. Era
            «Tú:», y le atribuía a quien mira lo que había escrito otro agente
            (#236): la palabra es del negocio, no de una persona. */}
        {/* Sin vista previa no hay línea: una conversación recién espejada
            dejaba un renglón en blanco que parecía un fallo de carga. */}
        {(preview?.text ?? '') !== '' || unread > 0 ? (
          <PreviewLine>
            {preview?.isOutgoing ? <Mine>{t('Team:')}</Mine> : null}
            <Preview $unread={unread > 0}>{sayPreview(preview?.text ?? '')}</Preview>
            {unread > 0 ? <NotificationCounter count={unread} /> : null}
          </PreviewLine>
        ) : null}

        {/*
          LA TERCERA LÍNEA LLEVA SOLO LO EXCEPCIONAL

          Antes llevaba `#id · canal · bandeja` en todas las filas, y eso es
          contexto que no ayuda a elegir cuál abrir: el número solo se usa para
          copiarlo —y por eso se fue a la cabecera del hilo— y la bandeja, con
          una sola, es una constante.

          Lo que queda es lo que cambia la decisión: si corre prisa, si el SLA
          está en riesgo, si lleva demasiado esperando, de quién es, y de qué va.
        */}
        {conversation.priority || slaAtRisk(conversation.slaState, conversation.status) || espera !== null || agente !== null ? (
          <AlertLine>
            {conversation.priority ? (
              <Tag
                color={(PRIORITY_COLORS[conversation.priority] ?? 'gray') as never}
                variant="solid"
                preventShrink>{priorityLabel(conversation.priority)}</Tag>
            ) : null}

            {/* El SLA, que hasta ahora se calculaba y no se veía en ninguna parte. */}
            {slaAtRisk(conversation.slaState, conversation.status) ? (
              <Tag
                color={(SLA_COLORS[conversation.slaState as string] ?? 'orange') as never}
                variant="solid"
                preventShrink>{slaLabel(conversation.slaState) ?? 'SLA'}</Tag>
            ) : null}

            {espera !== null ? <Meta>{espera}</Meta> : null}
          </AlertLine>
        ) : null}

        {/*
          EL CIERRE DE LA TARJETA: de qué va, y de quién es.

          Las etiquetas a la izquierda —«cotizado», «soporte»: se leen cuando ya
          decidiste abrirla, no para decidirlo— y quién la atiende a la derecha.
          Comparten línea porque son cortas las dos y porque ninguna compite con
          la de arriba, que es la que avisa.
        */}
        {labels.length > 0 || agente !== null ? (
        <MetaLine>
          {/* `Tag` recoge el clic él mismo; antes hacía falta un envoltorio con
              `display: contents` porque la versión de entonces no aceptaba
              `onClick`. */}
          {labels.slice(0, 2).map((label) => {
            // En su color de Chatwoot, si el catálogo lo sabe (tag-color.ts).
            const colors = labelChipColors(labelColors?.get(label));

            return colors ? (
              <LabelChip
                key={label}
                $background={colors.background}
                $text={colors.text}
                onClick={() => onLabelClick(label)}
                {...pressable(() => onLabelClick(label))}>
                {label}
              </LabelChip>
            ) : (
              <TagPress key={label} onClick={() => onLabelClick(label)} {...pressable(() => onLabelClick(label))}>
                <Tag color="blue" preventShrink>{label}</Tag>
              </TagPress>
            );
          })}
          {labels.length > 2 ? <Meta>+{labels.length - 2}</Meta> : null}

          <MetaSpacer />

          {agente !== null ? (
            <Agente $sinDuenyo={agente === t('No assigned agent')}>{agente}</Agente>
          ) : null}
        </MetaLine>
        ) : null}

        {/* Fuera del filtro: la conversación abierta que ya no cumple y se
            queda a propósito. Va suelta para que no dependa de que haya
            etiquetas o asignado. */}
        {outOfFilter ? (
          <MetaLine>
            <Meta>{t('(outside the filter)')}</Meta>
          </MetaLine>
        ) : null}
      </Body>
    </Row>
  );
};

export const ChatConversationList = ({
  conversations,
  selectedId,
  previews,
  tab,
  showInbox,
  onSelect,
  onLabelClick,
  labelColors,
  onLoadMore,
  hasMore,
  loadingMore,
  outOfFilterId = null,
  menuOpenId = null,
  onMenuToggle,
  renderMenu,
}: Props) => {

  /**
   * `stopPropagation` NO FUNCIONA DENTRO DEL SANDBOX, y esto es lo que hay en su
   * lugar.
   *
   * Un clic en la etiqueta debería filtrar y nada más. Con `stopPropagation` en
   * el manejador de la etiqueta, el host **igualmente** ejecuta el de la fila:
   * el puente no reproduce el burbujeo del DOM, serializa cada `onClick` y lo
   * entrega a los elementos del camino por separado, así que detener la
   * propagación en el invitado no le dice nada al host. Comprobado en pantalla —
   * filtraba y además abría la conversación.
   *
   * La bandera se pone en el manejador de la etiqueta, que es el del elemento
   * más interno y llega primero, y la lee el de la fila para ignorarse una vez.
   * Es un candado de un solo uso: si algún día el orden cambiara, el peor caso
   * es volver al comportamiento de hoy, no uno nuevo.
   */
  const filteringByLabel = useRef(false);

  /**
   * Los marcos de las filas, para medirlos al abrir el menú.
   *
   * Cada uno se lee una vez al montarse: en el renderizador de Twenty la primera
   * lectura apunta el elemento para que el host lo mida y devuelve ceros, así
   * que sin esto la primera fila que se abriera no tendría medida. El host mide
   * como mucho 500 elementos; una página de la lista son treinta.
   */
  const frames = useRef(new Map<string, { getBoundingClientRect?: () => DOMRect }>());

  const frameRef = (conversationId: string) => (node: HTMLDivElement | null) => {
    if (!node) {
      frames.current.delete(conversationId);

      return;
    }

    frames.current.set(conversationId, node);

    if (typeof node.getBoundingClientRect === 'function') node.getBoundingClientRect();
  };

  /**
   * Las medidas van **relativas al contenedor del componente**, no a la ventana:
   * ese contenedor lleva `container-type: size`, y la contención lo convierte en
   * el marco de todo lo `fixed` de dentro. Medido en tcs: con las coordenadas de
   * la ventana, el menú salía 221 px a la derecha, encima del hilo. El
   * `documentElement` del sandbox mide justo ese contenedor.
   */
  const placementFor = (conversationId: string, index: number): MenuPlacement => {
    let fila: DOMRect | undefined;
    let raiz: DOMRect | undefined;

    try {
      fila = frames.current.get(conversationId)?.getBoundingClientRect?.();
      raiz = document.documentElement?.getBoundingClientRect?.();
    } catch {
      fila = undefined;
    }

    if (!fila || !raiz || raiz.height <= 0) {
      return menuPlacement(null, 0, index, conversations.length);
    }

    return menuPlacement(
      { top: fila.top - raiz.top, left: fila.left - raiz.left, width: fila.width, height: fila.height },
      raiz.height,
      index,
      conversations.length,
    );
  };

  if (conversations.length === 0) {
    return <Empty />;
  }

  const conMenu = onMenuToggle !== undefined && renderMenu !== undefined;
  // La capa que cierra el menú, solo si su fila sigue en la lista: una capa sin
  // menú encima dejaría la bandeja entera sin responder a los clics.
  const menuVisible =
    conMenu && menuOpenId !== null && conversations.some((entry) => entry.id === menuOpenId);

  return (
    <div>
      {/* La rueda también cierra: el menú va fijo en la pantalla, y la fila
          se movería por debajo de él. */}
      {menuVisible ? (
        <MenuBackdrop onClick={() => onMenuToggle?.(null)} onWheel={() => onMenuToggle?.(null)} />
      ) : null}

      {conversations.map((conversation, index) => {
        const menuOpen = conversation.id === menuOpenId;

        return (
          <RowFrame
            key={conversation.id}
            ref={frameRef(conversation.id)}
            $raised={menuOpen}
            // Esc cierra el menú de la fila (#238). El panel lateral de Twenty se
            // cierra también, porque su tecla la escucha el host y el sandbox no
            // puede pararla, pero el menú ya no se queda abierto.
            onKeyDown={(event) => {
              if (event.key === 'Escape' && menuOpen) onMenuToggle?.(null);
            }}>
            <ConversationRow
              conversation={conversation}
              isSelected={conversation.id === selectedId}
              preview={previews.get(conversation.id) ?? null}
              outOfFilter={conversation.id === outOfFilterId}
              tab={tab}
              showInbox={showInbox}
              withMenu={conMenu}
              onSelect={() => {
                if (filteringByLabel.current) {
                  filteringByLabel.current = false;

                  return;
                }

                onSelect(conversation);
              }}
              onLabelClick={(title) => {
                filteringByLabel.current = true;
                onLabelClick(title);
              }}
              labelColors={labelColors}
            />

            {conMenu ? (
              <MoreSlot $visible={menuOpen || conversation.id === selectedId}>
                {/* Con el menú abierto, `soft`: el botón de 2.42 ya no tiene
                    `active`, y el fondo de `soft` es el que dice «abierto». */}
                <LightIconButton
                  size="sm"
                  variant={menuOpen ? 'soft' : 'ghost'}
                  title={t('More actions')}
                  aria-label={t('More actions')}
                  aria-expanded={menuOpen}
                  onClick={() =>
                    onMenuToggle(
                      menuOpen
                        ? null
                        : { conversationId: conversation.id, placement: placementFor(conversation.id, index) },
                    )
                  }
                >
                  <IconDotsVertical />
                </LightIconButton>
              </MoreSlot>
            ) : null}

            {conMenu && menuOpen ? renderMenu(conversation) : null}
          </RowFrame>
        );
      })}

      {hasMore ? (
        <LoadMore>
          {loadingMore ? (
            <Loader />
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={onLoadMore}>{t('Load more conversations')}</Button>
          )}
        </LoadMore>
      ) : null}
    </div>
  );
};
