import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { looseKey, matchPlatform, platformFromChat } from 'src/logic-functions/handlers/platform-from-chat';

// La plataforma que dice el chat de quien escribe: una etiqueta que la nombra
// o la marca de la bandeja. Se compara sin mayúsculas, acentos ni signos, con
// el código o con el nombre.

const platforms = [
  { id: 'plat-enlinea', code: 'ENLINEA', name: 'ENLINEA' },
  { id: 'plat-mv', code: 'STREAMBOX', name: 'MV PLAY' },
  { id: 'plat-ny', code: 'NY', name: 'Nueva Señal' },
];

describe('looseKey', () => {
  test('letters and digits, lowercase, without accents', () => {
    assert.equal(looseKey('MV PLAY'), 'streambox');
    assert.equal(looseKey('mv-play'), 'streambox');
    assert.equal(looseKey('Nueva Señal'), 'nuevasenal');
    assert.equal(looseKey(null), '');
  });
});

describe('matchPlatform', () => {
  test('by code or by name, loosely', () => {
    assert.equal(matchPlatform('enlinea', platforms)?.id, 'plat-enlinea');
    assert.equal(matchPlatform('mv_play', platforms)?.id, 'plat-mv');
    assert.equal(matchPlatform('nueva-senal', platforms)?.id, 'plat-ny');
  });

  test('a text that names none, or two, names nothing', () => {
    assert.equal(matchPlatform('vip', platforms), null);
    assert.equal(matchPlatform('', platforms), null);
    assert.equal(matchPlatform('streambox', [...platforms, { id: 'plat-copy', code: 'MV-PLAY', name: 'Copy' }]), null);
  });
});

describe('platformFromChat', () => {
  test('a label naming a platform wins over the inbox', () => {
    assert.equal(platformFromChat({ labels: ['vip', 'mv-play'], brand: 'ENLINEA' }, platforms), 'plat-mv');
  });

  test('two labels of different platforms say nothing: the inbox decides', () => {
    assert.equal(platformFromChat({ labels: ['enlinea', 'streambox'], brand: 'MV PLAY' }, platforms), 'plat-mv');
    assert.equal(platformFromChat({ labels: ['enlinea', 'streambox'], brand: null }, platforms), null);
  });

  test('the inbox brand when no label says it, and nothing when neither does', () => {
    assert.equal(platformFromChat({ labels: ['cotizado'], brand: 'enlinea' }, platforms), 'plat-enlinea');
    assert.equal(platformFromChat({ labels: null, brand: 'Otra' }, platforms), null);
  });
});
