// Lo que los `mirror-*` comparten para no duplicar filas.
//
// DOS FORMAS DE DUPLICAR, Y LAS DOS SE CIERRAN AQUÍ
//
// 1. Por borrado en suave (#29). Twenty esconde las filas borradas salvo que el
//    filtro mencione `deletedAt`, así que «buscar por id de Chatwoot» no
//    encontraba la fila borrada, el espejado la daba por nueva y creaba una
//    segunda con el mismo id. La decisión es **respetar** el borrado: se busca
//    incluyendo las borradas y, si la fila está borrada, no se toca ni se
//    recrea. Es coherente con el índice único —que Twenty crea sin cláusula
//    WHERE, o sea que cubre también las borradas— y con lo que el relleno ya
//    hacía al contar las borradas como conocidas.
//
// 2. Por carrera (#44). Los webhooks llegan en paralelo desde Sidekiq, y
//    `conversation_created` + `message_created` de una conversación nueva se
//    despachan con milisegundos de diferencia: las dos ramas consultaban, no
//    encontraban nada, y las dos creaban. Con el índice único la segunda
//    inserción falla, y ese fallo se convierte aquí en «relee y actualiza».

/**
 * El filtro que hace que Twenty devuelva **también** las filas borradas en
 * suave. Parece redundante y no lo es: sin mencionar `deletedAt`, Twenty añade
 * `deletedAt IS NULL` por su cuenta.
 */
export const includingDeleted = {
  or: [{ deletedAt: { is: 'NULL' as const } }, { deletedAt: { is: 'NOT_NULL' as const } }],
};

/**
 * ¿Falló la inserción porque otra ejecución ya creó la fila?
 *
 * El cliente de genql propaga los errores de GraphQL con un `errors` dentro; el
 * texto sale de Postgres y pasa por Twenty, así que se mira por fragmentos y no
 * por igualdad.
 */
export const isUniqueViolation = (error: unknown): boolean => {
  const messages: string[] = [];

  if (error instanceof Error && typeof error.message === 'string') {
    messages.push(error.message);
  }

  const nested = (error as { errors?: { message?: unknown }[] } | null)?.errors;

  for (const entry of nested ?? []) {
    if (typeof entry?.message === 'string') messages.push(entry.message);
  }

  return messages.some((message) =>
    /duplicate key|unique constraint|violates unique|already exists|DUPLICATE/i.test(message),
  );
};

/**
 * Crea, y si la inserción choca con el índice único porque otra ejecución se
 * adelantó, relee en vez de fallar. `reread` decide qué devolver con lo que
 * encuentre: normalmente el id de la fila que creó la otra, o `null` si esa
 * fila está borrada. Cualquier otro error se propaga tal cual.
 *
 * Es el mismo movimiento que hacen la conversación y el mensaje, sacado a un
 * sitio para que los catálogos —bandeja, contacto, equipo, etiqueta— no lo
 * copien cuatro veces ni, peor, se lo salten: con el índice único puesto, un
 * `create` sin esto falla en la carrera que el índice existe para cerrar.
 */
export const createUnlessRaced = async <T>(
  create: () => Promise<T>,
  reread: () => Promise<T>,
): Promise<T> => {
  try {
    return await create();
  } catch (caught) {
    if (!isUniqueViolation(caught)) throw caught;

    return reread();
  }
};
