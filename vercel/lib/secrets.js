'use strict';
/* Keyed hashing for everything identifying that could reach a cache.
 *
 * The identity index is a map from identity to row numbers. Keyed by the raw
 * national ID or passport number it would put volunteers' documents in Redis as
 * property names, so every key goes through HMAC-SHA256 with a server-side salt
 * (ERCV_INDEX_SALT) and only the hex digest is ever stored. Sessions keep a
 * digest of the identity fields instead of the fields themselves.
 *
 * With no salt the app still runs, but the identity index is never written to
 * the shared cache and sessions stay in the instance's memory, so nothing
 * identifying leaves the process. /api/health says which mode is active. */

const crypto = require('crypto');

const salt = String(process.env.ERCV_INDEX_SALT || '').trim();
const enabled = Boolean(salt);

function hmac(value) {
  return crypto.createHmac('sha256', salt).update(String(value), 'utf8').digest('hex');
}

/** Digest used as an index key. Empty string when no salt is configured. */
function idKey(normalized) {
  const v = String(normalized == null ? '' : normalized);
  if (!v) return '';
  return enabled ? hmac('id\n' + v) : '';
}

/** Digest of an arbitrary value, for comparing two copies without storing it. */
function digest(value) {
  return enabled ? hmac('json\n' + JSON.stringify(value)) : '';
}

/** Rate-limit key for a client address: keyed digest when possible. */
function ipKey(ip) {
  const v = String(ip == null || ip === '' ? 'unknown' : ip);
  if (enabled) return hmac('ip\n' + v);
  return crypto.createHash('sha256').update('ip\n' + v, 'utf8').digest('hex');
}

/** Cache handle for session state: the shared cache only when identities are
 * hashed, otherwise this instance's memory. */
function sessionStore() {
  const redis = require('./redis');
  return enabled ? redis : redis.local;
}

function sessionKey(token) {
  return 'ercv:ses:v2:' + String(token == null ? '' : token);
}

/** Wrap a value for storage: a digest when salted, the value itself in memory. */
function seal(value) {
  return enabled ? { d: digest(value) } : { v: value };
}

/** Compare a sealed value against a freshly built one. */
function sealMatches(sealed, value) {
  if (!sealed) return false;
  if (enabled) return Boolean(sealed.d) && digest(value) === sealed.d;
  return JSON.stringify(sealed.v) === JSON.stringify(value);
}

module.exports = { enabled, hmac, idKey, digest, ipKey, sessionStore, sessionKey, seal, sealMatches };
