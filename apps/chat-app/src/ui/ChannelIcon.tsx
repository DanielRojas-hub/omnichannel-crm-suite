import { getIconTileColorShades } from 'twenty-ui/components';

import { styled } from './chat-styled';
import { IconMail, IconMessage } from 'twenty-ui/icon';

import { ICON_SIZE, ICON_STROKE } from './chat-tokens';

// EL CANAL, DIBUJADO
//
// En la fila de la bandeja el canal ocupaba una línea entera de texto
// —«WhatsApp · WhatsApp Twilio»— que además era el dato menos decisivo de la
// tarjeta. Como icono cabe al lado de la hora y no le quita sitio a nada.
//
// POR QUÉ ESTÁN DIBUJADOS AQUÍ
//
// `twenty-ui` exporta 453 iconos y **ninguno es de marca de mensajería**: no hay
// WhatsApp, ni Telegram, ni Instagram, ni Facebook (sí hay `IconMail` y
// `IconMessage`, que son los que se usan abajo para email y SMS). Es el mismo
// caso que el micrófono del composer, y se resuelve igual.
//
// Los trazos son **los de Tabler**, copiados de
// `@tabler/icons/icons/outline/brand-*.svg`, que es exactamente la fuente de la
// que salen los iconos de Twenty: `twenty-ui` depende de `@tabler/icons-react`.
// Así que no se parecen a los de Twenty, **son** los de Twenty.
//
// La firma es la de un icono suyo —`size` y `stroke` como `string | number`,
// porque el tema los pasa como `var(--t-icon-size-md)`— para poder pasárselos a
// cualquier componente que acepte un `Icon`.

type IconoProps = { size?: string | number; stroke?: string | number };

