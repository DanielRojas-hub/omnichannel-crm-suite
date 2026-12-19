import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';

import { DEFAULTS, parseMemory, rememberSelectedConversation } from 'src/ui/inbox-memory';

// Lo que se lee de `localStorage` lo escribió **una versión anterior de este
// mismo código**, así que un valor que ya no existe no es un caso raro: es lo
// que pasa cada vez que se renombra una pestaña o se quita una ordenación.

describe('parseMemory', () => {
  test('sin nada guardado, los valores por defecto', () => {
    assert.deepEqual(parseMemory(null), DEFAULTS);
    assert.deepEqual(parseMemory(''), DEFAULTS);
  });

  test('recuerda el estado «Sin atender» (#13)', () => {
    assert.equal(parseMemory(JSON.stringify({ status: 'unattended' })).status, 'unattended');
  });

  test('lee lo que sí es válido', () => {
    const guardado = JSON.stringify({
      tab: 'mine',
      status: 'pending',
      sort: 'waitingLongest',
      label: 'facturación',
      inboxName: 'Telegram',
      selectedId: 'uuid-1',
    });

    assert.deepEqual(parseMemory(guardado), {
      tab: 'mine',
      status: 'pending',
      sort: 'waitingLongest',
      label: 'facturación',
      inboxName: 'Telegram',
      selectedId: 'uuid-1',
    });
  });

  test('un valor que ya no existe cae al de por defecto, no se cuela', () => {
    // Si se colara, la bandeja pediría al servidor un filtro que no entiende.
    const viejo = JSON.stringify({ tab: 'pestaña-que-se-quitó', sort: 'porColor' });
    const salida = parseMemory(viejo);

    assert.equal(salida.tab, DEFAULTS.tab);
    assert.equal(salida.sort, DEFAULTS.sort);
  });

  test('y lo válido sobrevive aunque lo de al lado no', () => {
    const mezcla = JSON.stringify({ tab: 'inventada', status: 'resolved' });

    assert.equal(parseMemory(mezcla).tab, DEFAULTS.tab);
    assert.equal(parseMemory(mezcla).status, 'resolved', 'no se descarta el bloque entero');
  });

  test('un JSON roto no lanza', () => {
    // Es lo que queda si una escritura se cortó a medias.
    assert.deepEqual(parseMemory('{"tab":'), DEFAULTS);
    assert.deepEqual(parseMemory('no soy json'), DEFAULTS);
  });

  test('ni algo que es JSON pero no un objeto', () => {
    assert.deepEqual(parseMemory('null'), DEFAULTS);
    assert.deepEqual(parseMemory('[1,2,3]').tab, DEFAULTS.tab);
    assert.deepEqual(parseMemory('"hola"'), DEFAULTS);
  });

  test('los textos se recortan: con espacios no casarían con el catálogo', () => {
    assert.equal(parseMemory(JSON.stringify({ label: '  facturación  ' })).label, 'facturación');
  });

  test('los textos vacíos se guardan como nulos, no como filtro por cadena vacía', () => {
    const salida = parseMemory(JSON.stringify({ label: '   ', inboxName: '', selectedId: 42 }));

    assert.equal(salida.label, null);
    assert.equal(salida.inboxName, null);
    assert.equal(salida.selectedId, null, 'un número no es un id');
  });
});

describe('rememberSelectedConversation — lo que deja el comando de un aviso (#12)', () => {
  // Un localStorage de mentira: en Node no existe, y en el sandbox lo pone Twenty.
  const almacen = (inicial: Record<string, string> = {}) => {
    const datos = new Map(Object.entries(inicial));

    Object.assign(globalThis, {
      localStorage: {
        getItem: (clave: string) => datos.get(clave) ?? null,
        setItem: (clave: string, valor: string) => void datos.set(clave, valor),
      },
    });

    return datos;
  };

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'localStorage');
  });

  test('apunta la conversación y conserva lo demás que recordaba la bandeja', () => {
    const datos = almacen({
      'chat-bandeja-v1': JSON.stringify({ ...DEFAULTS, tab: 'mine', status: 'pending', selectedId: 'otra' }),
    });

    rememberSelectedConversation('conv-del-aviso');

    assert.deepEqual(parseMemory(datos.get('chat-bandeja-v1') ?? null), {
      ...DEFAULTS,
      tab: 'mine',
      status: 'pending',
      selectedId: 'conv-del-aviso',
    });
  });

  test('sin nada guardado, parte de los valores por defecto', () => {
    const datos = almacen();

    rememberSelectedConversation('conv-del-aviso');

    assert.deepEqual(parseMemory(datos.get('chat-bandeja-v1') ?? null), { ...DEFAULTS, selectedId: 'conv-del-aviso' });
  });
});
