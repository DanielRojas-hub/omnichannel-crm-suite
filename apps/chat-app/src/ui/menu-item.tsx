import { type MouseEvent, type ReactNode } from 'react';
import { IconCheck, IconChevronRight } from 'twenty-ui/icon';

import { styled } from './chat-styled';
import { ICON_SIZE, ICON_STROKE, T } from './chat-tokens';

// LAS FILAS DE LOS MENÚS DE LA BANDEJA
//
// Hasta Twenty 2.41 eran `MenuItem` y `MenuItemSelect` de `twenty-ui`. En 2.42,
// `MenuItem` pinta cada texto con `OverflowingTextWithTooltip`, que monta un
// tooltip de base-ui. Cuando un texto no cabe y el puntero pasa por encima, el
// tooltip se abre y el componente entero se cae dentro del sandbox: sus
// manejadores leen `event.nativeEvent`, que los eventos del sandbox no traen
// («Cannot use 'in' operator to search for 'composedPath' in undefined»). Se vio
// el 2026-09-26 en el submenú de etiquetas, donde la nota de cada una no cabe.
//
// Así que la fila es nuestra, con la regla de la de Twenty 2.42
// (`StyledMenuItemBase.module.scss` y `MenuItemLeftContent.module.scss`): 32 px,
// el texto a `md` recortado con elipsis, la nota en el color claro, el fondo
// translúcido al pasar o al estar marcada. Sin tooltip: el texto entero va en
// `title`, que lo enseña el navegador.

type IconComponent = (props: { size?: number | string; stroke?: number | string }) => ReactNode;

export type MenuItemProps = {
  text: ReactNode;
  LeftIcon?: IconComponent;
  LeftComponent?: ReactNode;
  /** Lo que acompaña al texto, más claro: «· Etapa · Stage → Cotizado». */
  contextualText?: ReactNode;
  hasSubMenu?: boolean;
  /** Resaltada y con la marca a la derecha: «esta está puesta». */
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
};

const Row = styled.div<{ $selected: boolean; $disabled: boolean }>`
  align-items: center;
  background: ${({ $selected }) => ($selected ? T.background.transparentLight : 'transparent')};
  border-radius: calc(var(--t-border-radius-md) - var(--t-spacing-1));
  box-sizing: content-box;
  color: ${({ $disabled }) => ($disabled ? 'var(--t-font-color-tertiary)' : T.font.secondary)};
  cursor: ${({ $disabled }) => ($disabled ? 'default' : 'pointer')};
  display: flex;
  font-size: ${T.font.sm};
  gap: ${T.space(2)};
  height: calc(32px - 2 * var(--t-spacing-2));
  justify-content: space-between;
  padding: ${T.space(2)} ${T.space(1)};
  transition: background 0.1s ease;
  user-select: none;
  width: calc(100% - 2 * var(--t-spacing-1));

  &:hover {
    background: ${({ $disabled, $selected }) =>
      $disabled && !$selected ? 'transparent' : T.background.transparentLight};
  }

  svg {
    flex-shrink: 0;
  }
`;

const Left = styled.div`
  align-items: center;
  display: flex;
  gap: ${T.space(2)};
  min-width: 0;
  width: 100%;
`;

const Label = styled.div`
  display: flex;
  font-size: ${T.font.md};
  font-weight: ${T.font.regular};
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
`;

const Main = styled.span`
  flex-shrink: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Contextual = styled.span`
  color: ${T.font.light};
  flex-shrink: 1;
  overflow: hidden;
  padding-left: ${T.space(1)};
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Right = styled.div`
  align-items: center;
  display: flex;
  gap: ${T.space(2)};
`;

const Chevron = styled.span`
  color: ${T.font.light};
  display: flex;
`;

const plain = (node: ReactNode): string | undefined =>
  typeof node === 'string' || typeof node === 'number' ? String(node) : undefined;

export const MenuItem = ({
  text,
  LeftIcon,
  LeftComponent,
  contextualText,
  hasSubMenu = false,
  selected = false,
  disabled = false,
  onClick,
}: MenuItemProps) => {
  const title = [plain(text), plain(contextualText)].filter(Boolean).join(' · ') || undefined;

  return (
    <Row
      role="menuitem"
      aria-disabled={disabled || undefined}
      $selected={selected}
      $disabled={disabled}
      title={title}
      onClick={
        disabled || !onClick
          ? undefined
          : (event: MouseEvent<HTMLDivElement>) => {
              // Como la de Twenty: la fila del menú vive dentro de la fila de
              // la conversación, y el clic no debe seleccionarla de paso.
              event.preventDefault?.();
              event.stopPropagation?.();
              onClick();
            }
      }
    >
      <Left>
        {LeftComponent ?? (LeftIcon ? <LeftIcon size={ICON_SIZE.md} stroke={ICON_STROKE.sm} /> : null)}
        <Label>
          {text === '' ? null : <Main>{text}</Main>}
          {contextualText ? <Contextual>{typeof contextualText === 'string' ? `· ${contextualText}` : contextualText}</Contextual> : null}
        </Label>
      </Left>
      {selected || hasSubMenu ? (
        <Right>
          {selected ? <IconCheck size={ICON_SIZE.md} stroke={ICON_STROKE.sm} /> : null}
          {hasSubMenu ? (
            <Chevron>
              <IconChevronRight size={ICON_SIZE.sm} stroke={ICON_STROKE.md} />
            </Chevron>
          ) : null}
        </Right>
      ) : null}
    </Row>
  );
};

/** La opción que se marca: la misma fila, con `selected`. Se llama así por la pieza que sustituye. */
export const MenuItemSelect = (props: MenuItemProps) => <MenuItem {...props} />;
