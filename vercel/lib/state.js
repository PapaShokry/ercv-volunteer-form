'use strict';
/* Stateless request state.
 *
 * Vercel runs many instances, so a nonce or session kept in one instance's
 * memory is not there when the next request lands on another one, and the form
 * fails with "session expired" at random. The nonce is therefore a signed token
 * and the session token carries its payload encrypted with AES-256-GCM, so the
 * flow needs no shared store at all. Redis stays a cache for the identity index,
 * not a requirement for correctness.
 *
 * The key comes from ERCV_STATE_KEY, or from ERCV_INDEX_SALT when that is set.
 * With neither, the app falls back to the stored (per-instance) behaviour. */

const crypto = require('crypto');

const material = String(process.env.ERCV_STATE_KEY || process.env.ERCV_INDEX_SALT || '').trim();
const enabled = Boolean(material);

const NONCE_TTL_MS = 2 * 60 * 60 * 1000;
const SESSION_TTL_MS = 30 * 60 * 1000;

function derive(label) {
  const raw = crypto.hkdfSync('sha256', Buffer.from(material, 'utf8'), Buffer.alloc(0), Buffer.from(label, 'utf8'), 32);
  return Buffer.from(raw);
}
const nonceKey = enabled ? derive('ercv-nonce-v1') : null;
const sessionKey = enabled ? derive('ercv-session-v1') : null;

function b64url(buf) { return Buffer.from(buf).toString('base64url'); }

function sign(body) {
  return b64url(crypto.createHmac('sha256', nonceKey).update(body, 'utf8').digest());
}

/** A nonce that proves itself: v1.<issued-at>.<random>.<hmac>. */
function issueNonce() {
  const body = 'v1.' + Date.now().toString(36) + '.' + b64url(crypto.randomBytes(12));
  return body + '.' + sign(body);
}

function checkNonce(token) {
  const s = String(token == null ? '' : token);
  const parts = s.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return false;
  const body = parts.slice(0, 3).join('.');
  const expected = Buffer.from(sign(body), 'utf8');
  const given = Buffer.from(parts[3], 'utf8');
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return false;
  const issued = parseInt(parts[1], 36);
  if (!Number.isFinite(issued)) return false;
  const age = Date.now() - issued;
  return age >= -60000 && age <= NONCE_TTL_MS;
}

/** Session token: s1.<iv|tag|ciphertext>, holding the state plus its expiry. */
function sealSession(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', sessionKey, iv);
  const plain = Buffer.from(JSON.stringify(Object.assign({}, value, { exp: Date.now() + SESSION_TTL_MS })), 'utf8');
  const ct = Buffer.concat([cipher.update(plain), cipher.final()]);
  return 's1.' + b64url(Buffer.concat([iv, cipher.getAuthTag(), ct]));
}

function openSession(token) {
  const s = String(token == null ? '' : token);
  if (!s.startsWith('s1.')) return null;
  try {
    const raw = Buffer.from(s.slice(3), 'base64url');
    if (raw.length < 29) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', sessionKey, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const obj = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'));
    if (!obj || typeof obj.exp !== 'number' || obj.exp < Date.now()) return null;
    return obj;
  } catch (e) {
    return null;
  }
}

module.exports = { enabled, issueNonce, checkNonce, sealSession, openSession, NONCE_TTL_MS, SESSION_TTL_MS };
