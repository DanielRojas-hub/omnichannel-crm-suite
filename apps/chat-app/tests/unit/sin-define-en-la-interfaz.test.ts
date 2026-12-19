import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS } from 'twenty-sdk/define';

import { TWENTY_ATTACHMENT_OBJECT } from 'src/constants/universal-identifiers';

// EN LA INTERFAZ, `twenty-sdk/define` NO TRAE VALORES (2026-09-27)
//
// En el paquete de un front component, `twenty-sdk/define` es un módulo de
// relleno: las funciones `define*` sirven para el manifiesto, y cualquier otra
// cosa —`STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS`, `STANDARD_PAGE_LAYOUT`…— llega
// como un `Proxy` que no es su valor. No da error: una consulta con ese «id» no
// encuentra nada. Así desapareció el micrófono de la bandeja, que buscaba el
// campo de fichero de los adjuntos por el id del objeto. En Node, en cambio, el
// SDK es el de verdad: aquí se comprueba que la copia a mano coincide.
const SRC = join(import.meta.dirname, '..', '..', 'src');

const filesIn = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);

    if (statSync(path).isDirectory()) return filesIn(path);

    return /\.tsx?$/.test(path) ? [path] : [];
  });

describe('twenty-sdk/define en la interfaz', () => {
  test('src/ui y src/front-components solo importan de ahí las funciones define*', () => {
    const offenders = [...filesIn(join(SRC, 'ui')), ...filesIn(join(SRC, 'front-components'))].flatMap((file) => {
      const source = readFileSync(file, 'utf8');

      return [...source.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*'twenty-sdk\/define'/g)].flatMap(([, names]) =>
        names
          .split(',')
          .map((name) => name.trim())
          .filter((name) => name !== '' && !name.startsWith('type ') && !/^define[A-Z]/.test(name))
          .map((name) => `${file.slice(SRC.length + 1)}: ${name}`),
      );
    });

    assert.deepEqual(offenders, []);
  });

  test('el id del attachment escrito a mano es el del SDK', () => {
    assert.equal(TWENTY_ATTACHMENT_OBJECT, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.attachment.universalIdentifier);
  });
});
