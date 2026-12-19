// UNA NOTA DE VOZ SALE SIEMPRE MONO (2026-09-27)
//
// WhatsApp solo reproduce Ogg/Opus mono: su tabla de medios dice «mono input
// only». Medido con el número del dueño: una nota estéreo llega, Twilio la da
// por leída, y el teléfono dice «This audio is no longer available». Ni Twilio
// ni Chatwoot dan error.
//
// LA GRABADORA NO PUEDE PEDIRLO
// El puente del sandbox de Twenty (2.42.6) reduce las opciones de
// `getUserMedia` a «audio sí o no», y el host abre el micrófono con las de por
// defecto: un `channelCount: 1` no llega a ninguna parte. Así que se arregla
// aquí, al mandarla, y vale para cualquier navegador y cualquier micrófono.
//
// SIN RECODIFICAR
// La cabecera de un Ogg/Opus dice cuántos canales **salen**, que puede no ser
// cuántos se codificaron (RFC 7845 §5.1), y cualquier corriente Opus se puede
// decodificar en mono (§5.1.1.2). Basta con declarar un canal: el reproductor
// mezcla los dos al decodificar. Se toca un byte de la primera página y su CRC.

/** La tabla del CRC de Ogg (RFC 3533): polinomio 0x04C11DB7, sin reflejar. */
const OGG_CRC_TABLE = (() => {
  const table = new Uint32Array(256);

  for (let index = 0; index < 256; index += 1) {
    let crc = index << 24;

    for (let bit = 0; bit < 8; bit += 1) crc = ((crc << 1) ^ (crc & 0x80000000 ? 0x04c11db7 : 0)) >>> 0;

    table[index] = crc;
  }

  return table;
})();

const oggCrc = (bytes: Uint8Array): number => {
  let crc = 0;

  for (const byte of bytes) crc = (OGG_CRC_TABLE[((crc >>> 24) ^ byte) & 0xff] ^ (crc << 8)) >>> 0;

  return crc;
};

/** Los cuatro bytes con que empieza toda página Ogg: «OggS». */
export const isOgg = (bytes: Uint8Array): boolean =>
  bytes.length >= 4 && bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53;

/**
 * El mismo Ogg/Opus con la salida declarada mono.
 *
 * Solo toca lo que entiende: la primera página (BOS) con la cabecera
 * `OpusHead` de una sola corriente (familia 0) y dos canales. Cualquier otra
 * cosa —ya mono, otra familia, otro formato, una página rota— vuelve tal cual.
 */
export const withMonoOutput = (ogg: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> => {
  if (!isOgg(ogg) || ogg.length < 27 || (ogg[5] & 0x02) === 0) return ogg;

  const headerLength = 27 + ogg[26];

  if (ogg.length < headerLength) return ogg;

  let bodyLength = 0;

  for (let index = 27; index < headerLength; index += 1) bodyLength += ogg[index];

  const pageLength = headerLength + bodyLength;

  // `OpusHead` son 19 bytes: la firma, la versión, los canales (byte 9) … y la
  // familia (byte 18).
  if (bodyLength < 19 || ogg.length < pageLength) return ogg;
  if (new TextDecoder().decode(ogg.subarray(headerLength, headerLength + 8)) !== 'OpusHead') return ogg;
  if (ogg[headerLength + 9] !== 2 || ogg[headerLength + 18] !== 0) return ogg;

  const mono = ogg.slice();
  const view = new DataView(mono.buffer, mono.byteOffset, mono.byteLength);

  mono[headerLength + 9] = 1;
  view.setUint32(22, 0, true);
  view.setUint32(22, oggCrc(mono.subarray(0, pageLength)), true);

  return mono;
};
