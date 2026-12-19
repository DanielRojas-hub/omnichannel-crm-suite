import { type ReactNode, useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import {
  IconArrowBackUp,
  IconCheck,
  IconChevronLeft,
  IconClock,
  IconCopy,
  IconEye,
  IconFlag,
  IconHourglassHigh,
  IconLayoutSidebarRightExpand,
  IconMail,
  IconSparkles,
  IconTag,
  IconUserPlus,
} from 'twenty-ui/icon';
import { styled } from './chat-styled';
import { ICON_SIZE, T } from './chat-tokens';
import type { Agent, Conversation, LabelDefinition } from './chat-types';
import { MenuItem, MenuItemSelect } from './menu-item';
import {
  type MenuPlacement,
  pageTitle,
  type RowAction,
  type RowMenuPage,
  snoozeActions,
  agentLabel,
  agentsForMenu,
  canChange,
  duplicatedNames,
  isAssignedAgent,
  canSnooze,
  labelsForMenu,
  pendingSuggestions,
  priorityActions,
  statusActions,
  toggleLabel,
} from './row-menu';

/**
 * LA CAJA: LA DE LOS DESPLEGABLES DE TWENTY, SIN PORTAL
 *
 * `OverlayContainer` de twenty-front —fondo translúcido con desenfoque, borde
 * medio, radio `md` y sombra fuerte—. El ancho es el de la fila menos un
 * margen: la columna de la lista mide unos 250 px, y con los 240 del `Large` de
 * Twenty la caja se salía por la izquierda y se recortaba; con los 200 del
 * `Medium`, «Marcar como pendiente» no cabía.
 *
 * Va en línea y no en un portal porque `createPortal` no pinta dentro del
 * sandbox (ADR-0001).
 *
 * Los iconos se fijan aquí a 16 px, el `md` de Twenty. `MenuItem` los
 * dimensiona con `useTheme()`, que dentro del sandbox devuelve valores vacíos, y
 * un icono sin tamaño se estira a su contenedor (docs/front-sonda-componentes.md
 * §2). Con esta regla da igual lo que devuelva.
 */
/** El color de la etiqueta en Chatwoot, delante de su nombre en el menú. */
const Dot = styled.span<{ $color: string }>`
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
`;

const Box = styled.div<{ $up: boolean }>`
  position: absolute;
  left: ${T.space(1)};
  right: ${T.space(1)};
  ${({ $up }) => ($up ? 'bottom: calc(100% - 8px);' : 'top: 36px;')}
  z-index: 31;
  max-height: 420px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: ${T.space(1)};
  box-sizing: border-box;
  background: ${T.background.transparentPrimary};
  backdrop-filter: ${T.overlay.blur};
  border: 1px solid ${T.border.medium};
  border-radius: ${T.border.radiusMd};
  box-shadow: ${T.overlay.shadow};

  /* Enfocable (tabIndex -1) para que un clic dentro deje el foco aquí y Esc lo
   * cierre (#238), sin el anillo de foco de una caja que no es un control. */
  &:focus {
    outline: none;
  }

  & svg {
    width: ${ICON_SIZE.md}px;
    height: ${ICON_SIZE.md}px;
    flex-shrink: 0;
  }
`;

/** `DropdownMenuSeparator`: una línea del borde claro, de lado a lado. */
const Separator = styled.div`
  min-height: 1px;
  margin: 2px 0;
  background-color: ${T.border.light};
`;

/** La búsqueda de etiquetas, con la forma de `DropdownMenuSearchInput`. */
const Search = styled.input`
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 ${T.space(2)};
  border: none;
  border-radius: ${T.border.radiusSm};
  outline: none;
  background: transparent;
  color: ${T.font.primary};
  font-size: ${T.font.md};
  font-family: inherit;

  &::placeholder {
    color: ${T.font.light};
  }
`;

const Note = styled.div`
  padding: ${T.space(1, 2)};
  color: ${T.font.light};
  font-size: ${T.font.sm};
`;

const STATUS_ICONS = {
  resolved: IconCheck,
  open: IconArrowBackUp,
  pending: IconHourglassHigh,
} as const;

/**
 * La caja, en su sitio. Con medidas va `fixed` y las coordenadas en `style`:
 * son números, y el sandbox solo descarta los `var(...)` de un estilo en línea.
 * Así no se crea una clase nueva cada vez que se abre en otra fila.
 */
const Panel = ({ placement, children }: { placement: MenuPlacement; children: ReactNode }) =>
  placement.kind === 'inline' ? (
    <Box $up={placement.up} tabIndex={-1}>
      {children}
    </Box>
  ) : (
    <Box
      $up={false}
      // Un clic en una entrada —que no es enfocable— deja el foco en la caja, dentro
      // de la fila, y así Esc llega a cerrarlo (#238).
      tabIndex={-1}
      style={{
        position: 'fixed',
        left: placement.left,
        right: 'auto',
        width: placement.width,
        top: placement.top ?? 'auto',
        bottom: placement.bottom ?? 'auto',
        maxHeight: placement.maxHeight,
      }}
    >
      {children}
    </Box>
  );

type Props = {
  conversation: Conversation;
  /** Dónde se pinta: ver `menuPlacement`. */
  placement: MenuPlacement;
  agents: Agent[];
  /** Quien mira, para marcarse como «(tú)» en «Asignar agente» (#276). */
  myMemberId: string | null;
  /** `null` mientras se cargan: se vuelven a pedir la primera vez que hacen falta. */
  labels: LabelDefinition[] | null;
  onNeedCatalogs: () => void;
  onAction: (action: RowAction) => void;
  onClose: () => void;
};

export const ChatRowMenu = ({
  conversation,
  placement,
  agents,
  myMemberId,
  labels,
  onNeedCatalogs,
  onAction,
  onClose,
}: Props) => {
  const [page, setPage] = useState<RowMenuPage>('main');
  const [query, setQuery] = useState('');

  const act = (action: RowAction) => {
    onAction(action);
    onClose();
  };

  const open = (next: Exclude<RowMenuPage, 'main'>) => {
    if (next === 'labels') onNeedCatalogs();

    setQuery('');
    setPage(next);
  };

  if (page !== 'main') {
    const etiquetas = labels === null ? [] : labelsForMenu(labels, conversation.labels, query, conversation.suggestedLabels);
    const pendientes = labels === null ? [] : pendingSuggestions(labels, conversation.labels, conversation.suggestedLabels);
    const sugeridas = new Set(conversation.suggestedLabels ?? []);
    const repetidos = duplicatedNames(agents, myMemberId);

    return (
      <Panel placement={placement}>
        <MenuItem LeftIcon={IconChevronLeft} text={pageTitle(page)} onClick={() => setPage('main')} />
        <Separator />

        {page === 'snooze'
          ? snoozeActions().map((option) => (
              <MenuItem
                key={option.label}
                text={option.label}
                onClick={() => act({ kind: 'snooze', preset: option.preset })}
              />
            ))
          : null}

        {page === 'priority'
          ? priorityActions(conversation.priority).map((option) => (
              <MenuItem
                key={option.priority ?? 'none'}
                text={option.label}
                onClick={() => act({ kind: 'priority', priority: option.priority })}
              />
            ))
          : null}

        {page === 'labels' ? (
          <>
            <Search
              value={query}
              placeholder={t('Search labels')}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Separator />
            {/* Las que la IA sugirió y aún no tiene, de una vez: en el orden del
                catálogo y solo las que existen, para no crear ninguna en Chatwoot. */}
            {pendientes.length > 0 ? (
              <MenuItem
                LeftIcon={IconSparkles}
                text={t('Apply suggestions ({count})', { count: pendientes.length })}
                onClick={() => onAction({ kind: 'labels', labels: [...(conversation.labels ?? []), ...pendientes] })}
              />
            ) : null}
            {labels === null ? <Note>{t('Loading…')}</Note> : null}
            {labels !== null && etiquetas.length === 0 ? (
              <Note>{labels.length === 0 ? t('The account has no labels') : t('None with that name')}</Note>
            ) : null}
            {/* Sin cerrar: como en Chatwoot, se pueden poner o quitar varias
                seguidas, y la marca de cada una cambia al momento. */}
            {etiquetas.map((label) => (
              <MenuItemSelect
                key={label.id}
                text={label.title}
                LeftComponent={label.color ? <Dot $color={label.color} /> : undefined}
                // Lo que otra app hace con ella («Etapa · Stage → Cotizado · Quoted»),
                // o que la IA la sugirió.
                contextualText={label.automation ?? (sugeridas.has(label.title) ? t('suggested') : undefined)}
                selected={(conversation.labels ?? []).includes(label.title)}
                onClick={() =>
                  onAction({ kind: 'labels', labels: toggleLabel(conversation.labels, label.title) })
                }
              />
            ))}
          </>
        ) : null}

        {page === 'agent' ? (
          <>
            <MenuItemSelect
              text={t('No agent')}
              selected={(conversation.assigneeName ?? '') === ''}
              onClick={() => act({ kind: 'agent', agent: null })}
            />
            {agentsForMenu(agents).map((agent) => {
              const label = agentLabel(agent, myMemberId);

              return (
                <MenuItemSelect
                  key={agent.id}
                  text={label}
                  selected={isAssignedAgent(agent, conversation, agents)}
                  contextualText={repetidos.has(label) ? agent.email : undefined}
                  onClick={() => act({ kind: 'agent', agent })}
                />
              );
            })}
          </>
        ) : null}

      </Panel>
    );
  }

  const unread = (conversation.unreadCount ?? 0) > 0;
  const cambiable = canChange(conversation);

  return (
    <Panel placement={placement}>
      {cambiable ? (
        <>
          {unread ? (
            <MenuItem LeftIcon={IconEye} text={t('Mark as read')} onClick={() => act({ kind: 'mark-read' })} />
          ) : (
            <MenuItem LeftIcon={IconMail} text={t('Mark as unread')} onClick={() => act({ kind: 'mark-unread' })} />
          )}
          <Separator />

          {statusActions(conversation.status).map((action) => (
            <MenuItem
              key={action.status}
              LeftIcon={STATUS_ICONS[action.status]}
              text={action.label}
              onClick={() => act({ kind: 'status', status: action.status })}
            />
          ))}
          {canSnooze(conversation.status) ? (
            <MenuItem LeftIcon={IconClock} text={t('Snooze')} hasSubMenu onClick={() => open('snooze')} />
          ) : null}
          <Separator />

          <MenuItem LeftIcon={IconFlag} text={t('Priority')} hasSubMenu onClick={() => open('priority')} />
          <MenuItem LeftIcon={IconTag} text={t('Labels')} hasSubMenu onClick={() => open('labels')} />
          <MenuItem LeftIcon={IconUserPlus} text={t('Assign agent')} hasSubMenu onClick={() => open('agent')} />
          {/* Sin «Asignar equipo» desde el 2026-09-26: el dueño quiere fuera la
              asignación de equipos. */}
          <Separator />
        </>
      ) : null}

      {/* Chatwoot ofrece aquí abrir en otra pestaña y copiar el enlace. Desde el
          sandbox no se abren pestañas ni se conoce la dirección de la página,
          así que se ofrece lo equivalente: la ficha al lado y el número. */}
      <MenuItem
        LeftIcon={IconLayoutSidebarRightExpand}
        text={t('Open the record')}
        onClick={() => act({ kind: 'open-record' })}
      />
      <MenuItem
        LeftIcon={IconCopy}
        text={t('Copy the number (#{number})', { number: conversation.displayId ?? '?' })}
        onClick={() => act({ kind: 'copy-number' })}
      />
    </Panel>
  );
};
