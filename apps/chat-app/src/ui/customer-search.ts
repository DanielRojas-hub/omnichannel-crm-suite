// Buscar en la bandeja por el cliente, no solo por la conversación (#241, L-23).
//
// La bandeja buscaba por el nombre del contacto, el asunto, el número de la
// conversación y lo que se dijo. No por la persona del CRM —que puede llamarse
// distinto que en WhatsApp—, ni por su teléfono o su correo. Lo que no necesita
// red, aparte; las consultas están en `chat-api.ts` (`fetchCustomerMatches`).

/** Cuántas cifras finales de un teléfono se buscan: un número entero, sin el código del país ni el 0. */
export const PHONE_TAIL = 9;

/** Desde tres letras: con menos, casarían medio catálogo de clientes. */
export const MIN_CUSTOMER_SEARCH = 3;

/**
 * Qué se busca en contactos y personas. Un teléfono, por sus cifras: con
 * prefijo, con guiones o con espacios casa igual, y uno largo se queda con las
 * últimas `tail`, que no llevan ni el código del país ni el 0 del número
 * guardado. Lo demás, como texto, en nombres y correos. `null` si no merece la
 * consulta.
 */
export type CustomerSearch = { kind: 'phone'; digits: string } | { kind: 'text'; text: string };

export const customerSearchOf = (term: string, tail = PHONE_TAIL): CustomerSearch | null => {
  const trimmed = term.trim();

  if (/\d/.test(trimmed) && /^[+\d\s().-]+$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');

    if (digits.length < MIN_CUSTOMER_SEARCH) return null;

    return { kind: 'phone', digits: digits.length > tail ? digits.slice(-tail) : digits };
  }

  return trimmed.length >= MIN_CUSTOMER_SEARCH ? { kind: 'text', text: trimmed } : null;
};

/** Contactos y personas que casan: sus conversaciones entran en la búsqueda. */
export type CustomerMatches = { contactIds: string[]; personIds: string[] };
