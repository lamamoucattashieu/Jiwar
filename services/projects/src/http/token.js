// Signed access tokens (JSON Web Tokens, HS256) with Node's own crypto, so no
// extra package. The learning service signs them at login; both services verify
// them with the same secret (AUTH_TOKEN_SECRET, a Container Apps secret).
import { createHmac, timingSafeEqual } from 'node:crypto';

const b64url = (value) => Buffer.from(value).toString('base64url');
const HEADER = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));

const sign = (data, secret) => createHmac('sha256', secret).update(data).digest('base64url');

export function signToken(claims, secret, { ttlSeconds, now = Date.now } = {}) {
  const iat = Math.floor(now() / 1000);
  const payload = b64url(JSON.stringify({ ...claims, iat, exp: iat + ttlSeconds }));
  const data = `${HEADER}.${payload}`;
  return `${data}.${sign(data, secret)}`;
}

export class TokenError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // 'invalid_token' or 'token_expired'
  }
}

/** Returns the claims, or throws TokenError. Only HS256 tokens signed with this secret pass. */
export function verifyToken(token, secret, { now = Date.now } = {}) {
  const parts = String(token).split('.');
  if (parts.length !== 3 || parts[0] !== HEADER) throw new TokenError('invalid_token');
  const expected = Buffer.from(sign(`${parts[0]}.${parts[1]}`, secret));
  const given = Buffer.from(parts[2]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    throw new TokenError('invalid_token');
  }
  let claims;
  try {
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new TokenError('invalid_token');
  }
  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= now()) throw new TokenError('token_expired');
  return claims;
}
