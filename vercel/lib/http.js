'use strict';

function respond(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store, max-age=0');
  res.end(JSON.stringify(body));
}

function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string' && req.body.trim()) {
    try { return JSON.parse(req.body); } catch (e) { return {}; }
  }
  return {};
}

function clientIp(req) {
  const forwarded = req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip']);
  const raw = Array.isArray(forwarded) ? forwarded[0] : String(forwarded || '');
  return raw.split(',')[0].trim() || 'unknown';
}

function accepting() {
  const v = String(process.env.ERCV_ACCEPTING == null ? '1' : process.env.ERCV_ACCEPTING).trim().toLowerCase();
  return !(v === '0' || v === 'false' || v === 'no' || v === 'off' || v === 'paused');
}

module.exports = { respond, readBody, clientIp, accepting };