const Glifo = ({
  size = ICON_SIZE.sm,
  stroke = ICON_STROKE.md,
  children,
}: IconoProps & { children: React.ReactNode; title?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
    // Decorativo (#239): el nombre del canal lo lleva el `span` que lo envuelve,
    // con la bandeja. Como texto: el puente deja vacío un booleano.
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

const IconWhatsapp = (props: IconoProps) => (
  <Glifo {...props} title="WhatsApp">
    <path d="M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9" />
    <path d="M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1" />
  </Glifo>
);

const IconTelegram = (props: IconoProps) => (
  <Glifo {...props} title="Telegram">
    <path d="M15 10l-4 4l6 6l4 -16l-18 7l4 2l2 6l3 -4" />
  </Glifo>
);

const IconInstagram = (props: IconoProps) => (
  <Glifo {...props} title="Instagram">
    <path d="M4 8a4 4 0 0 1 4 -4h8a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-8a4 4 0 0 1 -4 -4l0 -8" />
    <path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" />
    <path d="M16.5 7.5v.01" />
  </Glifo>
);

const IconFacebook = (props: IconoProps) => (
  <Glifo {...props} title="Facebook">
    <path d="M7 10v4h3v7h4v-7h3l1 -4h-4v-2a1 1 0 0 1 1 -1h3v-4h-3a5 5 0 0 0 -5 5v2h-3" />
  </Glifo>
);

/** El icono de cada canal. Email y SMS salen del catálogo de Twenty. */
export const ChannelIcon = ({
  channel,
  title,
  size,
}: {
  channel: string | null;
  /** Lo que dice al pasar el cursor: el canal **y** la bandeja, que ya no se leen. */
  title: string;
  size?: number;
}) => {
  const props = { size: size ?? ICON_SIZE.sm };

  // El canal se lee una vez, por su nombre, y el dibujo no se anuncia (#239).

  switch (channel) {
    case 'WHATSAPP':
      return <span title={title} role="img" aria-label={title}><IconWhatsapp {...props} /></span>;
    case 'TELEGRAM':
      return <span title={title} role="img" aria-label={title}><IconTelegram {...props} /></span>;
    case 'INSTAGRAM':
      return <span title={title} role="img" aria-label={title}><IconInstagram {...props} /></span>;
    case 'FACEBOOK':
      return <span title={title} role="img" aria-label={title}><IconFacebook {...props} /></span>;
    case 'EMAIL':
      return <span title={title} role="img" aria-label={title}><IconMail {...props} /></span>;
    default:
      // SMS y lo que Chatwoot traiga que no conozcamos: el globo de mensaje, que
      // es lo que Twenty usa para «esto es una conversación».
      return <span title={title} role="img" aria-label={title}><IconMessage {...props} /></span>;
  }
};

/**
 * EL COLOR DE CADA CANAL, EN LA PALETA DE TWENTY
 *
 * No son los hexadecimales de cada marca: son el color de la paleta de Twenty
 * que más se le acerca, que es lo que hace que la bandeja siga pareciendo parte
 * del CRM y no un collage de logos. Verde WhatsApp, celeste Telegram, rosa
 * Instagram, azul Facebook; el correo en gris y lo que no conocemos en
 * turquesa.
 *
 * Los tres tonos —fondo, borde e icono— los calcula `getIconTileColorShades`,
 * que es la misma función que usa `TintedIconTile`: no los elegimos nosotros.
 */
const COLOR_DEL_CANAL: Record<string, string> = {
  WHATSAPP: 'green',
  TELEGRAM: 'sky',
  INSTAGRAM: 'pink',
  FACEBOOK: 'blue',
  EMAIL: 'gray',
  SMS: 'turquoise',
};

/**
 * El color del icono va en una hoja de estilos y **no** en `style={{ … }}`: los
 * tonos son cadenas `var(--t-color-…)` y el puente del sandbox descarta los
 * `var(...)` de los estilos inline (ver chat-styled.ts). Con `style` el icono
 * salía del color que hubiera heredado, que es el fallo silencioso de siempre.
 */
const Tinte = styled.span<{ $color: string }>`
  display: flex;
  color: ${({ $color }) => $color};
`;

/**
 * El cuadro tintado de Twenty, con su regla (`StyledTintedIconTileContainer`):
 * centrado, radio pequeño y borde de un píxel. Hasta 2.41 lo daba `twenty-ui`
 * con sus props; en 2.42 es interno, y además pinta los colores como variables
 * en `style`, que el sandbox descarta. Así que la regla va aquí, en la hoja.
 */
const Cuadro = styled.div<{ $fondo: string; $borde: string }>`
  align-items: center;
  background-color: ${({ $fondo }) => $fondo};
  border: 1px solid ${({ $borde }) => $borde};
  border-radius: var(--t-border-radius-sm);
  box-sizing: border-box;
  display: flex;
  flex-shrink: 0;
  height: 24px;
  justify-content: center;
  width: 24px;
`;

/**
 * El canal en el sitio del avatar, dentro del cuadro de Twenty.
 *
 * Los tres tonos salen de `getIconTileColorShades`, como en `TintedIconTile`.
 * Lo que no se usa es `TintedIconTile` entero, porque pinta el icono del tamaño
 * del cuadro: aquí hace falta un icono de 14 dentro de un cuadro de 24.
 *
 * Y el tamaño va **siempre por prop**: si se deja al componente, lo saca de
 * `theme.icon.size`, que dentro del sandbox es la cadena `var(--t-icon-size-md)`
 * y revienta el SVG a 179 px (docs/front-sonda-componentes.md §2).
 *
 * Sustituye a la inicial del contacto. El nombre ya está a la derecha, en letra
 * grande; la inicial repetía eso y el canal no estaba en ninguna parte salvo en
 * una línea de texto al pie de la tarjeta.
 */
export const ChannelAvatar = ({
  channel,
  title,
}: {
  channel: string | null;
  title: string;
}) => {
  const tonos = getIconTileColorShades(COLOR_DEL_CANAL[channel ?? ''] ?? 'turquoise');

  return (
    <Cuadro $fondo={tonos.backgroundColor} $borde={tonos.borderColor}>
      <Tinte $color={tonos.iconColor}>
        <ChannelIcon channel={channel} title={title} size={14} />
      </Tinte>
    </Cuadro>
  );
};
