import { useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import { LightIconButton } from 'twenty-ui/components';
import { IconX } from 'twenty-ui/icon';

import { styled } from './chat-styled';
import { T } from './chat-tokens';
import type { WhatsappTemplate } from './chat-types';
import { type CannedEntry, type PickerItem, type PickerMode, pickerItems } from './composer-menu';
import { MenuItem } from './menu-item';

// EL SELECTOR DE RESPUESTAS RÁPIDAS Y PLANTILLAS (2026-09-26)
//
// Lo abre el botón que hay junto a «Enviar». Qué lista y qué pasa al elegir, en
// composer-menu.ts: elegir no envía nada.
//
// Va en línea, encima del cuadro de texto, y no en un portal: `createPortal` no
// pinta dentro del sandbox (ADR-0001). El buscador no se enfoca solo, porque
// `focus()` lanza dentro del sandbox; Esc en él cierra el selector.

const Box = styled.div`
  display: flex;
  flex-direction: column;
  max-height: 320px;
  margin-bottom: ${T.space(1)};
  border: 1px solid ${T.border.medium};
  border-radius: ${T.border.radiusSm};
  background-color: ${T.background.primary};
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  gap: ${T.space(1)};
  padding: ${T.space(1)} ${T.space(1)} ${T.space(1)} ${T.space(2)};
  border-bottom: 1px solid ${T.border.light};
`;

const Title = styled.span`
  flex-shrink: 0;
  color: ${T.font.light};
  font-size: ${T.font.xs};
`;

/** El buscador, con la forma de `DropdownMenuSearchInput`, como el del menú de la fila. */
const Search = styled.input`
  box-sizing: border-box;
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 ${T.space(2)};
  border: none;
  outline: none;
  background: transparent;
  color: ${T.font.primary};
  font-size: ${T.font.md};
  font-family: inherit;

  &::placeholder {
    color: ${T.font.light};
  }
`;

const List = styled.div`
  overflow-y: auto;
  padding: ${T.space(1)};
`;

/**
 * El nombre y la vista previa van en una línea propia (`LeftComponent`), no en
 * `text` y `contextualText` (#238): ahí los dos encogen por igual, y con una
 * vista previa larga el nombre se quedaba en 2 px. Aquí el nombre no encoge,
 * hasta un máximo, y la vista previa corta con puntos suspensivos.
 */
const Line = styled.span`
  display: flex;
  align-items: baseline;
  gap: ${T.space(2)};
  flex: 1;
  min-width: 0;
`;

const Code = styled.span`
  flex-shrink: 0;
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: ${T.font.primary};
`;

const Preview = styled.span`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: ${T.font.light};
  font-size: ${T.font.md};
`;

const Note = styled.div`
  padding: ${T.space(1, 2)};
  color: ${T.font.light};
  font-size: ${T.font.sm};
`;

type Props = {
  mode: Exclude<PickerMode, { kind: 'none' }>;
  cannedResponses: CannedEntry[];
  templates: WhatsappTemplate[];
  onPick: (item: PickerItem) => void;
  onClose: () => void;
};

export const ComposerPicker = ({ mode, cannedResponses, templates, onPick, onClose }: Props) => {
  const [term, setTerm] = useState('');
  const items = pickerItems({ mode, term, cannedResponses, templates });
  const total = mode.kind === 'canned' ? cannedResponses.length : templates.length;
  const closeTitle = t('Close (Esc)');

  return (
    <Box>
      <Head>
        <Title>{mode.kind === 'canned' ? t('Canned responses') : t('Approved templates')}</Title>
        <Search
          value={term}
          placeholder={t('Search')}
          onChange={(event) => setTerm(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;

            event.preventDefault();
            onClose();
          }}
        />
        <LightIconButton size="sm" onClick={onClose} title={closeTitle} aria-label={closeTitle}>
          <IconX />
        </LightIconButton>
      </Head>

      <List>
        {total === 0 ? (
          <Note>
            {mode.kind === 'canned'
              ? t('There are no canned responses yet: they are written in Chat › Canned responses.')
              : t('This inbox has no approved templates.')}
          </Note>
        ) : items.length === 0 ? (
          <Note>{t('None with that name')}</Note>
        ) : null}

        {items.map((item) => {
          const disabled = item.kind === 'template' && item.disabled !== null;

          return (
            // El texto entero en `title`: la fila lo corta, y sin tooltip de
            // Twenty (menu-item.tsx) es el navegador quien lo enseña.
            <div key={`${item.kind}:${item.id}`} title={item.preview}>
              <MenuItem
                text=""
                LeftComponent={
                  <Line>
                    <Code>{item.title}</Code>
                    <Preview>{item.preview}</Preview>
                  </Line>
                }
                disabled={disabled}
                onClick={() => onPick(item)}
              />
            </div>
          );
        })}
      </List>
    </Box>
  );
};
