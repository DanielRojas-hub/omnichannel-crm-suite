#!/usr/bin/env node
//
// Reconciliación entre Chatwoot y el espejo en Twenty.
//
// Compara lo que hay en cada lado y **reporta** las diferencias. No las corrige:
// una desincronización tiene causas distintas —un webhook perdido, una firma
// rechazada, un evento que llegó con otra forma— y arreglarla a ciegas esconde
// el problema en vez de resolverlo. Lo que hace falta es enterarse.
//
// Es el sustituto barato de la observabilidad completa: un cron que corre esto
// y avisa cuando la deriva pasa de un umbral vale más que un dashboard que
// nadie mira.
//
// Uso:  TWENTY_API_KEY=<key> node tests/contract/reconcile.mjs

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../../infra/.env', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line.includes('=') && !line.startsWith('#'))
    .map((line) => {
      const index = line.indexOf('=');
      return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
    }),
);

const TWENTY = process.env.TWENTY_URL ?? 'http://localhost:3000';
const CHATWOOT = process.env.CHATWOOT_URL ?? 'http://localhost:3001';
const TWENTY_KEY = process.env.TWENTY_API_KEY;
const PLATFORM_TOKEN = env.CHATWOOT_PLATFORM_APP_TOKEN;

if (!TWENTY_KEY) {
  console.error('Falta TWENTY_API_KEY.');
  process.exit(2);
}

const get = async (url, headers) => {
  const response = await fetch(url, { headers });
  const text = await response.text();

  if (!response.ok) throw new Error(`${url} → ${response.status}: ${text.slice(0, 120)}`);

  return JSON.parse(text);
};

// ── lado Chatwoot ──────────────────────────────────────────────────────────

const accounts = await get(`${CHATWOOT}/platform/api/v1/accounts`, {
  api_access_token: PLATFORM_TOKEN,
});

if (accounts.length === 0) {
  console.log('No hay cuentas de Chatwoot. Nada que reconciliar.');
  process.exit(0);
}

// El token del agente vive en el key-value del workspace, que no tiene API
// externa. Se lee de la base: esto es un script de operación que corre en el
// host, con acceso a docker, no algo que se exponga.
const agentToken = execSync(
  `docker compose --env-file "${new URL('../../infra/.env', import.meta.url).pathname}" ` +
    `--project-directory "${new URL('../../infra', import.meta.url).pathname}" ` +
    `exec -T twenty-db psql -U postgres -d default -tAc ` +
    `"SELECT value #>> '{}' FROM core.\\"keyValuePair\\" WHERE key = 'chatwoot.agentToken' LIMIT 1"`,
  { encoding: 'utf8' },
).trim();

if (agentToken === '') {
  console.error('No encontré chatwoot.agentToken en el key-value: ¿está la app aprovisionada?');
  process.exit(2);
}

const report = [];

for (const account of accounts) {
  const conversations = await get(
    `${CHATWOOT}/api/v1/accounts/${account.id}/conversations?status=all`,
    { api_access_token: agentToken },
  ).catch((error) => {
    report.push({ account: account.name, skipped: error.message });

    return null;
  });

  if (conversations === null) continue;

  const list = conversations.data?.payload ?? [];
  report.push({ account: account.name, chatwoot: list.length, ids: list.map((c) => c.id) });
}

// ── lado Twenty ────────────────────────────────────────────────────────────

const mirrored = await get(`${TWENTY}/rest/chatConversations?limit=200`, {
  Authorization: `Bearer ${TWENTY_KEY}`,
});
const mirroredIds = (mirrored.data?.chatConversations ?? [])
  .map((c) => c.chatwootConversationId)
  .filter((id) => id !== null);

// ── informe ────────────────────────────────────────────────────────────────

console.log('');
console.log('Reconciliación Chatwoot ↔ espejo en Twenty');
console.log('');

let drift = 0;
let checked = 0;

for (const entry of report) {
  if (entry.skipped) {
    console.log(`  ${entry.account}: no comprobable — ${entry.skipped}`);
    continue;
  }

  const missing = entry.ids.filter((id) => !mirroredIds.includes(id));
  const extra = mirroredIds.filter((id) => !entry.ids.includes(id));

  checked += 1;
  console.log(`  ${entry.account}`);
  console.log(`    en Chatwoot : ${entry.chatwoot}`);
  console.log(`    espejadas   : ${entry.ids.length - missing.length}`);

  if (missing.length > 0) {
    drift += missing.length;
    console.log(`    SIN ESPEJAR : ${missing.join(', ')}`);
    console.log('      → un webhook no llegó o se rechazó. Mirá los logs de');
    console.log('        twenty-server buscando "firma inválida".');
  }

  if (extra.length > 0) {
    console.log(`    huérfanas en Twenty: ${extra.join(', ')}`);
    console.log('      → se borraron en Chatwoot pero siguen en el espejo.');
  }
}

console.log('');

// "Sin deriva" solo puede decirse de lo que se midió. Declararlo cuando no se
// comprobó nada es peor que no informar: da tranquilidad sin fundamento.
if (checked === 0) {
  console.log('NO COMPROBADO: ninguna cuenta pudo leerse. No se sabe si hay deriva.');
  process.exit(2);
}

console.log(
  drift === 0
    ? `Sin deriva en ${checked} cuenta(s).`
    : `DERIVA: ${drift} conversación(es) sin espejar.`,
);

process.exit(drift === 0 ? 0 : 1);
