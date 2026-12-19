import { type ReactNode } from 'react';
import { Card, CardContent } from 'twenty-ui/primitives/surfaces';

import { styled } from 'src/ui/chat-styled';
import { Label } from 'src/ui/label';
import { T } from 'src/ui/chat-tokens';

// LA FILA DE UNA LISTA DE AJUSTES, COPIADA DE TWENTY
//
// `Card` y `CardContent` sí los publica `twenty-ui`, pero la fila que Twenty
// mete dentro —`SettingsListItemCardContent`— vive en `twenty-front` y no se
// exporta. Así que se copia, medida por medida, de
// `twenty-front/src/modules/settings/components/SettingsListItemCardContent.tsx`:
//
//   alto `spacing[10]`, padding `spacing[2]` con `spacing[3]` a la izquierda,
//   `gap: spacing[2]`, cuerpo a `font-size: md` y `font-weight: medium`,
//   la descripción en `font.color.light` y peso `regular`.
//
// Y con su regla de reparto, que es la parte que no se ve pero importa: la fila
// tiene alto fijo, así que **la descripción cede antes que la etiqueta**. Base
// cero (`flex: 1 1 0`) para que solo ocupe lo que la etiqueta deje, y las dos
// recortan con elipsis en vez de envolver fuera de la fila.
//
// Antes esto era un `grid` propio de tres columnas con `minmax(180px, 1fr) 2fr
// auto`, que no se parecía a ninguna lista de ajustes de Twenty y además
// envolvía el texto en pantallas estrechas.

/**
 * El alto y el padding van sobre **el propio `CardContent`**, con `> div`, que
 * es como lo hace Twenty en `SettingsListItemCardContent`. Metiendo una fila
 * *dentro* del `CardContent` se suman los dos paddings y la fila pasaba de 40 px
 * a 56: por eso se veía tan aireada al lado de las suyas.
 */
const StyledRow = styled.div`
  > div {
    align-items: center;
    box-sizing: border-box;
    display: flex;
    font-size: ${T.font.md};
    font-weight: ${T.font.medium};
    gap: ${T.space(2)};
    height: ${T.space(10)};
    padding: ${T.space(2)};
    padding-left: ${T.space(3)};
  }

  svg {
    flex-shrink: 0;
  }
`;

const StyledContent = styled.div`
  align-items: center;
  display: flex;
  flex: 1 1 0;
  gap: ${T.space(1)};
  min-width: 0;
  overflow: hidden;
`;

const StyledLabel = styled.span`
  flex: 0 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledDescription = styled.span`
  color: ${T.font.light};
  flex: 1 1 0;
  font-weight: ${T.font.regular};
  line-height: ${T.lineHeight.lg};
  min-width: 0;
  overflow: hidden;
  padding-left: ${T.space(1)};
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledRight = styled.div`
  align-items: center;
  display: flex;
  flex-shrink: 0;
  gap: ${T.space(1)};
`;

export type SettingsRow = {
  /** Número en Chatwoot, uuid en Twenty: la lista no tiene por qué elegir. */
  key: string | number;
  label: string;
  description?: string;
  /** El hueco del icono, que en la fila de Twenty es `LeftIcon`. */
  left?: ReactNode;
  right?: ReactNode;
};

/** Una fila de ajustes: nombre, para qué sirve, y su estado a la derecha. */
export const SettingsListRow = ({
  label,
  description,
  left,
  right,
  divider,
}: Omit<SettingsRow, 'key'> & { divider: boolean }) => (
  <StyledRow>
    <CardContent divider={divider}>
      {left}
      <StyledContent>
        <StyledLabel>{label}</StyledLabel>
        {description !== undefined && <StyledDescription>{description}</StyledDescription>}
      </StyledContent>
      {right !== undefined && <StyledRight>{right}</StyledRight>}
    </CardContent>
  </StyledRow>
);

/** La lista entera, con el divisor entre filas que pone Twenty y no un borde nuestro. */
export const SettingsList = ({ rows }: { rows: SettingsRow[] }) => (
  <Card>
    {rows.map((row, index) => (
      <SettingsListRow
        key={row.key}
        label={row.label}
        description={row.description}
        left={row.left}
        right={row.right}
        divider={index < rows.length - 1}
      />
    ))}
  </Card>
);

/**
 * La columna de la página de ajustes, con la forma que le da Twenty.
 *
 * Copiada de `SettingsPageContainer.tsx`: **una** columna, `max-width: 760px`,
 * centrada, y `spacing[8]` entre secciones. No hay tramo de tablet a propósito
 * —Twenty tiene un solo corte, `MOBILE_VIEWPORT`— y por debajo de él la columna
 * suelta el ancho, que es todo el responsive que esta pantalla necesita.
 */
export const SettingsColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${T.space(8)};
  margin: 0 auto;
  max-width: 760px;
  width: 100%;
  color: ${T.font.primary};
  font-size: ${T.font.md};

  @media (max-width: 768px) {
    width: unset;
  }
`;

/**
 * Una fila de botones al pie de una sección, separada de lo que tiene encima.
 *
 * Sin el margen, el botón quedaba pegado al borde de la tarjeta de arriba o a
 * la última fila de campos, y se leía como parte de ellos.
 */
export const SettingsActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${T.space(2)};
  margin-top: ${T.space(3)};
`;

/**
 * Una fila de campos de ajustes: etiqueta arriba, control debajo, pista al pie.
 *
 * La etiqueta es `Label` de `twenty-ui/typography`, que es la que Twenty usa
 * encima de un control; antes era un `div` nuestro en mayúsculas que no se
 * parecía a ninguna.
 *
 * `flex: 1 1 220px` y `flex-wrap`: los campos se reparten la fila mientras
 * quepan y se apilan cuando no, así que en un teléfono quedan uno debajo de otro
 * sin necesidad de una consulta de medios propia.
 */
export const SettingsFields = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${T.space(3)};
`;

const StyledField = styled.label`
  display: flex;
  flex-direction: column;
  flex: 1 1 220px;
  gap: ${T.space(1)};
  min-width: 0;
`;

export const SettingsField = ({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: ReactNode;
}) => (
  <StyledField>
    <Label>{label}</Label>
    {children}
    {hint}
  </StyledField>
);
