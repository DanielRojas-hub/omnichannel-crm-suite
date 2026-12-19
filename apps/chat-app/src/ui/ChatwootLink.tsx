import { IconExternalLink } from 'twenty-ui/icon';

import { styled } from './chat-styled';
import { ICON_SIZE, T } from './chat-tokens';

// ABRIR CHATWOOT DE UN SOLO CLIC
//
// Antes eran dos: el botón pedía un enlace de un solo uso y **pintaba otro
// enlace debajo** —«Abrir Chatwoot →», con una nota explicando que caducaba—
// que era el que de verdad llevaba a algún sitio. Dos clics y dos textos para
// una sola intención.
//
// Ahora el botón **es** el enlace. El sandbox no puede navegar a una URL
// externa por código —el SDK solo expone `navigate` a rutas de Twenty, y no hay
// `window.open` en el worker—, pero un `<a href>` sí funciona: el host lo
// sanea y lo deja pasar (`isNavigationUrlAttribute`). Así que lo que se resuelve
// antes es el `href`, no el clic.
//
// El enlace se pide al montar y **se vuelve a pedir al pasar el cursor o al
// recibir el foco**, porque es de un solo uso y caduca en minutos: para cuando
// el clic ocurre, el que hay puesto acaba de nacer. Con teclado funciona igual,
// porque `focus` hace lo mismo que `hover`.
//
// La forma es la del `Button` secundario de twenty-ui, copiada de su hoja
// (`._button_1u6dh_11`): 32 px de alto, radio `sm`, fuente `md` a peso 500,
// `gap` de `spacing[1]` y `padding` de `spacing[2]`. No se usa el componente
// porque su prop `to` renderiza un `Link` de react-router, y dentro del sandbox
// no hay router.

const Anchor = styled.a<{ $listo: boolean }>`
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: ${T.space(1)};
  height: 32px;
  padding: 0 ${T.space(2)};
  border: 1px solid ${T.border.medium};
  border-radius: ${T.border.radiusSm};
  background: transparent;
  color: ${T.font.secondary};
  font-family: inherit;
  font-size: ${T.font.md};
  font-weight: ${T.font.medium};
  text-decoration: none;
  white-space: nowrap;
  transition: background 0.1s;

  /* Atenuado mientras el enlace no está resuelto, pero SIN quitarle los
     eventos: con pointer-events none el cursor no entra, así que no se dispara
     el mouseenter que lo resuelve y el botón se queda muerto para siempre. Se
     resuelven todos al montar, así que esto dura un instante. */
  opacity: ${({ $listo }) => ($listo ? 1 : 0.6)};

  &:hover {
    background: ${T.background.transparentLight};
    color: ${T.font.primary};
  }
`;

export const ChatwootLink = ({
  label,
  href,
  onPrefetch,
}: {
  label: string;
  /** El enlace de un solo uso, ya resuelto. Sin él, el botón no responde. */
  href: string | null;
  /** Pedir uno nuevo: se llama al pasar el cursor y al recibir el foco. */
  onPrefetch: () => void;
}) => (
  <Anchor
    $listo={href !== null}
    href={href ?? undefined}
    target="_blank"
    rel="noopener noreferrer"
    onMouseEnter={onPrefetch}
    onFocus={onPrefetch}
  >
    <IconExternalLink size={ICON_SIZE.sm} />
    {label}
  </Anchor>
);
