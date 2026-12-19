import { styled } from './styled';
import { T } from './tokens';

// LA ETIQUETA PEQUEÑA DE UN CAMPO
//
// Era el `Label` de `twenty-ui`. En Twenty 2.42 es interno
// (`typography/internal`) y ya no se exporta; esta es su regla, copiada: 11 px,
// seminegrita, en el color claro del texto.
export const Label = styled.div`
  color: ${T.font.light};
  font-size: 11px;
  font-weight: ${T.font.semiBold};
`;
