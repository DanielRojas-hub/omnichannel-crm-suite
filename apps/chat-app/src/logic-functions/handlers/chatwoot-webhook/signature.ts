import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_CLOCK_SKEW_SECONDS = 300;

/** `sha256=` y sesenta y cuatro dígitos hexadecimales: lo que produce `OpenSSL::HMAC.hexdigest`. */
const SIGNATURE_SHAPE = /^sha256=[0-9a-f]{64}$/i;

export type HeaderCheck = { ok: true } | { ok: false; error: string };

const nowInSeconds = () => Math.floor(Date.now() / 1000);

const constantTimeEqual = (expected: string, provided: string): boolean => {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');

  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Lo que se puede decir de las cabeceras **sin el secreto**, y por tanto sin
 * tocar la base.
 *
 * El receptor tiene que leer el secreto del key-value antes de poder verificar
 * la firma, y `kv.get` es una consulta GraphQL que acaba en Postgres. Sin esta
 * criba, cada petición basura a una ruta sin autenticación costaba una
 * consulta (#48). Esto no verifica nada: descarta lo que ni lo intenta —sin
 * cabeceras, con una firma que no tiene forma de firma, con un timestamp que
 * no es un número o que está fuera de la ventana— y deja el resto para la
 * comprobación de verdad.
 *
 * `nowSeconds` se recibe para poder probar la ventana sin esperar cinco
 * minutos.
 */
export const signatureHeadersLookValid = (
  signatureHeader: string | undefined,
  timestampHeader: string | undefined,
  nowSeconds: number = nowInSeconds(),
): HeaderCheck => {
  if (!signatureHeader || !timestampHeader) {
    return { ok: false, error: 'the signature headers are missing' };
  }

  if (!SIGNATURE_SHAPE.test(signatureHeader)) {
    return { ok: false, error: 'malformed signature' };
  }

  const timestamp = Number(timestampHeader);

  if (!Number.isFinite(timestamp)) {
    return { ok: false, error: 'invalid timestamp' };
  }

  if (Math.abs(nowSeconds - timestamp) > MAX_CLOCK_SKEW_SECONDS) {
    return { ok: false, error: 'timestamp outside the five-minute window' };
  }

  return { ok: true };
};

/**
 * Chatwoot firma `sha256=HMAC_SHA256(secret, "<timestamp>.<body>")` y manda el
 * timestamp aparte. Verificar solo el cuerpo — que es lo que uno escribe por
 * instinto — acepta repeticiones indefinidas de un webhook capturado.
 */
export const signatureIsValid = (
  rawBody: string,
  signatureHeader: string | undefined,
  timestampHeader: string | undefined,
  secret: string,
  nowSeconds: number = nowInSeconds(),
): boolean => {
  if (!signatureHeadersLookValid(signatureHeader, timestampHeader, nowSeconds).ok) {
    return false;
  }

  const expected = `sha256=${createHmac('sha256', secret)
    .update(`${timestampHeader}.${rawBody}`)
    .digest('hex')}`;

  // La forma ya se comprobó arriba; la comparación va en minúsculas por si el
  // emisor algún día escribiera el hexadecimal en mayúsculas.
  return constantTimeEqual(expected, (signatureHeader as string).toLowerCase());
};

/**
 * La firma de las rutas operativas —adoptar una cuenta— que no tienen sesión
 * de usuario: `HMAC_SHA256(secret, body)` en hexadecimal, sin prefijo y sin
 * timestamp. Es más simple que la de Chatwoot porque quien la usa es una
 * persona con acceso a los ajustes de la app, no un tercero.
 */
export const sharedSecretIsValid = (
  rawBody: string,
  provided: string | undefined,
  secret: string,
): boolean => {
  if (!provided) return false;

  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');

  return constantTimeEqual(expected, provided);
};
