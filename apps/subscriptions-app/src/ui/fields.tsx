import { Label } from './label';
import { styled } from './styled';
import { T } from './tokens';

// Controles de formulario compartidos por la bandeja y el panel de ajustes.
//
// Nacieron en ChatActions.tsx y se sacaron aquí cuando el panel de ajustes
// migró al sistema de diseño (#53): dos copias del mismo `<select>` se separan
// en el primer retoque, y el panel es justo la pantalla donde un administrador
// conecta y borra canales, así que conviene que se vea como el resto.
//
// Todo va en una hoja de estilos y no en `style={{ … }}` por lo que explica
// styled.ts: el sandbox descarta los `var(...)` de los estilos inline.

export const Block = styled.div`
  margin-bottom: ${T.space(3)};
`;

// La etiqueta de un control es el `Label` de Twenty (`./label`): color `light`
// y peso `semiBold`, **sin mayúsculas**. La nuestra era xxs y en mayúsculas, que
// es una forma que Twenty no usa en ningún sitio.
const LabelRow = styled.div`
  margin-bottom: ${T.space(1)};
`;

export const BlockLabel = ({ children }: { children: React.ReactNode }) => (
  <LabelRow>
    <Label>{children}</Label>
  </LabelRow>
);

/*
 * 32 px de alto, que es el input por defecto de Twenty: su `TextInput` define
 * xs 20, sm 24, md 28 y, sin variante, 32 — la misma altura que sus botones, y
 * por eso un campo y un botón en la misma fila quedan alineados. Los nuestros
 * medían 26 y 28, que no es ninguna de las cuatro.
 */
export const Select = styled.select`
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 ${T.space(2)};
  border-radius: ${T.border.radiusSm};
  border: 1px solid ${T.border.medium};
  background-color: ${T.background.primary};
  color: ${T.font.primary};
  font-size: ${T.font.md};
  font-family: inherit;
`;

export const TextInput = styled.input`
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 ${T.space(2)};
  border-radius: ${T.border.radiusSm};
  border: 1px solid ${T.border.medium};
  background-color: ${T.background.primary};
  color: ${T.font.primary};
  font-size: ${T.font.md};
  font-family: inherit;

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
  /* What cannot be read is marked on the field itself, not only in the notice at
   * the foot (#225). Given as the text 'true': the sandbox passes a boolean
   * attribute on empty, and an empty one would not match. */
  &[aria-invalid='true'] {
    border-color: ${T.font.danger};
  }

  &:-webkit-autofill,
  &:-webkit-autofill:hover,
  &:-webkit-autofill:focus {
    -webkit-box-shadow: 0 0 0 1000px ${T.background.primary} inset;
    -webkit-text-fill-color: ${T.font.primary};
    caret-color: ${T.font.primary};
    transition: background-color 100000s ease-in-out 0s;
  }
`;

export const Muted = styled.span`
  color: ${T.font.light};
  font-size: ${T.font.md};
`;

export const Hint = styled.div`
  color: ${T.font.light};
  font-size: ${T.font.xs};
`;

/** A hint that asks for a second look before saving: orange, like Twenty's warnings. */
export const HintWarning = styled.div`
  color: ${T.color.orange};
  font-size: ${T.font.xs};
`;

/** Etiqueta encima de un control, apilados. Es la forma del panel lateral. */
export const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <Block>
    <BlockLabel>{label}</BlockLabel>
    {children}
  </Block>
);
