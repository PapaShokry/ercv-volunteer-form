'use strict';
/* Redis cache over Upstash's REST API (no SDK). When UPSTASH_REDIS_REST_URL and
 * UPSTASH_REDIS_REST_TOKEN are absent it falls back to a per-instance memory
 * cache so the app still runs; the shared cache is what makes it fast. */

// Accepts Upstash's own names or the ones Vercel's Redis/KV integration injects.
const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim().replace(/\/+$/, '');
const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
const enabled = Boolean(url && token);

const memory = new Map();
const MEMORY_LIMIT = 4000;

function memoryGet(key) {
  const hit = memory.get(key);
  if (!hit) return null;
  if (hit.expiresAt && hit.expiresAt < Date.now()) { memory.delete(key); return null; }
  return hit.value;
}

function memorySet(key, value, ttlSeconds) {
  if (memory.size > MEMORY_LIMIT) {
    const oldest = memory.keys().next().value;
    if (oldest) memory.delete(oldest);
  }
  memory.set(key, { value, expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : 0 });
}

async function command(args) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.error) {
    throw new Error('REDIS_FAILED: ' + ((body && body.error) || ('HTTP ' + res.status)));
  }
  return body.result;
}

async function getJSON(key) {
  if (enabled) {
    try {
      const raw = await command(['GET', key]);
      if (raw != null) { try { return JSON.parse(raw); } catch (e) { return null; } }
    } catch (e) { /* fall back to memory */ }
  }
  return memoryGet(key);
}

async function setJSON(key, value, ttlSeconds) {
  memorySet(key, value, ttlSeconds);
  if (!enabled) return true;
  try {
    const payload = JSON.stringify(value);
    if (ttlSeconds) await command(['SET', key, payload, 'EX', String(ttlSeconds)]);
    else await command(['SET', key, payload]);
    return true;
  } catch (e) {
    return false;
  }
}

async function del(key) {
  memory.delete(key);
  if (!enabled) return true;
  try { await command(['DEL', key]); return true; } catch (e) { return false; }
}

/** Counter for rate limits and nonce attempts. Returns the new count. */
async function incr(key, ttlSeconds) {
  if (enabled) {
    try {
      const n = await command(['INCR', key]);
      if (n === 1 && ttlSeconds) await command(['EXPIRE', key, String(ttlSeconds)]);
      return Number(n);
    } catch (e) { /* fall through to memory */ }
  }
  const current = Number(memoryGet(key) || 0) + 1;
  memorySet(key, current, ttlSeconds);
  return current;
}

// Memory-only handle, for values that must never leave this instance.
const local = {
  getJSON: async (key) => memoryGet(key),
  setJSON: async (key, value, ttlSeconds) => { memorySet(key, value, ttlSeconds); return true; },
  del: async (key) => { memory.delete(key); return true; },
  incr: async (key, ttlSeconds) => {
    const current = Number(memoryGet(key) || 0) + 1;
    memorySet(key, current, ttlSeconds);
    return current;
  },
};

/** Test aid: every key and value currently held in memory. */
function _dump() { return Array.from(memory.entries()).map(([k, v]) => [k, v.value]); }

function _clear() { memory.clear(); }

module.exports = { enabled, getJSON, setJSON, del, incr, local, _dump, _clear };
