// Buscar dentro de lo que se dijo (#13). Lo que no necesita red, aparte.

/**
 * Desde dos letras. Con una, casarían casi todos los mensajes y la lista
 * dejaría de ser una respuesta; el nombre y el número se siguen buscando igual.
 */
export const MIN_CONTENT_SEARCH = 2;

/** El texto que se busca en los mensajes, o `null` si no merece la consulta. */
export const contentSearchTerm = (term: string): string | null => {
  const texto = term.trim();

  return texto.length >= MIN_CONTENT_SEARCH ? texto : null;
};

/** Los ids de conversación de los mensajes que casan, sin repetir y en su orden. */
export const conversationIdsOf = (nodes: { chatConversationId?: string | null }[]): string[] => [
  ...new Set(
    nodes
      .map((node) => node.chatConversationId)
      .filter((id): id is string => typeof id === 'string' && id !== ''),
  ),
];
