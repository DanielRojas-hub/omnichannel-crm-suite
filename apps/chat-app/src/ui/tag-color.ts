// El chip de una etiqueta con su color de Chatwoot: el hex tal cual, y el texto
// en negro o en blanco, el que mejor se lea encima (luminancia relativa de la
// WCAG). Un color que no es un hex no pinta nada: el chip vuelve al de siempre.
//
// Van como valores y no como variables CSS: son colores de Chatwoot, no del
// tema, y así el chip se ve igual en los dos lados.

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

const channel = (value: number): number => {
  const unit = value / 255;

  return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
};

export const labelChipColors = (hex: string | null | undefined): { background: string; text: string } | null => {
  const match = HEX.exec((hex ?? '').trim());

  if (!match) return null;

  const digits = match[1].length === 3 ? [...match[1]].map((digit) => digit + digit).join('') : match[1];
  const [r, g, b] = [0, 2, 4].map((start) => parseInt(digits.slice(start, start + 2), 16));
  const luminance = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  // El texto que más contraste da: el negro sobre un fondo claro, el blanco sobre uno oscuro.
  const contrastWithBlack = (luminance + 0.05) / 0.05;
  const contrastWithWhite = 1.05 / (luminance + 0.05);

  return { background: `#${digits.toLowerCase()}`, text: contrastWithBlack >= contrastWithWhite ? '#000000' : '#ffffff' };
};
