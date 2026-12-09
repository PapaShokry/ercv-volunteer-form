'use strict';
/* The page must paint without waiting on a third party or on the network. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('no third-party font stylesheet in front of the first paint', () => {
  assert.equal(html.includes('fonts.googleapis.com'), false);
  assert.equal(html.includes('fonts.gstatic.com'), false);
  assert.match(html, /@font-face\s*{[^}]*font-family:'Amiri'/);
  assert.match(html, /<link rel="preload" href="\/assets\/amiri-arabic-400\.woff2"/);
});

test('the fonts are served from this deployment', () => {
  for (const f of ['amiri-arabic-400.woff2', 'amiri-arabic-700.woff2']) {
    const p = path.join(__dirname, '..', 'assets', f);
    const buf = fs.readFileSync(p);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'wOF2', f + ' is a woff2');
    assert.ok(buf.length > 10000, f + ' is a real subset');
    assert.ok(html.includes('/assets/' + f), f + ' is referenced');
  }
});

test('the form shows immediately instead of a loading card', () => {
  assert.match(html, /<section id="loading" class="card hidden">/);
  assert.match(html, /function load\(\) \{ \$\('loading'\)\.classList\.add\('hidden'\); setStage\(1\);/);
});

test('pressing next before the config arrives still works', () => {
  assert.match(html, /if \(!state\.config\) \{ state\.pendingBegin=true; return; \}/);
  assert.match(html, /if \(state\.pendingBegin\) \{ state\.pendingBegin=false; begin\(\); \}/);
});

test('assets are cached for a year', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  const rule = cfg.headers.find((h) => h.source === '/assets/(.*)');
  assert.ok(rule, 'assets header rule exists');
  assert.match(JSON.stringify(rule), /immutable/);
});

test('nothing parks a control off-canvas and creates a horizontal scroll area', () => {
  // The honeypot used left:-10000px, which in an RTL page became a 10,000px
  // horizontal scroll area on every device.
  assert.equal(/-10000px/.test(html), false);
  assert.match(html, /\.honeypot\s*{[^}]*clip-path:inset\(50%\)/);
  assert.match(html, /html, body \{ max-width:100%; overflow-x:hidden; \}/);
});

test('phone and laptop layouts are both declared', () => {
  assert.match(html, /@media \(max-width: 599px\)/);
  assert.match(html, /@media \(min-width: 1000px\)/);
  assert.match(html, /\.actions \{\s*position:sticky; bottom:0;/);
  assert.match(html, /font-size:16px; min-height:48px/);
});
