#!/usr/bin/env node
//
// Siembra mensajes en el espejo para poder probar la paginación del hilo.
//
// POR QUÉ SEMBRAR Y NO MANDAR MENSAJES DE VERDAD
// La bandeja carga ventanas de 50 mensajes con «cargar anteriores», y hasta la
// fase del latido el refresco reemplazaba el hilo entero, así que a los ≤5 s de
// pulsar ese botón las páginas viejas desaparecían solas. Comprobar que eso ya
// no pasa necesita un hilo de más de 50 mensajes, y ninguna de las dos vías
// obvias sirve:
//
//   · Chatwoot no acepta mensajes entrantes por API salvo en inboxes de tipo Api
//   · mandar 60 salientes escribiría 60 veces en el Telegram real de una persona
//
// Lo que se prueba es la **fusión del front**, no Chatwoot, así que las filas se
// escriben directamente en el espejo. Los `chatwootMessageId` van en negativo:
// están fuera del espacio que Chatwoot puede generar, así que no pueden chocar
// con un mensaje real ni confundir al camino del estado de entrega, que busca
// por ese id.
//
// Uso:
//   TWENTY_API_KEY=<key> node tests/contract/sembrar-hilo.mjs --count 60
//   TWENTY_API_KEY=<key> node tests/contract/sembrar-hilo.mjs --limpiar
//
// Y después de sembrar: abrir la conversación, pulsar «cargar mensajes
// anteriores», esperar tres latidos y comprobar que los viejos siguen ahí.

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

const COUNT = flag('--count', 60);
const CONVERSATION = flag('--conversation', null);
const CLEAN = process.argv.includes('--limpiar');

/** Lo que marca una fila como sembrada. Se busca por aquí para limpiar. */
const MARKER = '[sembrado]';

const headers = {
  Authorization: `Bearer ${TWENTY_KEY}`,
  'content-type': 'application/json',
};

const api = async (path, options = {}) => {
  const response = await fetch(`${TWENTY}${path}`, { headers, ...options });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`${path} → ${response.status}: ${text.slice(0, 160)}`);
  }

  return text === '' ? null : JSON.parse(text);
};

const allMessages = async () =>
  (await api('/rest/chatMessages?limit=1000'))?.data?.chatMessages ?? [];

if (CLEAN) {
  const seeded = (await allMessages()).filter((message) =>
    (message.content ?? '').startsWith(MARKER),
  );

  for (const message of seeded) {
    await api(`/rest/chatMessages/${message.id}`, { method: 'DELETE' });
  }

  console.log(`Borradas ${seeded.length} filas sembradas.`);
  process.exit(0);
}

const conversations =
  (await api('/rest/chatConversations?limit=50'))?.data?.chatConversations ?? [];

const conversation = CONVERSATION
  ? conversations.find((row) => row.displayId === CONVERSATION)
  : conversations[0];

if (!conversation) {
  console.error('No encontré esa conversación en el espejo.');
  process.exit(1);
}

// Se arranca por debajo del negativo más bajo que ya exista, para poder sembrar
// dos veces sin colisionar.
const existing = await allMessages();
const floor = Math.min(
  0,
  ...existing.map((message) => message.chatwootMessageId ?? 0),
);

const base = new Date(Date.now() - COUNT * 60_000);

for (let index = 0; index < COUNT; index++) {
  await api('/rest/chatMessages', {
    method: 'POST',
    body: JSON.stringify({
      chatConversationId: conversation.id,
      chatwootMessageId: floor - 1 - index,
      content: `${MARKER} mensaje de relleno ${index + 1} de ${COUNT}`,
      author: index % 3 === 0 ? 'contact' : 'agent',
      messageType: index % 3 === 0 ? 'INCOMING' : 'OUTGOING',
      contentType: 'TEXT',
      isPrivate: false,
      isDeleted: false,
      sentAt: new Date(base.getTime() + index * 60_000).toISOString(),
    }),
  });
}

console.log(
  `Sembrados ${COUNT} mensajes en la conversación #${conversation.displayId} ` +
    `(${conversation.contactName ?? 'sin nombre'}).`,
);
console.log('');
console.log('Ahora, en la bandeja:');
console.log('  1. abrir esa conversación');
console.log('  2. pulsar «Cargar mensajes anteriores»');
console.log('  3. esperar tres latidos (~3 s)');
console.log('  4. los mensajes viejos tienen que seguir ahí');
console.log('');
console.log('Para deshacerlo:  node tests/contract/sembrar-hilo.mjs --limpiar');
