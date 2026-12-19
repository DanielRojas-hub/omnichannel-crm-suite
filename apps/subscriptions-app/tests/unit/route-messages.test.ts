import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { ROUTE_WORDS, sayRoute, sayWarnings } from 'src/ui/route-messages';

// Lo que dicen las rutas, en el idioma de quien mira. Las rutas mandan su texto
// en inglés y, al lado, un código con sus valores (handlers/messages.ts); la
// página lo dice con `t`. Lo que se prueba: que cada frase tiene español, que
// llega al catálogo, y cómo se rellenan los valores.

const catalog = JSON.parse(readFileSync(new URL('../../locales/es-ES.json', import.meta.url), 'utf8')) as Record<string, unknown>;

/** Un `t` de mentira: el mensaje inglés con sus valores puestos. */
const t = ((descriptor: string | { message: string }, values: Record<string, string | number> = {}) =>
  (typeof descriptor === 'string' ? descriptor : descriptor.message).replace(/\{(\w+)\}/g, (_, key: string) =>
    String(values[key] ?? `{${key}}`),
  )) as Parameters<typeof sayRoute>[0];

describe('el catálogo', () => {
  test('cada frase tiene su español', () => {
    for (const word of ROUTE_WORDS) {
      const spanish = catalog[word.message];

      assert.ok(typeof spanish === 'string' && spanish.trim() !== '', `«${word.message}» sin español`);
    }
  });

  test('el formulario de alta las nombra todas: el extractor solo lee los componentes', () => {
    const form = readFileSync(new URL('../../src/front-components/forms/onboard.front-component.tsx', import.meta.url), 'utf8');
    const named = new Set([...form.matchAll(/msg\('([^']*)'\)/g)].map((match) => match[1]));

    for (const word of ROUTE_WORDS) assert.ok(named.has(word.message), `falta «${word.message}»`);
  });
});

describe('sayRoute', () => {
  test('dice el tipo de registro que ya no existe', () => {
    assert.equal(
      sayRoute(t, { code: 'NOT_FOUND', params: { thing: 'PACKAGE' } }, 'Package p-1 not found'),
      'The package no longer exists; it may have been deleted.',
    );
  });

  test('la etapa, con su nombre; sin etapa, se dice', () => {
    assert.equal(
      sayRoute(t, { code: 'ONLY_LEAD_CAN_BE_LOST', params: { stage: 'ACTIVE' } }, null),
      'Only a lead can be marked as lost; this customer is in «Active».',
    );
    assert.match(sayRoute(t, { code: 'ONLY_LEAD_CAN_BE_LOST', params: { stage: '' } }, null) ?? '', /«no stage»/);
  });

  test('las listas de precio por su nombre, y un cliente sin nombre como «el cliente»', () => {
    assert.equal(
      sayRoute(t, { code: 'TIER_MISMATCH', params: { packageTier: 'DISCOUNT', customer: '', customerTier: 'STANDARD' } }, null),
      'The package is on the Discount list, but the customer is on the Standard list.',
    );
    assert.equal(
      sayRoute(t, { code: 'PENDING_REUSED', params: { customer: 'Ana QA', service: '' } }, null),
      'There already was a pending subscription to this service for Ana QA; that one was used.',
    );
  });

  test('un código que la página no conoce, o ninguno, deja el texto de la ruta', () => {
    assert.equal(sayRoute(t, { code: 'SOMETHING_NEW' as never }, 'the route says so'), 'the route says so');
    assert.equal(sayRoute(t, { code: 'toString' as never }, 'the route says so'), 'the route says so', 'no se cuela nada del prototipo');
    assert.equal(sayRoute(t, null, 'the route says so'), 'the route says so');
    assert.equal(sayRoute(t, null, null), null);
  });
});

describe('en español, con el catálogo', () => {
  /** El `t` de una página en es-ES: la traducción del catálogo, con sus valores puestos. */
  const tEs = ((descriptor: string | { message: string }, values: Record<string, string | number> = {}) => {
    const english = typeof descriptor === 'string' ? descriptor : descriptor.message;
    const spanish = typeof catalog[english] === 'string' ? (catalog[english] as string) : english;

    return spanish.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
  }) as Parameters<typeof sayRoute>[0];

  test('la etapa, la lista de precio y el tipo de registro, dichos en español', () => {
    assert.equal(
      sayRoute(tEs, { code: 'ONLY_LEAD_CAN_BE_LOST', params: { stage: 'ACTIVE' } }, null),
      'Solo un lead se puede marcar como perdido; este cliente está en «Activo».',
    );
    assert.equal(
      sayRoute(tEs, { code: 'TIER_MISMATCH', params: { packageTier: 'STANDARD', customer: 'Ana QA', customerTier: 'DISCOUNT' } }, null),
      'El paquete es de la lista Estándar, pero Ana QA está en la lista Descuento.',
    );
    assert.equal(sayRoute(tEs, { code: 'NOT_FOUND', params: { thing: 'SUBSCRIPTION' } }, null), 'La suscripción ya no existe; puede que se haya borrado.');
    assert.equal(sayRoute(tEs, { code: 'AMOUNT_UNREADABLE' }, 'the amount cannot be read'), 'No se puede leer el importe; se escribe así: 1.000,50.');
  });
});

describe('sayWarnings', () => {
  test('los avisos de un éxito, cada uno en su idioma, en una línea', () => {
    assert.equal(
      sayWarnings(
        t,
        [
          { code: 'ACTIVE_EXISTS', params: { customer: 'Ana QA', service: 'IPTV' } },
          { code: 'TIER_MISMATCH', params: { packageTier: 'STANDARD', customer: 'Ana QA', customerTier: 'DISCOUNT' } },
        ],
        'english',
      ),
      'There already is an active subscription to IPTV for Ana QA; a second one was created. · The package is on the Standard list, but Ana QA is on the Discount list.',
    );
  });

  test('sin códigos que conozca, el texto de la ruta', () => {
    assert.equal(sayWarnings(t, [], 'english'), 'english');
    assert.equal(sayWarnings(t, [{ code: 'SOMETHING_NEW' as never }], 'english'), 'english');
    assert.equal(sayWarnings(t, [], null), null);
  });
});
