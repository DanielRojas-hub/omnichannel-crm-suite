#!/usr/bin/env node
//
// Decide si un tag de **Twenty o de Chatwoot** es pineable, y qué hay que mirar
// antes de moverlo. El upstream se elige por la forma del tag: `twenty/vX.Y.Z`
// es Twenty, `vX.Y.Z` es Chatwoot.
//
// Sustituye a la "regla del triplete", que exigía `twenty-sdk@X.Y.Z` en npm con
// el número exacto de la plataforma. Esa regla era falsa: upstream **no sube el
// SDK en cada patch**. En el tag `twenty/v2.37.5` el paquete
// `packages/twenty-sdk/package.json` sigue declarando `2.37.0`, así que
// `twenty-sdk@2.37.5` no está en npm porque no existe — y la regla vieja
// declaraba indesplegable una versión que sí lo es.
//
// La regla verdadera es esta, y sale del propio submódulo sin adivinar nada:
//
//   versión de la plataforma  =  el tag
//   versión del SDK           =  la que ESE tag declara en packages/twenty-sdk
//   bloqueo                   =  falta la imagen, o esa versión no está en npm
//
// Además diffea las superficies por las que la app y la plataforma se hablan.
// Ninguna lleva número de versión ni se negocia en runtime, así que un cambio
// ahí no lo detecta ningún check automático: lo tiene que mirar una persona.
//
// Uso:
//   node scripts/contrato-upstream.mjs                 # contra el último tag local
//   node scripts/contrato-upstream.mjs twenty/v2.37.5
//   node scripts/contrato-upstream.mjs v4.18.0          # Chatwoot
//   node scripts/contrato-upstream.mjs v4.18.0 --json
//
// Lo del SDK vale solo para Twenty. Chatwoot no publica ninguno: allí el único
// bloqueo posible es que falte la imagen.
//
// Salida: 0 si el tag es pineable (aunque haya superficies que revisar),
//         1 si falta una pieza y no lo es.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';

const run = promisify(execFile);

const REPO_ROOT = resolve(import.meta.dirname, '..');

// Se fijan en `main` según el upstream que toque. Son `let` a propósito: las
// funciones de abajo las leen en el momento de llamarlas, así que parametrizar
// el script no obligó a pasarlas por seis firmas.
let SUBMODULE = join(REPO_ROOT, 'vendor', 'twenty');
let UPSTREAM_URL = 'https://github.com/twentyhq/twenty.git';
let IMAGE = 'twentycrm/twenty';
let PREFIJO = 'twenty/v';
let SUFIJO_DE_IMAGEN = '';
let TIENE_SDK = true;
let SUPERFICIES = [];

// Las superficies por las que app y plataforma se hablan. Cada una explica qué
// se rompe si cambia, porque el mensaje es para quien revisa el PR, no para
// quien escribió esto.
const SUPERFICIES_DE_TWENTY = [
  {
    path: 'packages/twenty-shared/src/application',
    que: 'el tipo Manifest',
    porque:
      'lo produce el CLI y lo consume el servidor, y cruza el cable como JSON opaco ' +
      '(@Field(() => GraphQLJSON)): sin versión de formato y sin validación, ' +
      'un campo renombrado no da error, da un sync incompleto',
  },
  {
    path: 'packages/twenty-server/src/engine/core-modules/application/application-key-value',
    que: 'la superficie kv',
    porque:
      'el código de twenty-sdk va INLINEADO en nuestros bundles con las consultas ' +
      'GetAppKeyValue/SetAppKeyValue/DeleteAppKeyValue congeladas: si upstream las ' +
      'renombra, todas nuestras logic functions caen a la vez',
  },
  {
    path: 'packages/twenty-server/src/engine/core-modules/application/application-package',
    que: 'el gate de engines.twenty',
    porque: 'es quien decide si la app es compatible con el servidor',
  },
  {
    path: 'packages/twenty-server/src/engine/core-modules/application/application-development',
    que: 'la ruta de `yarn twenty apply`',
    porque:
      'es por donde sincronizamos, y ahí se rompe el apply sin que el SDK tenga ' +
      'nada que ver. En 2.37.5, por ejemplo, estrenó un gate de propiedad de la ' +
      'registración que no existía en 2.37.0',
  },
  {
    path: 'packages/twenty-server/src/engine/core-modules/application/application-manifest',
    que: 'la aplicación del manifest al workspace',
    porque: 'es lo que convierte el manifest en migraciones',
  },
  {
    path: 'packages/twenty-server/src/engine/core-modules/logic-function',
    que: 'el runtime de las logic functions',
    porque:
      'inyecta twenty-client-sdk y monta el sandbox: es el contrato de ejecución ' +
      'de todo nuestro código de servidor',
  },
];

