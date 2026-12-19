import { ICON_SIZE, ICON_STROKE } from './chat-tokens';

// El micrófono se dibuja aquí: el paquete `twenty-ui` que usa la app no exporta
// `IconMicrophone` —está en su catálogo interno, no entre los iconos con
// nombre—. Es el mismo trazo de Tabler que usa el botón de dictado del chat de
// IA de Twenty.
// `size` y `stroke` entran como `string | number` porque esa es la firma de un
// icono de twenty-ui —el tema los pasa como `var(--t-icon-size-md)`, que es la
// trampa nº 2 de docs/design-backlog.md—. Aquí llegan como número: quien lo
// monta es `LightIconButton`, que usa las constantes.
export const MicrophoneIcon = ({
  size = ICON_SIZE.md,
  stroke = ICON_STROKE.md,
}: {
  size?: string | number;
  stroke?: string | number;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M9 5a3 3 0 0 1 3 -3a3 3 0 0 1 3 3v5a3 3 0 0 1 -3 3a3 3 0 0 1 -3 -3z" />
    <path d="M5 10a7 7 0 0 0 14 0" />
    <path d="M8 21l8 0" />
    <path d="M12 17l0 4" />
  </svg>
);

