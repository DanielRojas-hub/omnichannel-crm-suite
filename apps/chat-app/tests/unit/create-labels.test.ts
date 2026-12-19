import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';

import { createMissingLabels, labelTitle } from 'src/logic-functions/handlers/chatwoot/labels';

import { contexto, fakeChatwoot } from './fake-chatwoot.ts';

// #282: el Inicio del admin crea en Chatwoot las etiquetas del embudo y de las
// plataformas que faltan. Crear es de administrador en Chatwoot: va con el token
// compartido, nunca con el del miembro.

afterEach(() => mock.restoreAll());

/** Chatwoot con `cotizado` ya creada; el POST de `roto` falla con 422. */
const chatwoot = () => {
  const labels = [{ id: 1, title: 'cotizado' }];

  return fakeChatwoot((call) => {
    if (call.method === 'GET' && call.path.endsWith('/labels')) return { body: { payload: labels } };
    if (call.method === 'POST' && call.path.endsWith('/labels')) {
      const body = call.body as { title: string };

      if (body.title === 'roto') return { status: 422, body: { message: 'Title has already been taken' } };

      labels.push({ id: labels.length + 1, title: body.title });

      return { body: { id: labels.length, title: body.title } };
    }

    return undefined;
  });
};

describe('labelTitle — la regla de Chatwoot', () => {
  test('en minúsculas, con letras, números, _ o -', () => {
    assert.equal(labelTitle(' Prueba '), 'prueba');
    assert.equal(labelTitle('mv-play_2'), 'mv-play_2');
    assert.equal(labelTitle('enlínea'), 'enlínea');
  });

  test('con espacios, una letra sola o un signo, no vale', () => {
    assert.equal(labelTitle('mv play'), null);
    assert.equal(labelTitle('a'), null);
    assert.equal(labelTitle('-algo'), null);
    assert.equal(labelTitle('algo!'), null);
  });
});

describe('createMissingLabels', () => {
  test('crea solo las que faltan, con el token compartido, y pone el espejo al día', async () => {
    const calls = chatwoot();
    let mirrored: unknown[] | null = null;
    const result = await createMissingLabels(
      contexto().session,
      [
        { title: 'cotizado', description: 'ya estaba' },
        { title: 'prueba', description: 'Se le dio una prueba', color: '#59AC2D' },
        { title: 'perdido' },
      ],
      { mirror: async (rows) => void (mirrored = rows) },
    );

    assert.deepEqual(result, { ok: true, created: ['prueba', 'perdido'], existing: ['cotizado'], invalid: [], failed: [] });

    const posts = calls.filter((call) => call.method === 'POST');

    assert.deepEqual(posts.map((call) => (call.body as { title: string }).title), ['prueba', 'perdido']);
    assert.deepEqual(posts[0].body, { title: 'prueba', description: 'Se le dio una prueba', color: '#59AC2D', show_on_sidebar: true });
    assert.ok(calls.every((call) => call.token === 'token-compartido'), 'crear etiquetas es de administrador: nunca con el token del miembro');
    assert.deepEqual((mirrored ?? []).map((row) => (row as { title: string }).title), ['cotizado', 'prueba', 'perdido']);
  });

  test('un título inválido no llega a Chatwoot, y los repetidos van una vez', async () => {
    const calls = chatwoot();
    const result = await createMissingLabels(contexto().session, [{ title: 'mv play' }, { title: 'streambox' }, { title: 'STREAMBOX' }], {
      mirror: async () => undefined,
    });

    assert.deepEqual(result.invalid, ['mv play']);
    assert.deepEqual(result.created, ['streambox']);
    assert.equal(calls.filter((call) => call.method === 'POST').length, 1);
  });

  test('un color que no es #rrggbb no se manda', async () => {
    const calls = chatwoot();

    await createMissingLabels(contexto().session, [{ title: 'nuevo', color: 'rojo' }], { mirror: async () => undefined });

    assert.equal('color' in (calls.find((call) => call.method === 'POST')?.body as object), false);
  });

  test('un rechazo de Chatwoot se cuenta con su estado, y lo demás sigue', async () => {
    chatwoot();
    const result = await createMissingLabels(contexto().session, [{ title: 'roto' }, { title: 'bien' }], { mirror: async () => undefined });

    assert.deepEqual(result.failed, [{ title: 'roto', status: 422 }]);
    assert.deepEqual(result.created, ['bien']);
  });

  test('si no se creó nada, el espejo no se toca', async () => {
    chatwoot();
    let mirrored = false;

    await createMissingLabels(contexto().session, [{ title: 'cotizado' }], { mirror: async () => void (mirrored = true) });

    assert.equal(mirrored, false);
  });
});
