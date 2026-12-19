#!/usr/bin/env node
//
// Rompe el webhook a propósito, para poder ver el estado «sin confirmar».
//
// QUÉ PRUEBA
// La bandeja pinta la burbuja en el acto al enviar y la casa con su eco cuando
// el webhook la devuelve espejada. Si el POST a Chatwoot sale bien pero el eco
// **no llega**, a los ~12 s la burbuja pasa a «sin confirmar en el CRM» y se
// queda ahí: no desaparece, y el texto NO vuelve al composer, porque el mensaje
// sí se envió y devolverlo invitaría a mandarlo dos veces.
//
// Ese camino no se puede ejercitar sin cortar el webhook, y no hay forma de
// apagarlo desde el repo: solo se crea, en `provision-workspace`, y no existe
// ningún PATCH ni DELETE sobre `/webhooks`. La palanca que sí hay —y que el
// runbook de rollback ya documenta— es **romper la firma**: el receptor compara
// el HMAC contra el secreto del key-value y rechaza con «firma inválida».
//
// EL RESTAURADO NO ES OPCIONAL
// Un secreto roto que se queda roto deja el espejo mudo sin que nadie se entere
// hasta mucho después. Va en un `finally` y también colgado de SIGINT/SIGTERM,
// así que matar el script a media ejecución tampoco lo deja roto. Esa es la
// prueba que de verdad hay que hacerle a este script.
//
// Uso:
//   TWENTY_API_KEY=<key> node tests/contract/sin-confirmar.mjs
//   TWENTY_API_KEY=<key> node tests/contract/sin-confirmar.mjs --ventana 45

import { execFileSync } from 'node:child_process';

const TWENTY = process.env.TWENTY_URL ?? 'http://localhost:3000';
const TWENTY_KEY = process.env.TWENTY_API_KEY;

if (!TWENTY_KEY) {
  console.error('Falta TWENTY_API_KEY.');
  process.exit(2);
}

const flag = (name, fallback) => {
  const index = process.argv.indexOf(name);

  return index === -1 ? fallback : Number(process.argv[index + 1]);
};

const WINDOW_S = flag('--ventana', 40);
const CONVERSATION = flag('--conversation', null);

const headers = {
  Authorization: `Bearer ${TWENTY_KEY}`,
  'content-type': 'application/json',
};

const psql = (sql) =>
  execFileSync(
    'docker',
    [
      'compose',
      '--env-file',
      new URL('../../infra/.env', import.meta.url).pathname,
      '--project-directory',
      new URL('../../infra', import.meta.url).pathname,
      'exec',
      '-T',
      'twenty-db',
      'psql',
      '-U',
      'postgres',
      '-d',
      'default',
      '-tAc',
      sql,
    ],
    { encoding: 'utf8' },
  ).trim();

const api = async (path, options = {}) => {
  const response = await fetch(`${TWENTY}${path}`, { headers, ...options });
  const text = await response.text();

  return text === '' ? null : JSON.parse(text);
};

const KEY_PATTERN = "key LIKE 'chatwoot.account.%.webhookSecret'";

const readSecret = () =>
  psql(`SELECT value #>> '{}' FROM core."keyValuePair" WHERE ${KEY_PATTERN} LIMIT 1`);

const writeSecret = (value) =>
  psql(
    `UPDATE core."keyValuePair" SET value = to_jsonb('${value}'::text) WHERE ${KEY_PATTERN}`,
  );

const original = readSecret();

if (!original) {
  console.error(
    'No hay secreto de webhook en el key-value. ¿Está aprovisionada la cuenta?',
  );
  process.exit(1);
}

let restored = false;

const restore = () => {
  if (restored) return;

  restored = true;
  writeSecret(original);
  console.log('\nSecreto restaurado.');
};

// Antes que nada: que una interrupción no deje el espejo mudo.
process.on('SIGINT', () => {
  restore();
  process.exit(130);
});
process.on('SIGTERM', () => {
  restore();
  process.exit(143);
});

try {
  const conversations =
    (await api('/rest/chatConversations?limit=50'))?.data?.chatConversations ?? [];
  const conversation = CONVERSATION
    ? conversations.find((row) => row.displayId === CONVERSATION)
    : conversations.find((row) => row.chatwootConversationId);

  if (!conversation) {
    console.error('No encontré una conversación con id de Chatwoot.');
    process.exit(1);
  }

  const before = (
    (await api('/rest/chatMessages?limit=200'))?.data?.chatMessages ?? []
  ).length;

  writeSecret(`${original}-roto-a-proposito`);

  console.log(
    `Secreto roto. El receptor rechazará todo webhook durante ${WINDOW_S} s.`,
  );
  console.log('');
  // El script NO manda el mensaje, y es deliberado: la burbuja optimista solo
  // existe si el envío sale **del composer**. Mandarlo por API deja el espejo
  // igual de mudo pero no dibuja nada en el navegador, así que la prueba no
  // mediría lo que dice medir. Se comprobó: la primera versión hacía eso.
  console.log(`  MANDÁ UN MENSAJE DESDE LA BANDEJA, en la conversación #${
    conversation.displayId
  }.`);
  console.log('');
  console.log('  Lo que tiene que pasar:');
  console.log('    · la burbuja aparece en el acto, con «enviando…»');
  console.log('    · a los ~12 s pasa a «sin confirmar en el CRM»');
  console.log('    · NO desaparece, y el texto NO vuelve al composer');
  console.log('');

  for (let left = WINDOW_S; left > 0; left -= 10) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(10, left) * 1000));
    console.log(`  … ${Math.max(0, left - 10)} s`);
  }

  const after = (
    (await api('/rest/chatMessages?limit=200'))?.data?.chatMessages ?? []
  ).length;

  console.log('');
  console.log(
    after === before
      ? '✓ No entró ningún mensaje al espejo durante la ventana, que es lo que la prueba necesitaba.'
      : `✗ Entraron ${after - before} mensajes al espejo: el corte no fue efectivo y la prueba no midió nada.`,
  );
} finally {
  restore();
}

// Y comprobar que el corte fue reversible: un webhook posterior tiene que
// volver a espejar. Aquí sí se manda por API, porque lo que se comprueba es el
// espejo y no el dibujo.
const after = await api('/s/chat/send-message', {
  method: 'POST',
  body: JSON.stringify({
    conversationId:
      ((await api('/rest/chatConversations?limit=50'))?.data?.chatConversations ??
        [])[0]?.chatwootConversationId,
    content: `comprobación de restaurado ${new Date().toLocaleTimeString()}`,
  }),
});

await new Promise((resolve) => setTimeout(resolve, 4000));

const back = (
  (await api('/rest/chatMessages?limit=200'))?.data?.chatMessages ?? []
).some((message) => message.chatwootMessageId === after?.data?.id);

console.log(
  back
    ? '✓ Tras restaurar, el espejo vuelve a recibir.'
    : '✗ Tras restaurar, el espejo SIGUE sin recibir. Revisá el secreto a mano.',
);
