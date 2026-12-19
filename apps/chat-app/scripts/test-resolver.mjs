// Resuelve como resuelve el empaquetador de la app, para que `node --test`
// pueda importar el código tal y como está escrito.
//
// La app se compila con un empaquetador, así que sus imports van **sin
// extensión** (`./chat-format`) y algunos usan el alias `src/*` del tsconfig.
// Node no hace ninguna de las dos cosas: en ESM la extensión es obligatoria y
// los alias de TypeScript no existen para él.
//
// La alternativa era tocar el código de la app para que Node lo entendiera
// —extensiones `.ts` en cada import, y `allowImportingTsExtensions` en el
// tsconfig—, o sea cambiar el código de producción para complacer al runner de
// pruebas. Esto hace lo contrario: adapta el runner.
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';

const RAIZ = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');

const conExtension = (base) => {
  for (const candidato of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
    if (existsSync(candidato)) return pathToFileURL(candidato).href;
  }

  return null;
};

registerHooks({
  resolve(especificador, contexto, siguiente) {
    // El alias `src/*` del tsconfig, que Node no conoce.
    if (especificador.startsWith('src/')) {
      const url = conExtension(resolvePath(RAIZ, especificador));

      if (url) return { url, shortCircuit: true };
    }

    // Relativos sin extensión.
    if (especificador.startsWith('.') && !/\.(ts|tsx|js|mjs|json)$/.test(especificador)) {
      const desde = contexto.parentURL ? dirname(fileURLToPath(contexto.parentURL)) : RAIZ;
      const url = conExtension(resolvePath(desde, especificador));

      if (url) return { url, shortCircuit: true };
    }

    return siguiente(especificador, contexto);
  },
});
