import { getSafeUrl, linkifyText } from 'twenty-ui/utilities';

import { styled } from './chat-styled';
import { T } from './chat-tokens';

// EL TEXTO DE UN MENSAJE, CON SUS ENLACES
//
// Era el `LinkifiedText` de `twenty-ui`. En 2.42 quedó como pieza interna de
// `OverflowingTextWithTooltip` y ya no se exporta, pero sí sus dos utilidades:
// `linkifyText` parte el texto y `getSafeUrl` solo deja pasar http, https,
// mailto y tel. Esto es su misma forma, con el mismo estilo de enlace.

const Link = styled.a`
  color: ${T.color.blue};
  text-decoration: underline;

  &:hover {
    text-decoration-color: ${T.color.blue};
  }
`;

export const LinkifiedText = ({ text }: { text: string }) => {
  if (text === '') return null;

  return (
    <>
      {linkifyText(text).map((part, index) =>
        part.type === 'link' ? (
          <Link
            key={index}
            href={getSafeUrl(part.content)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
          >
            {part.content}
          </Link>
        ) : (
          part.content
        ),
      )}
    </>
  );
};
