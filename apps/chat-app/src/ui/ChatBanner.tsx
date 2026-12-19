import { type ReactNode } from 'react';
import { IconAlertTriangle, IconInfoCircle } from 'twenty-ui/icon';

import { styled } from './chat-styled';
import { ICON_SIZE, T } from './chat-tokens';

// EL AVISO DEL COMPOSER, QUE ES EL DEL CHAT DE IA DE TWENTY
//
// Copiado medida por medida de
// `twenty-front/src/modules/ai/components/AiChatBanner.tsx`, que es el aviso que
// Twenty pone encima de su propio cuadro de escritura («No AI models are enabled
// in this workspace»). No lo exporta `twenty-ui`, así que se copia, como la fila
// de la lista de ajustes.
//
//   fondo `background.transparent.orange` (aviso) o `accent.secondary` (info)
//   radio `md`, `gap` y `padding` de `spacing[2]`, ancho completo
//   icono de 16 en `color.orange` / `color.blue`, sin encogerse
//   mensaje del mismo color, peso `medium`, `font-size: sm` y `line-height: 1.4`
//
// DOS DETALLES QUE NO SON DESCUIDOS
//
// **`sm` y no `md`.** El resto de nuestro front se pasó a 13 px porque es lo que
// Twenty pinta en todo su producto; este componente es la excepción medida: su
// mensaje va a `font.size.sm`. Se copia como está, que es de lo que se trata.
//
// **El texto envuelve, no se recorta.** Es lo que arregla respecto al `Callout`
// que había aquí: `Callout` recorta su título a una línea, y el aviso de la
// ventana de 24 h se quedaba en «solo se le puede escribir con una planti…»,
// que es justo la mitad que hacía falta leer.

type Variante = 'info' | 'aviso';

const Banner = styled.div<{ $variante: Variante }>`
  align-items: center;
  box-sizing: border-box;
  display: flex;
  gap: ${T.space(2)};
  padding: ${T.space(2)};
  width: 100%;
  border-radius: ${T.border.radiusMd};
  background-color: ${({ $variante }) =>
    $variante === 'aviso' ? T.background.transparentOrange : T.accent.secondary};
`;

const IconoSlot = styled.div<{ $variante: Variante }>`
  align-items: center;
  display: flex;
  flex-shrink: 0;
  height: 16px;
  justify-content: center;
  width: 16px;
  color: ${({ $variante }) => ($variante === 'aviso' ? T.color.orange : T.color.blue)};
`;

const Mensaje = styled.p<{ $variante: Variante }>`
  flex-grow: 1;
  margin: 0;
  min-width: 0;
  white-space: pre-line;
  color: ${({ $variante }) => ($variante === 'aviso' ? T.color.orange : T.color.blue)};
  font-size: ${T.font.sm};
  font-weight: ${T.font.medium};
  line-height: 1.4;
`;

export const ChatBanner = ({
  message,
  variant = 'info',
  action,
}: {
  message: string;
  variant?: Variante;
  /** Un botón al final, como el del banner de créditos de Twenty. */
  action?: ReactNode;
}) => (
  <Banner $variante={variant}>
    <IconoSlot $variante={variant}>
      {variant === 'aviso' ? (
        <IconAlertTriangle size={ICON_SIZE.md} />
      ) : (
        <IconInfoCircle size={ICON_SIZE.md} />
      )}
    </IconoSlot>
    <Mensaje $variante={variant}>{message}</Mensaje>
    {action}
  </Banner>
);
