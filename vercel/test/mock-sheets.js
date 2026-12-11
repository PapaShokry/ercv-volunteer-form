'use strict';
/* In-memory stand-in for the Google Sheets v4 API, wired into globalThis.fetch so
 * the real handlers can be exercised without credentials. */

const ERCV = require('../lib/ercv-config.json');

const HEADERS = ERCV.HEADERS.concat(
  Array.from({ length: 31 }, (_, i) => String(i + 1)),
  ['عدد الايام']
);

function blankRow(width) { return Array.from({ length: width }, () => ''); }

function createWorkbook(seed) {
  const tabs = {};
  for (const name of ERCV.SHEETS) tabs[name] = [HEADERS.slice()];
  tabs[ERCV.REVIEW_SHEET] = [ERCV.QHEAD.slice()];
  tabs._ERCV_RESIDENCE_PROFILE_V1 = [['identity_hmac_v1', 'residence_governorate', 'approved_receipt', 'updated_at']];
  if (seed && typeof seed === 'object') {
    for (const [name, rows] of Object.entries(seed)) {
      if (!tabs[name]) tabs[name] = [HEADERS.slice()];
      for (const row of rows) tabs[name].push(row.slice());
    }
  }
  return tabs;
}

function colToNum(col) {
  let n = 0;
  for (const ch of col) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

function numToCol(n) {
  let s = '';
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

function parseA1(a1) {
  const bang = a1.lastIndexOf('!');
  let sheet = null;
  let ref = a1;
  if (bang >= 0) {
    sheet = a1.slice(0, bang).replace(/^'/, '').replace(/'$/, '').replace(/''/g, "'");
    ref = a1.slice(bang + 1);
  }
  const m = /^([A-Z]*)(\d*)(?::([A-Z]*)(\d*))?$/i.exec(ref.trim());
  if (!m) throw new Error('BAD_RANGE ' + a1);
  const [, c1, r1, c2, r2] = m;
  return {
    sheet,
    col1: c1 ? colToNum(c1.toUpperCase()) : 1,
    row1: r1 ? Number(r1) : 1,
    col2: c2 ? colToNum(c2.toUpperCase()) : (c1 ? colToNum(c1.toUpperCase()) : null),
    row2: r2 ? Number(r2) : (r1 ? Number(r1) : null),
    // `A2:H` with no end row means "to the end of the sheet", as Google reads it.
    openEnd: m[3] !== undefined && !r2,
  };
}

function createMock(options) {
  const tabs = options && options.tabs ? options.tabs : createWorkbook(options && options.seed);
  const calls = [];
  const writes = [];
  const formats = [];
  const notes = [];

  function readRange(tab, spec) {
    const grid = tabs[tab] || [];
    const row1 = spec.row1;
    const row2 = spec.openEnd || spec.row2 == null ? grid.length : spec.row2;
    const col1 = spec.col1;
    const col2 = spec.col2 == null ? col1 : spec.col2;
    const out = [];
    for (let r = row1; r <= row2; r++) {
      const source = grid[r - 1] || [];
      const row = [];
      for (let c = col1; c <= col2; c++) {
        const v = source[c - 1];
        row.push(v == null ? '' : v);
      }
      out.push(row);
    }
    while (out.length && out[out.length - 1].every((v) => v === '')) out.pop();
    return out;
  }

  function writeRange(tab, spec, values) {
    const grid = tabs[tab] || (tabs[tab] = []);
    for (let i = 0; i < values.length; i++) {
      const r = spec.row1 + i;
      while (grid.length < r) grid.push([]);
      const target = grid[r - 1];
      for (let j = 0; j < values[i].length; j++) {
        let v = values[i][j];
        // USER_ENTERED semantics: a leading apostrophe forces text and is not stored
        if (typeof v === 'string' && v.charAt(0) === "'") v = v.slice(1);
        target[spec.col1 - 1 + j] = v;
      }
    }
    return { updatedRange: `'${tab}'!${numToCol(spec.col1)}${spec.row1}:${numToCol(spec.col1 + (values[0] ? values[0].length : 1) - 1)}${spec.row1 + values.length - 1}`, updatedRows: values.length };
  }

  async function handle(url, init) {
    const u = new URL(url);
    const method = (init && init.method) || 'GET';
    calls.push(method + ' ' + u.pathname + u.search);
    if (u.hostname === 'oauth2.googleapis.com') {
      return json({ access_token: 'mock-token', expires_in: 3600 });
    }
    const path = decodeURIComponent(u.pathname);
    if (/^\/v4\/spreadsheets\/[^/:]+$/.test(path)) {
      return json({
        spreadsheetId: 'mock',
        properties: { title: 'بدلات شهر 12' },
        sheets: Object.keys(tabs).map((title, index) => ({ properties: { sheetId: index + 1, title, index } })),
      });
    }
    const valuesMatch = /^\/v4\/spreadsheets\/[^/]+\/values\/(.+)$/.exec(path);
    if (valuesMatch && method === 'GET') {
      const spec = parseA1(valuesMatch[1]);
      return json({ range: valuesMatch[1], majorDimension: 'ROWS', values: readRange(spec.sheet, spec) });
    }
    if (path.endsWith('/values:batchGet') && method === 'GET') {
      const ranges = u.searchParams.getAll('ranges');
      return json({
        valueRanges: ranges.map((r) => {
          const spec = parseA1(r);
          return { range: r, majorDimension: 'ROWS', values: readRange(spec.sheet, spec) };
        }),
      });
    }
    if (path.endsWith('/values:batchGet') && method !== 'GET') {
      // Google answers a POST here with an HTML 400 page, not JSON.
      return new Response('<!DOCTYPE html><html><body>Bad Request</body></html>', {
        status: 400, headers: { 'content-type': 'text/html' },
      });
    }
    const batchMatch = /^\/v4\/spreadsheets\/[^/]+:batchUpdate$/.exec(path);
    if (batchMatch && method === 'POST') {
      const body = JSON.parse(init.body);
      const replies = [];
      for (const request of body.requests || []) {
        if (request.addSheet) {
          const title = request.addSheet.properties.title;
          if (!tabs[title]) tabs[title] = [];
          replies.push({ addSheet: { properties: { sheetId: Object.keys(tabs).length, title } } });
        } else if (request.updateSheetProperties) {
          replies.push({ updateSheetProperties: {} });
        } else if (request.addProtectedRange) {
          replies.push({ addProtectedRange: { protectedRange: { protectedRangeId: 1 } } });
        } else if (request.repeatCell) {
          formats.push(request.repeatCell);
          replies.push({ repeatCell: {} });
        } else if (request.updateCells) {
          notes.push(request.updateCells);
          replies.push({ updateCells: {} });
        } else {
          throw new Error('MOCK_UNHANDLED batchUpdate ' + JSON.stringify(request).slice(0, 80));
        }
      }
      return json({ spreadsheetId: 'mock', replies });
    }
    const appendMatch = /^\/v4\/spreadsheets\/[^/]+\/values\/(.+):append$/.exec(path);
    if (appendMatch && method === 'POST') {
      const spec = parseA1(appendMatch[1]);
      const body = JSON.parse(init.body);
      const grid = tabs[spec.sheet] || (tabs[spec.sheet] = []);
      spec.row1 = grid.length + 1;
      const result = writeRange(spec.sheet, spec, body.values);
      writes.push({ kind: 'append', sheet: spec.sheet, row: spec.row1, values: body.values[0] });
      return json({ updates: result });
    }
    const updateMatch = /^\/v4\/spreadsheets\/[^/]+\/values\/(.+)$/.exec(path);
    if (updateMatch && method === 'PUT') {
      const spec = parseA1(updateMatch[1]);
      const body = JSON.parse(init.body);
      const result = writeRange(spec.sheet, spec, body.values);
      writes.push({ kind: 'update', sheet: spec.sheet, row: spec.row1, col: spec.col1, values: body.values });
      return json(result);
    }
    throw new Error('MOCK_UNHANDLED ' + method + ' ' + path);
  }

  function json(body) {
    return {
      ok: true,
      status: 200,
      async json() { return body; },
      async text() { return JSON.stringify(body); },
    };
  }

  return { tabs, calls, writes, formats, notes, handle, readRange };
}

function install(options) {
  const mock = createMock(options);
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => mock.handle(String(url), init);
  mock.restore = () => { globalThis.fetch = original; };
  return mock;
}

module.exports = { createWorkbook, createMock, install, HEADERS };
