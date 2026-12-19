// Notas de voz de mentira, byte a byte, para las pruebas de `opus-mono.ts`.
//
// El CRC va bit a bit y no con tabla, a propósito: es otra implementación que
// la del código que se prueba, así que un fallo en una no se tapa con la otra.

const crc = (bytes: Uint8Array): number => {
  let value = 0;

  for (const byte of bytes) {
    value ^= byte << 24;

    for (let bit = 0; bit < 8; bit += 1) value = value & 0x80000000 ? (value << 1) ^ 0x04c11db7 : value << 1;
  }

  return value >>> 0;
};

const ascii = (text: string) => new TextEncoder().encode(text);

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;

  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }

  return out;
};

/** Un paquete Opus de 20 ms codificado en estéreo: el bit `s` del TOC puesto. */
const STEREO_PACKET = new Uint8Array([(31 << 3) | 0x04, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

/** La cabecera `OpusHead` (RFC 7845 §5.1). La familia 1 lleva su tabla de corrientes. */
const opusHead = (channels: number, family: number): Uint8Array => {
  const head = new Uint8Array(family === 0 ? 19 : 21 + channels);
  const view = new DataView(head.buffer);

  head.set(ascii('OpusHead'));
  head[8] = 1;
  head[9] = channels;
  view.setUint16(10, 312, true);
  view.setUint32(12, 48000, true);
  view.setInt16(16, 0, true);
  head[18] = family;

  if (family !== 0) head.set([1, channels === 2 ? 1 : 0, ...Array.from({ length: channels }, (_, index) => index)], 19);

  return head;
};

const opusTags = (): Uint8Array => {
  const vendor = ascii('prueba');
  const tags = new Uint8Array(16 + vendor.length);
  const view = new DataView(tags.buffer);

  tags.set(ascii('OpusTags'));
  view.setUint32(8, vendor.length, true);
  tags.set(vendor, 12);

  return tags;
};

const oggPage = (headerType: number, granule: number, sequence: number, packet: Uint8Array): Uint8Array => {
  const lacing: number[] = [];

  for (let rest = packet.length; ; rest -= 255) {
    lacing.push(Math.min(rest, 255));
    if (rest < 255) break;
  }

  const page = new Uint8Array(27 + lacing.length + packet.length);
  const view = new DataView(page.buffer);

  page.set(ascii('OggS'));
  page[5] = headerType;
  view.setUint32(6, granule, true);
  view.setUint32(14, 7, true);
  view.setUint32(18, sequence, true);
  page[26] = lacing.length;
  page.set(lacing, 27);
  page.set(packet, 27 + lacing.length);
  view.setUint32(22, crc(page), true);

  return page;
};

/**
 * Una nota Ogg/Opus como la de Firefox: cabecera, etiquetas y un paquete. El
 * paquete es estéreo siempre; lo que cambia es cuántos canales declara.
 */
export const oggOpus = ({ channels, family = 0 }: { channels: number; family?: number }): Uint8Array =>
  concat(oggPage(0x02, 0, 0, opusHead(channels, family)), oggPage(0x00, 0, 1, opusTags()), oggPage(0x04, 960, 2, STEREO_PACKET));

// ── WebM ────────────────────────────────────────────────────────────────────

const size = (length: number): number[] => (length < 0x7f ? [0x80 | length] : [0x40 | (length >> 8), length & 0xff]);

const element = (id: number[], ...children: Uint8Array[]): Uint8Array => {
  const data = concat(...children);

  return concat(new Uint8Array([...id, ...size(data.length)]), data);
};

const float64 = (value: number): Uint8Array => {
  const bytes = new Uint8Array(8);

  new DataView(bytes.buffer).setFloat64(0, value);

  return bytes;
};

/** Una nota WebM/Opus como la de Chrome, con lo mínimo que lee la recontenedorización de Chatwoot. */
export const webmOpus = ({ channels }: { channels: number }): Uint8Array =>
  concat(
    element([0x1a, 0x45, 0xdf, 0xa3]),
    element(
      [0x18, 0x53, 0x80, 0x67],
      element(
        [0x16, 0x54, 0xae, 0x6b],
        element(
          [0xae],
          element([0x63, 0xa2], opusHead(channels, 0)),
          element([0xe1], element([0xb5], float64(48000)), element([0x9f], new Uint8Array([channels]))),
        ),
      ),
      element(
        [0x1f, 0x43, 0xb6, 0x75],
        element([0xe7], new Uint8Array([0])),
        element([0xa3], new Uint8Array([0x81, 0, 0, 0x80]), STEREO_PACKET),
      ),
    ),
  );

/** Lo que dice la primera página de un Ogg/Opus, y si su CRC cuadra. */
export const readOpusHead = (ogg: Uint8Array): { channels: number; family: number; crcOk: boolean } => {
  const headerLength = 27 + ogg[26];
  const pageLength = headerLength + ogg.subarray(27, headerLength).reduce((total, value) => total + value, 0);
  const page = ogg.slice(0, pageLength);
  const stored = new DataView(page.buffer).getUint32(22, true);

  new DataView(page.buffer).setUint32(22, 0, true);

  return { channels: ogg[headerLength + 9], family: ogg[headerLength + 18], crcOk: crc(page) === stored };
};
