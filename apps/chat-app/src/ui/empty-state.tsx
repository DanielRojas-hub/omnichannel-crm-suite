import { styled } from './chat-styled';
import { T } from './chat-tokens';

// EL VACÍO DE UNA LISTA O DE UN HILO
//
// Hasta Twenty 2.41 era el `AnimatedPlaceholder` de `twenty-ui`, con su
// ilustración. En 2.42 esa pieza se fue a `twenty-front`
// (`ui/feedback/empty-state`) y el paquete ya no la publica, así que aquí queda
// lo que sí se puede copiar: el título y la descripción del `EmptyState` de
// Twenty, medida por medida. La ilustración no: son imágenes del host, y
// depender de sus rutas sería atarse a algo que puede moverse sin avisar.

const Root = styled.div`
  align-items: center;
  display: flex;
  flex-direction: column;
  gap: ${T.space(2)};
  height: 100%;
  justify-content: center;
  padding: ${T.space(6)};
  text-align: center;
`;

const Title = styled.div`
  color: ${T.font.primary};
  font-size: var(--t-font-size-lg);
  font-weight: ${T.font.semiBold};
`;

const Description = styled.div`
  color: var(--t-font-color-tertiary);
  font-size: ${T.font.sm};
  font-weight: ${T.font.regular};
  line-height: var(--t-text-line-height-lg);
  max-width: 320px;
`;

export const EmptyState = ({ title, description }: { title: string; description?: string }) => (
  <Root>
    <Title>{title}</Title>
    {description ? <Description>{description}</Description> : null}
  </Root>
);
