import { Section } from 'twenty-ui/components';

// EL TÍTULO DE UNA SECCIÓN DE AJUSTES
//
// Es `Section.Header` de `twenty-ui` 2.42 (el `H2Title` de antes), con una
// diferencia a propósito: la descripción entra como nodo y no como texto. Con
// texto, la pinta con `OverflowingTextWithTooltip`, recortada a cinco líneas, y
// el tooltip que se abre al pasar por encima tira el componente en el sandbox
// (tests/unit/sin-tooltips-de-base-ui.test.ts). Como nodo la pinta entera y sin
// tooltip, que es como se veía con `H2Title`.
export const SectionHeader = ({ title, description }: { title: string; description?: string }) => (
  <Section.Header title={title} description={description ? <span>{description}</span> : undefined} />
);
