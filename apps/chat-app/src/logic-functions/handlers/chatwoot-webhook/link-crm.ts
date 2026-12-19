import { CoreApiClient } from 'twenty-client-sdk/core';

import type { ChatwootContact } from './types';

// Dominios de correo que no identifican a ninguna empresa. Sin esta lista, el
// primer contacto de Gmail engancharía la conversación a cualquier "empresa"
// que alguien hubiera dado de alta con ese dominio, y a partir de ahí todas.
const PUBLIC_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'msn.com',
  'yahoo.com',
  'yahoo.es',
  'icloud.com',
  'me.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'gmx.com',
  'zoho.com',
  'mail.com',
  'yandex.com',
]);

export const normalizePhone = (phone: string | undefined): string | null => {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, '');

  return digits.length >= 8 ? digits : null;
};

const emailDomain = (email: string | undefined): string | null => {
  const at = email?.trim().toLowerCase().split('@');

  if (!at || at.length !== 2 || at[1] === '') return null;

  return at[1];
};

/**
 * El host de la URL que Twenty guarda como dominio de la empresa, sin esquema
 * ni `www.`, o `null` si no hay nada que se parezca a un host.
 *
 * `primaryLinkUrl` guarda una URL entera (`https://www.acme.com`), así que no se
 * puede comparar con el dominio de un email con `eq`. Y con `ilike %acme.com%`
 * —que es lo que se hacía— `acme.com` casaba con `notacme.com`, `acme.com.ar` y
 * `acme.company` (#49). Una sola coincidencia equivocada enlaza la conversación
 * a una empresa que no es, y ese enlace lo hereda la ficha de esa empresa.
 *
 * Exportada porque es pura y es lo que separa un enlace bueno de uno falso.
 */
export const domainOfUrl = (url: string | null | undefined): string | null => {
  const trimmed = url?.trim().toLowerCase() ?? '';

  if (trimmed === '') return null;

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const host = new URL(withScheme).hostname.replace(/^www\./, '');

    return host === '' ? null : host;
  } catch {
    return null;
  }
};

/**
 * De lo que devolvió el `ilike`, solo lo que tiene **exactamente** ese host.
 */
export const companiesWithDomain = <
  T extends { domainName?: { primaryLinkUrl?: string | null } | null },
>(
  rows: T[],
  domain: string,
): T[] => rows.filter((row) => domainOfUrl(row.domainName?.primaryLinkUrl) === domain);

/**
 * Resolución de persona. La regla es **no adivinar**: si hay más de un
 * candidato se deja sin enlazar y decide el agente con un clic. Un enlace
 * equivocado ensucia el CRM de una forma que después nadie sabe deshacer.
 *
 * El cruce por teléfono compara los últimos 9 dígitos porque los dos sistemas
 * lo guardan distinto: Chatwoot `+58NUMERO`, Twenty `NUMERO` con el
 * prefijo en otro campo.
 */
export const findPersonId = async (
  client: CoreApiClient,
  contact: ChatwootContact | undefined,
): Promise<string | null> => {
  if (!contact) return null;

  const email = contact.email?.trim().toLowerCase();
  const phone = normalizePhone(contact.phone_number);

  for (const filter of [
    email ? { emails: { primaryEmail: { ilike: email } } } : null,
    phone
      ? { phones: { primaryPhoneNumber: { ilike: `%${phone.slice(-9)}%` } } }
      : null,
  ]) {
    if (!filter) continue;

    const result = await client.query({
      people: {
        __args: { filter, first: 2 },
        edges: { node: { id: true } },
      },
    });

    const matches = result.people?.edges ?? [];

    if (matches.length === 1) return matches[0].node.id;
    if (matches.length > 1) return null; // ambiguo: que decida una persona
  }

  return null;
};

/**
 * Empresa por dominio del email. Cierra el hueco que ESQUEMA §5 prometía y que
 * nunca se construyó: hasta ahora una conversación se enlazaba a la persona
 * pero jamás a su empresa, que en un CRM B2B es la mitad del contexto.
 *
 * Se busca **primero** la empresa de la persona ya enlazada, que es un dato
 * afirmado por alguien, y solo si no la hay se recurre al dominio, que es una
 * deducción. Misma regla que arriba: ambiguo significa vacío.
 */
export const findCompanyId = async (
  client: CoreApiClient,
  contact: ChatwootContact | undefined,
  personId: string | null,
): Promise<string | null> => {
  // Interruptor para workspaces donde Company está desactivada (el de
  // suscripciones: allí la única empresa es la plataforma, que es un objeto
  // propio). Sin él, cada webhook de conversación pagaría una consulta
  // `companies` por un valor que nunca puede existir. No es un try/catch: la
  // consulta sigue funcionando con el objeto desactivado, solo sobra.
  if (process.env.CHAT_DISABLE_COMPANY_LINK === 'true') return null;

  if (personId) {
    const person = await client.query({
      person: {
        __args: { filter: { id: { eq: personId } } },
        companyId: true,
      },
    });

    const fromPerson = person.person?.companyId;

    if (fromPerson) return fromPerson;
  }

  const domain = emailDomain(contact?.email);

  if (!domain || PUBLIC_EMAIL_DOMAINS.has(domain)) return null;

  // El `ilike` es solo la criba barata del lado del servidor: trae candidatos,
  // y aquí se comparan por host exacto. Se piden más de dos porque entre los
  // candidatos pueden venir varios falsos —`acme.com.ar`, `notacme.com`— y el
  // bueno detrás de ellos.
  const result = await client.query({
    companies: {
      __args: {
        filter: { domainName: { primaryLinkUrl: { ilike: `%${domain}%` } } },
        first: 20,
      },
      edges: { node: { id: true, domainName: { primaryLinkUrl: true } } },
    },
  });

  const candidates = ((result.companies?.edges ?? []) as {
    node: { id: string; domainName?: { primaryLinkUrl?: string | null } | null };
  }[]).map((edge) => edge.node);

  const matches = companiesWithDomain(candidates, domain);

  return matches.length === 1 ? matches[0].id : null;
};
