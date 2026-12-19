import type { KeyboardEvent } from 'react';

// LO QUE UN DIV QUE SE PULSA NECESITA PARA EL TECLADO (#239)
//
// Filas, pestañas, chips y la franja de avisos de la bandeja eran `div` con
// `onClick`: el Tab se los saltaba, e Intro no hacía nada. Con esto Tab llega,
// Intro y Espacio pulsan, y un lector de pantalla sabe que es un botón.
//
// Solo cuando la tecla es suya: una fila con chips dentro no se abre con el
// Intro de un chip. Los estados van como texto, no como booleano: el puente del
// sandbox deja vacío un atributo booleano (`aria-pressed=""`).

export const pressable = (onPress: () => void, { pressed }: { pressed?: boolean } = {}) => ({
  role: 'button' as const,
  tabIndex: 0,
  ...(pressed === undefined ? {} : { 'aria-pressed': pressed ? ('true' as const) : ('false' as const) }),
  onKeyDown: (event: Pick<KeyboardEvent, 'key' | 'target' | 'currentTarget' | 'preventDefault'>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    onPress();
  },
});
