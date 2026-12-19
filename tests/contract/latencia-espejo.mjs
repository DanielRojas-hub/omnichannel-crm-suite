#!/usr/bin/env node
//
// Cuánto tarda un mensaje de Chatwoot en aparecer en el espejo de Twenty.
//
// POR QUÉ EXISTE
// La latencia que ve el agente son dos tramos y solo uno se puede elegir:
//
//   Chatwoot despacha ──tramo 2──► la fila del espejo ──tramo 3──► la pantalla
//
// El tramo 3 es el intervalo del latido de la bandeja, y lo elegimos nosotros.
// El **tramo 2 no**: es un job de Sidekiq, un POST a Twenty, la ejecución de una
// logic function y las escrituras del espejo. Nadie lo ha cronometrado nunca, y
// es el número que decide una discusión abierta: si el tramo 2 son tres
// segundos, un WebSocket contra Chatwoot no iría «tres segundos más rápido»,
// iría **tres segundos por delante de la verdad**, que es un problema de diseño
// y no de milisegundos. Ver `docs/tres-huecos-medidas-alternas.md`, §1.7 y §5.
//
// Uso:
//   TWENTY_API_KEY=<key> node tests/contract/latencia-espejo.mjs
//   TWENTY_API_KEY=<key> node tests/contract/latencia-espejo.mjs --limit 500
//   TWENTY_API_KEY=<key> node tests/contract/latencia-espejo.mjs --slo-ms 2000
//
// Sin efectos secundarios: solo lee.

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
const TWENTY_KEY = process.env.TWENTY_API_KEY;

if (!TWENTY_KEY) {
  console.error('Falta TWENTY_API_KEY.');
  process.exit(2);
}

const flag = (name, fallback) => {
  const index = process.argv.indexOf(name);

  return index === -1 ? fallback : Number(process.argv[index + 1]);
};

const LIMIT = flag('--limit', 200);
const SLO_MS = flag('--slo-ms', null);

/**
 * El suelo por debajo del cual una medida no es una medida.
 *
 * `toIsoDate` cae a `new Date().toISOString()` cuando el payload no trae
 * `created_at`, así que esos mensajes salen con `sentAt` ≈ `createdAt` y una
 * diferencia de milisegundos. No son mensajes rápidos: son mensajes sin fecha.
 */
const FLOOR_MS = 50;

const get = async (url) => {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${TWENTY_KEY}` },
  });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`${url} → ${response.status}: ${text.slice(0, 160)}`);
  }

  return JSON.parse(text);
};

const body = await get(
  `${TWENTY}/rest/chatMessages?limit=${LIMIT}&order_by=createdAt[DescNullsLast]`,
);
const rows = body?.data?.chatMessages ?? [];

if (rows.length === 0) {
  console.log('No hay mensajes espejados. Nada que medir.');
  process.exit(0);
}

let missingDates = 0;
let belowFloor = 0;
let negative = 0;
let wholeSeconds = 0;

const samples = [];

for (const row of rows) {
  if (!row.sentAt || !row.createdAt) {
    missingDates += 1;
    continue;
  }

  const sent = Date.parse(row.sentAt);
  const mirrored = Date.parse(row.createdAt);

  if (Number.isNaN(sent) || Number.isNaN(mirrored)) {
    missingDates += 1;
    continue;
  }

  // Chatwoot pasa unos campos del payload por `.to_i` —epoch en **segundos**— y
  // otros los deja en ISO. Si `sentAt` cae siempre en un segundo redondo, la
  // medida está cuantizada a ±1 s y sirve para detectar «esto tarda seis
  // segundos», no para distinguir 300 ms de 1200 ms.
  if (sent % 1000 === 0) wholeSeconds += 1;

  const delta = mirrored - sent;

  if (delta < 0) {
    negative += 1;
    continue;
  }

  if (delta < FLOOR_MS) {
    belowFloor += 1;
    continue;
  }

  samples.push(delta);
}

// Un mensaje que tardó horas en aparecer no es un mensaje lento: es un webhook
// que no llegó en vivo —el stack estaba parado, o se reprocesó después— y
// meterlo en la misma distribución que los demás convierte el p90 en ruido. Se
// separan y se cuentan aparte, porque como dato operativo valen: dicen cuántos
// eventos no llegaron cuando tenían que llegar.
const LIVE_CEILING_MS = 60_000;

const live = samples.filter((delta) => delta <= LIVE_CEILING_MS);
const late = samples.filter((delta) => delta > LIVE_CEILING_MS);

if (live.length === 0) {
  console.log(
    `n=0, nada que medir · ${rows.length} filas leídas, ` +
      `${missingDates} sin fecha, ${belowFloor} por debajo del suelo, ` +
      `${negative} negativas, ${late.length} que no llegaron en vivo`,
  );
  process.exit(0);
}

live.sort((left, right) => left - right);

const percentile = (fraction) =>
  live[Math.min(live.length - 1, Math.floor(live.length * fraction))];

const quantised = wholeSeconds === rows.length - missingDates;

console.log('');
console.log('Tramo 2 — Chatwoot despacha → fila del espejo escrita');
console.log('');
console.log(`  n            ${live.length} de ${rows.length} filas leídas`);
console.log(`  p50          ${percentile(0.5)} ms`);
console.log(`  p90          ${percentile(0.9)} ms`);
console.log(`  p99          ${percentile(0.99)} ms`);
console.log(`  máx          ${live[live.length - 1]} ms`);
console.log('');

if (late.length > 0) {
  const worstHours = (late[late.length - 1] / 3_600_000).toFixed(1);

  console.log(
    `  fuera de la distribución: ${late.length} mensaje(s) tardaron más de ` +
      `${LIVE_CEILING_MS / 1000} s en aparecer (el peor, ${worstHours} h).`,
  );
  console.log(
    '  Eso no es latencia: es un webhook que no llegó en vivo. Si el número crece,',
  );
  console.log('  el problema está en la entrega, no en la velocidad.');
  console.log('');
}

console.log(
  `  descartadas  ${missingDates} sin fecha · ${belowFloor} por debajo de ${FLOOR_MS} ms · ${negative} negativas`,
);
console.log(
  `  resolución   ${
    quantised
      ? '±1 s — Chatwoot mandó las fechas como epoch en segundos, así que estos ' +
        'números detectan un tramo lento pero no distinguen 300 ms de 1200 ms'
      : 'milisegundos — Chatwoot mandó las fechas en ISO'
  }`,
);
console.log('');
// Los dos sellos se producen **dentro de la VM de Docker**: `sentAt` lo pone el
// contenedor de Chatwoot y `createdAt` la escritura de Twenty. El reloj del host
// no entra en la resta, así que la deriva host↔VM —que en Docker Desktop no es
// cero después de una suspensión— no puede contaminar el resultado.
console.log('  Ambas marcas vienen de dentro de Docker: el reloj del host no interviene.');
console.log('');

if (SLO_MS !== null && percentile(0.9) > SLO_MS) {
  console.error(`p90 ${percentile(0.9)} ms supera el SLO de ${SLO_MS} ms.`);
  process.exit(1);
}

process.exit(0);