// Las de Chatwoot son de otra naturaleza: no compartimos tipos con él, le
// hablamos por HTTP. Así que lo que hay que vigilar son las rutas que llamamos,
// la forma de lo que nos manda por webhook y los serializadores de sus
// respuestas. La lista sale del inventario de la auditoría de 4.18.0
// (`docs/auditoria-chatwoot-4.18-2026-09-22.md`), que es donde está escrito
// endpoint por endpoint qué llamamos.
const SUPERFICIES_DE_CHATWOOT = [
  {
    path: 'config/routes.rb',
    que: 'las rutas de su API',
    porque:
      'llamamos unas cuarenta a pelo, sin cliente generado ni contrato que avise: ' +
      'una ruta movida es un 404 en producción y en ningún sitio antes',
  },
  {
    path: 'app/models/webhook.rb',
    que: 'la lista de eventos de webhook',
    porque:
      'nos suscribimos a siete de los trece de `ALLOWED_WEBHOOK_EVENTS`; si uno ' +
      'desaparece o cambia de nombre, el espejo deja de enterarse sin dar error',
  },
  {
    path: 'app/listeners/webhook_listener.rb',
    que: 'quién dispara cada webhook',
    porque: 'decide en qué momento llega cada evento, que es de lo que depende el orden del espejo',
  },
  {
    path: 'app/presenters',
    que: 'el payload del webhook',
    porque:
      'es la forma exacta de lo que leemos en `mirror-conversation` y ' +
      '`mirror-message`; un campo renombrado llega como `undefined` y se espeja vacío',
  },
  {
    path: 'app/models/message.rb',
    que: 'las claves de `Message#webhook_data`',
    porque:
      'son trece y `status` no está entre ellas: por eso el estado de entrega se ' +
      'pide por REST. Si la lista cambia, cambia qué hay que ir a buscar',
  },
  {
    path: 'app/views/api/v1',
    que: 'los serializadores de las respuestas REST',
    porque:
      'los `.jbuilder` son el JSON que consumimos en el barrido y en el envío; ' +
      'ahí salió que `first_reply_created_at` se serializa distinto según la puerta (#149)',
  },
  {
    path: 'app/controllers/api/v1/accounts',
    que: 'los controladores de los endpoints que llamamos',
    porque:
      'es donde 4.18.0 cambió la ventana de `/contacts/:id/conversations` y dónde ' +
      'el alta de Twilio empezó a reescribir el remitente (#165, #169)',
  },
];

const UPSTREAMS = {
  twenty: {
    submodulo: join(REPO_ROOT, 'vendor', 'twenty'),
    url: 'https://github.com/twentyhq/twenty.git',
    imagen: 'twentycrm/twenty',
    prefijo: 'twenty/v',
    sufijoDeImagen: '',
    tieneSdk: true,
    superficies: SUPERFICIES_DE_TWENTY,
  },
  chatwoot: {
    submodulo: join(REPO_ROOT, 'vendor', 'chatwoot'),
    url: 'https://github.com/chatwoot/chatwoot.git',
    imagen: 'chatwoot/chatwoot',
    prefijo: 'v',
    // La imagen lleva sufijo y el tag no: `v4.18.0` → `chatwoot/chatwoot:v4.18.0-ce`.
    sufijoDeImagen: '-ce',
    tieneSdk: false,
    superficies: SUPERFICIES_DE_CHATWOOT,
  },
};

/** Twenty prefija sus tags; Chatwoot no. Con eso basta para saber de quién es. */
const upstreamDelTag = (tag) => (tag.startsWith('twenty/') ? 'twenty' : 'chatwoot');

const fijarUpstream = (nombre) => {
  const up = UPSTREAMS[nombre];

  SUBMODULE = up.submodulo;
  UPSTREAM_URL = up.url;
  IMAGE = up.imagen;
  PREFIJO = up.prefijo;
  SUFIJO_DE_IMAGEN = up.sufijoDeImagen;
  TIENE_SDK = up.tieneSdk;
  SUPERFICIES = up.superficies;

  return nombre;
};

const git = async (args, cwd = SUBMODULE) => {
  const { stdout } = await run('git', ['-C', cwd, ...args], {
    maxBuffer: 32 * 1024 * 1024,
  });

  return stdout.trim();
};

