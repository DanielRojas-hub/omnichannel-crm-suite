/**
 * Se queda solo con los campos que cambian de verdad.
 *
 * Hace falta porque Twenty apunta en el timeline **todo campo presente en el
 * update**, cambie o no su valor. Sin filtrar, cada evento de Chatwoot —y llegan
 * varios por mensaje— dejaba una entrada «actualizó 3 campos» con exactamente
 * los mismos valores de antes. En una conversación tranquila son once entradas
 * en veinte minutos; en una bandeja activa, el historial real queda enterrado
 * bajo el ruido.
 *
 * Comparar es además más barato que escribir: si nada cambió, no se hace la
 * mutación.
 */
/**
 * Los vacíos que son el mismo vacío para el espejo: `null`, `undefined`, `''`,
 * `[]` y `{}`.
 *
 * No es criterio propio, es lo que hace Twenty al leer: un TEXT nulo sale de la
 * API como `''` y un ARRAY nulo como `[]`
 * (`twenty-orm/utils/format-result.util.ts`). Comparar el `null` que el espejo
 * quiere escribir con el `''` que devolvió la API daba «cambió» en cada pasada:
 * se escribía `null`, la base guardaba `NULL` y la lectura siguiente volvía a
 * traer `''`. Medido en `tcs`: un barrido sin cambios reescribía la bandeja de
 * Telegram y las cinco conversaciones del listado (#111). `delivery.ts` ya lo
 * había sorteado a mano escribiendo `''` en vez de `null`.
 *
 * `{}` entra por lo mismo en los RAW_JSON: `content_attributes: {}` frente a un
 * nulo ya había dejado sin señal el estado de entrega una vez.
 */
const isEmpty = (value: unknown): boolean =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0) ||
  (typeof value === 'object' && !Array.isArray(value) && Object.keys(value as object).length === 0);

/**
 * JSON con las claves ordenadas, a cualquier profundidad. `jsonb` no conserva el
 * orden en que llegaron las claves, así que el mismo objeto de Chatwoot y el que
 * devuelve la base pueden serializarse distinto sin ser distintos.
 */
const stableStringify = (value: unknown): string =>
  JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(
          Object.entries(inner as Record<string, unknown>).sort(([left], [right]) =>
            left < right ? -1 : left > right ? 1 : 0,
          ),
        )
      : inner,
  );

const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (isEmpty(a) || isEmpty(b)) return isEmpty(a) && isEmpty(b);

  // Las fechas viajan como ISO y vuelven de Postgres con otra precisión, así que
  // compararlas como cadenas daría siempre "cambió".
  if (a instanceof Date || b instanceof Date) {
    return new Date(a as string).getTime() === new Date(b as string).getTime();
  }

  if (typeof a === 'string' && typeof b === 'string') {
    const timeA = Date.parse(a);
    const timeB = Date.parse(b);

    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && a.includes('T')) {
      return timeA === timeB;
    }

    return a === b;
  }

  if (typeof a === 'object' && typeof b === 'object') {
    return stableStringify(a) === stableStringify(b);
  }

  return false;
};

export const onlyChanged = <T extends Record<string, unknown>>(
  desired: T,
  existing: Record<string, unknown> | null,
): Partial<T> => {
  if (!existing) return desired;

  const changed: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(desired)) {
    if (!sameValue(value, existing[key])) changed[key] = value;
  }

  return changed as Partial<T>;
};
