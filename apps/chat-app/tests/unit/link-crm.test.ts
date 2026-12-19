import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  companiesWithDomain,
  domainOfUrl,
  findCompanyId,
} from 'src/logic-functions/handlers/chatwoot-webhook/link-crm';

import { FakeCoreApiClient, connection } from './fake-core-api-client.ts';

// El enlace a empresa por dominio del email. Con `ilike %acme.com%` a secas,
// `acme.com` casaba con `notacme.com` y con `acme.com.ar` (#49): cuando el CRM
// no tenía la buena pero sí una de esas, la conversación quedaba enlazada a la
// empresa equivocada, y ese enlace lo hereda la pestaña de su ficha.

describe('domainOfUrl — el host de lo que Twenty guarda como dominio', () => {
  test('quita esquema y www', () => {
    assert.equal(domainOfUrl('https://www.acme.com'), 'acme.com');
    assert.equal(domainOfUrl('http://acme.com/'), 'acme.com');
  });

  test('acepta un dominio pelado, que es lo que alguien teclea', () => {
    assert.equal(domainOfUrl('acme.com'), 'acme.com');
    assert.equal(domainOfUrl('  ACME.com  '), 'acme.com');
  });

  test('conserva subdominios que no sean www: son otro host', () => {
    assert.equal(domainOfUrl('https://app.acme.com'), 'app.acme.com');
  });

  test('ignora ruta, puerto y query', () => {
    assert.equal(domainOfUrl('https://acme.com:8443/about?x=1'), 'acme.com');
  });

  test('sin nada, null; con basura, null', () => {
    assert.equal(domainOfUrl(null), null);
    assert.equal(domainOfUrl(undefined), null);
    assert.equal(domainOfUrl(''), null);
    assert.equal(domainOfUrl('   '), null);
    assert.equal(domainOfUrl('no es una url ni un dominio'), null);
  });
});

describe('companiesWithDomain — solo el host exacto', () => {
  const empresas = [
    { id: 'buena', domainName: { primaryLinkUrl: 'https://www.acme.com' } },
    { id: 'no', domainName: { primaryLinkUrl: 'https://notacme.com' } },
    { id: 'ar', domainName: { primaryLinkUrl: 'https://acme.com.ar' } },
    { id: 'co', domainName: { primaryLinkUrl: 'https://acme.company' } },
    { id: 'sub', domainName: { primaryLinkUrl: 'https://sub.acme.com' } },
    { id: 'vacia', domainName: null },
  ];

  test('de los seis candidatos del ilike, se queda con uno', () => {
    assert.deepEqual(
      companiesWithDomain(empresas, 'acme.com').map((row) => row.id),
      ['buena'],
    );
  });

  test('y un subdominio del email casa con su propia empresa, no con la raíz', () => {
    assert.deepEqual(
      companiesWithDomain(empresas, 'sub.acme.com').map((row) => row.id),
      ['sub'],
    );
  });
});

describe('findCompanyId — ambiguo significa vacío, y falso también', () => {
  const contacto = { id: 9, name: 'Ana', email: 'ana@acme.com' };

  test('si el CRM solo tiene notacme.com, no se enlaza a ella', async () => {
    const client = new FakeCoreApiClient({
      companies: connection([
        { id: 'no', domainName: { primaryLinkUrl: 'https://notacme.com' } },
      ]),
    });

    assert.equal(await findCompanyId(client.asClient(), contacto, null), null);
  });

  test('con la buena entre falsos positivos, la encuentra', async () => {
    const client = new FakeCoreApiClient({
      companies: connection([
        { id: 'ar', domainName: { primaryLinkUrl: 'https://acme.com.ar' } },
        { id: 'buena', domainName: { primaryLinkUrl: 'https://www.acme.com' } },
      ]),
    });

    assert.equal(await findCompanyId(client.asClient(), contacto, null), 'buena');
  });

  test('dos con el mismo host es ambiguo, y ambiguo es vacío', async () => {
    const client = new FakeCoreApiClient({
      companies: connection([
        { id: 'una', domainName: { primaryLinkUrl: 'https://acme.com' } },
        { id: 'otra', domainName: { primaryLinkUrl: 'http://www.acme.com' } },
      ]),
    });

    assert.equal(await findCompanyId(client.asClient(), contacto, null), null);
  });

  test('la empresa de la persona ya enlazada manda sobre el dominio', async () => {
    const client = new FakeCoreApiClient({
      person: { companyId: 'de-la-persona' },
      companies: connection([
        { id: 'buena', domainName: { primaryLinkUrl: 'https://acme.com' } },
      ]),
    });

    assert.equal(
      await findCompanyId(client.asClient(), contacto, 'person-1'),
      'de-la-persona',
    );
    assert.equal(client.queries.some((q) => q.name === 'companies'), false);
  });

  test('con CHAT_DISABLE_COMPANY_LINK no consulta nada, ni con persona ni con dominio', async () => {
    const client = new FakeCoreApiClient({});
    const previous = process.env.CHAT_DISABLE_COMPANY_LINK;

    process.env.CHAT_DISABLE_COMPANY_LINK = 'true';
    try {
      assert.equal(await findCompanyId(client.asClient(), { email: 'ana@acme.com' } as never, 'person-1'), null);
      assert.equal(client.queries.length, 0, 'ni la persona ni las empresas se consultan');
    } finally {
      if (previous === undefined) delete process.env.CHAT_DISABLE_COMPANY_LINK;
      else process.env.CHAT_DISABLE_COMPANY_LINK = previous;
    }
  });

  test('un dominio público no enlaza a nadie', async () => {
    const client = new FakeCoreApiClient({
      companies: connection([
        { id: 'gmail', domainName: { primaryLinkUrl: 'https://gmail.com' } },
      ]),
    });

    assert.equal(
      await findCompanyId(client.asClient(), { ...contacto, email: 'ana@gmail.com' }, null),
      null,
    );
    assert.equal(client.queries.length, 0, 'ni siquiera pregunta');
  });
});