const tagExisteEnLocal = async (tag) => {
  try {
    await git(['rev-parse', '--verify', `${tag}^{commit}`]);

    return true;
  } catch {
    return false;
  }
};

const traerTag = async (tag) => {
  await git(['fetch', '--depth', '1', 'origin', `refs/tags/${tag}:refs/tags/${tag}`]);
};

// El nombre del tag es para el mensaje; para diffear basta el commit. En CI el
// submódulo viene checkouteado sin tags, así que sin este fallback la
// comparación de superficies se perdería justo donde más falta hace.
const pinActual = async () => {
  const tags = await git(['tag', '--points-at', 'HEAD']);
  const propio = tags
    .split('\n')
    .map((linea) => linea.trim())
    .find((linea) => linea.startsWith(PREFIJO));

  return { tag: propio ?? null, ref: propio ?? (await git(['rev-parse', 'HEAD'])) };
};

const ultimoTagLocal = async () => {
  const salida = await git(['tag', '--list', `${PREFIJO}*`]);
  const estable = new RegExp(`^${PREFIJO.replace('/', '\\/')}\\d+\\.\\d+\\.\\d+$`);
  const estables = salida
    .split('\n')
    .map((linea) => linea.trim())
    .filter((linea) => estable.test(linea));

  // Orden semver, no lexicográfico: v2.37.10 va después de v2.37.5.
  return estables.sort(compararVersiones).at(-1) ?? null;
};

const compararVersiones = (a, b) => {
  const numeros = (tag) => tag.replace(/^\D+/, '').split('.').map(Number);
  const [ma, mia, pa] = numeros(a);
  const [mb, mib, pb] = numeros(b);

  return ma - mb || mia - mib || pa - pb;
};

const versionDelSdkEn = async (tag) => {
  const contenido = await git(['show', `${tag}:packages/twenty-sdk/package.json`]);

  return JSON.parse(contenido).version;
};

// Tres estados, no dos. Confundir "no está publicado" con "no pude comprobarlo"
// es exactamente el error que hizo falsa la regla vieja, así que aquí se
// distinguen: `desconocido` no bloquea, informa.
const estaEnNpm = async (paquete, version) => {
  try {
    await run('npm', ['view', `${paquete}@${version}`, 'version'], {
      timeout: 60_000,
    });

    return 'sí';
  } catch (error) {
    const texto = `${error.stderr ?? ''}${error.stdout ?? ''}`;

    return texto.includes('E404') || texto.includes('is not in this registry')
      ? 'no'
      : 'desconocido';
  }
};

const existeLaImagen = async (referencia) => {
  try {
    await run('docker', ['manifest', 'inspect', referencia], { timeout: 90_000 });

    return 'sí';
  } catch (error) {
    const texto = `${error.stderr ?? ''}${error.stdout ?? ''}`;

    return /no such manifest|manifest unknown|not found/i.test(texto)
      ? 'no'
      : 'desconocido';
  }
};

const superficiesCambiadas = async (desde, hasta) => {
  const cambios = [];

  for (const superficie of SUPERFICIES) {
    const salida = await git([
      'diff',
      '--numstat',
      desde,
      hasta,
      '--',
      superficie.path,
    ]);

    const ficheros = salida === '' ? 0 : salida.split('\n').length;

    if (ficheros > 0) {
      cambios.push({ ...superficie, ficheros });
    }
  }

  return cambios;
};

