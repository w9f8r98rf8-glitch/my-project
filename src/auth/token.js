import { createHmac, timingSafeEqual } from 'node:crypto';

function encodeBase64Url(value) {
  const buffer = Buffer.isBuffer(value) ? value : Buffer.from(value, 'utf8');
  return buffer.toString('base64url');
}

function decodeBase64UrlJson(segment) {
  try {
    const json = Buffer.from(segment, 'base64url').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Sign an HS256 JWT token with `iat` and `exp` claims.
 * @param {Record<string, unknown>} payload
 * @param {string} secret
 * @param {{ expiresInSeconds?: number }} [options]
 * @returns {string}
 */
export function signToken(payload, secret, { expiresInSeconds = 3600 } = {}) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const headerSegment = encodeBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadSegment = encodeBase64Url(
    JSON.stringify({
      ...payload,
      iat: nowSeconds,
      exp: nowSeconds + expiresInSeconds,
    }),
  );

  const signingInput = `${headerSegment}.${payloadSegment}`;
  const signature = createHmac('sha256', secret).update(signingInput).digest();
  return `${signingInput}.${encodeBase64Url(signature)}`;
}

/**
 * Verify an HS256 JWT token and return its decoded payload, or null if invalid/expired.
 * @param {string} token
 * @param {string} secret
 * @returns {Record<string, unknown> | null}
 */
export function verifyToken(token, secret) {
  if (typeof token !== 'string') {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [headerSegment, payloadSegment, signatureSegment] = parts;
  const header = decodeBase64UrlJson(headerSegment);
  if (!header || header.alg !== 'HS256' || header.typ !== 'JWT') {
    return null;
  }

  const signingInput = `${headerSegment}.${payloadSegment}`;
  const expectedSig = createHmac('sha256', secret).update(signingInput).digest();
  let actualSig;
  try {
    actualSig = Buffer.from(signatureSegment, 'base64url');
  } catch {
    return null;
  }

  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  const payload = decodeBase64UrlJson(payloadSegment);
  if (!payload || typeof payload.exp !== 'number') {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSeconds) {
    return null;
  }

  return payload;
}