const main = async () => {
  const args = process.argv.slice(2);
  const comoJson = args.includes('--json');
  // El upstream se elige por la forma del tag. Sin tag, se asume Twenty y se
  // busca su último tag local, que es el comportamiento de siempre.
  const pedido = args.find((arg) => !arg.startsWith('--'));
  const upstream = fijarUpstream(pedido ? upstreamDelTag(pedido) : 'twenty');
  const candidato = pedido ?? (await ultimoTagLocal());

  if (!candidato) {
    console.error(
      `No hay ningún tag ${PREFIJO}X.Y.Z en el submódulo. Pasá uno: ` +
        'node scripts/contrato-upstream.mjs twenty/v2.37.5   (o v4.18.0 para Chatwoot)',
    );
    process.exit(1);
  }

  const actual = await pinActual();

  if (!(await tagExisteEnLocal(candidato))) {
    if (!comoJson) {
      console.log(`Trayendo ${candidato} (shallow)…`);
    }
    await traerTag(candidato);
  }

  const version = candidato.slice(candidato.lastIndexOf('v')); // twenty/v2.37.5 → v2.37.5
  const referenciaDeImagen = `${IMAGE}:${version}${SUFIJO_DE_IMAGEN}`;

  // Chatwoot no publica SDK: allí esta mitad no existe y no se inventa.
  const sdkCandidato = TIENE_SDK ? await versionDelSdkEn(candidato) : null;
  const sdkActual = TIENE_SDK ? await versionDelSdkEn(actual.ref) : null;

  const [npmSdk, npmClientSdk, imagen] = await Promise.all([
    TIENE_SDK ? estaEnNpm('twenty-sdk', sdkCandidato) : 'no aplica',
    TIENE_SDK ? estaEnNpm('twenty-client-sdk', sdkCandidato) : 'no aplica',
    existeLaImagen(referenciaDeImagen),
  ]);

  const esElMismo = actual.tag === candidato;
  const cambios = esElMismo ? [] : await superficiesCambiadas(actual.ref, candidato);

  const bloqueos = [];

  if (npmSdk === 'no') bloqueos.push(`twenty-sdk@${sdkCandidato} no está en npm`);
  if (npmClientSdk === 'no')
    bloqueos.push(`twenty-client-sdk@${sdkCandidato} no está en npm`);
  if (imagen === 'no') bloqueos.push(`${referenciaDeImagen} no está publicada`);

  const resultado = {
    upstream,
    pinActual: actual.tag ?? actual.ref,
    candidato,
    versionDeImagen: `${version}${SUFIJO_DE_IMAGEN}`,
    sdkDelPinActual: sdkActual,
    sdkDelCandidato: sdkCandidato,
    sdkCambia: sdkActual !== null && sdkActual !== sdkCandidato,
    npm: { 'twenty-sdk': npmSdk, 'twenty-client-sdk': npmClientSdk },
    imagen,
    superficiesQueCambian: cambios.map(({ path, que, ficheros }) => ({
      path,
      que,
      ficheros,
    })),
    pineable: bloqueos.length === 0,
    bloqueos,
  };

  if (comoJson) {
    console.log(JSON.stringify(resultado, null, 2));
    process.exit(resultado.pineable ? 0 : 1);
  }

  console.log(`\nPin actual:  ${actual.tag ?? `${actual.ref.slice(0, 10)} (sin tag local)`}`);
  console.log(`Candidato:   ${candidato}\n`);

  if (TIENE_SDK) {
    console.log(`SDK que declara el candidato:  ${sdkCandidato}`);
    console.log(
      `SDK que declara el pin actual: ${sdkActual}` +
        (sdkActual === sdkCandidato
          ? '   → no cambia, apps/chat-app/package.json se queda como está'
          : '   → hay que alinear apps/chat-app/package.json'),
    );

    console.log('');
    console.log(`  twenty-sdk@${sdkCandidato} en npm ......... ${npmSdk}`);
    console.log(`  twenty-client-sdk@${sdkCandidato} en npm .. ${npmClientSdk}`);
  } else {
    console.log('');
  }

  console.log(`  ${referenciaDeImagen} .......... ${imagen}`);

  if ([npmSdk, npmClientSdk, imagen].includes('desconocido')) {
    console.log(
      '\n  Algo salió «desconocido»: no se pudo comprobar (sin red, sin docker).',
    );
    console.log('  No es lo mismo que «no». No bloquea; volvé a correrlo.');
  }

  if (cambios.length === 0 && !esElMismo) {
    console.log('\nNinguna superficie de contrato cambió entre las dos versiones.');
  }

  for (const cambio of cambios) {
    const plural = cambio.ficheros === 1 ? 'fichero' : 'ficheros';

    console.log(`\n  ⚠ Cambió ${cambio.que} (${cambio.ficheros} ${plural})`);
    console.log(`    ${cambio.path}`);
    console.log(`    Importa porque ${cambio.porque}.`);
  }

  if (cambios.length > 0) {
    console.log('\n  Ninguna de estas superficies lleva versión ni se negocia en');
    console.log('  runtime, así que ningún check automático las cubre. `yarn twenty');
    console.log('  plan` contra la versión nueva es el gate real.');
  }

  console.log(
    resultado.pineable
      ? `\n✓ ${candidato} es pineable.\n`
      : `\n✗ ${candidato} NO es pineable: ${bloqueos.join('; ')}.\n`,
  );

  process.exit(resultado.pineable ? 0 : 1);
};

main().catch((error) => {
  console.error(`\nFalló la comprobación: ${error.message}\n`);
  process.exit(1);
});
