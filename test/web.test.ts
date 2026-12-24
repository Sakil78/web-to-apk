import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { inspectWeb } from '../src/web.ts';

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'packager-web-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'dist');
  const add = (file: string, content = '') => {
    const target = join(source, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  add('index.html', '<html><head></head><body></body></html>');
  return { root, source, add, check: () => inspectWeb(source, join(root, 'builds')) };
}

test('checks relative scripts and styles in both Next.js page layouts', t => {
  const { add, check } = fixture(t);
  add('docs/detail/index.html', '<head><script src="./page.js?rev=2"></script></head>');
  assert.throws(check, /docs\/detail\/index\.html.*docs\/detail\/page\.js/);
  add('docs/detail/page.js');
  add('docs/terms.html', '<head><link rel="STYLESHEET" href="./terms%20page.css#theme"></head>');
  assert.throws(check, /docs\/terms\.html.*terms%20page\.css/);
  add('docs/terms page.css');
  assert.equal(check().files.size, 5);
});

test('reports the affected page for bad nested base URLs and missing preloads', t => {
  const { add, check } = fixture(t);
  add('checkout/index.html', '<head><base href="http://[oops"></head>');
  assert.throws(check, /checkout\/index\.html.*base/);
  add('checkout/index.html', '<head><link rel="modulepreload" href="/missing.js"></head>');
  assert.throws(check, /checkout\/index\.html.*missing\.js/);
  add('checkout/index.html', '<head><script src="/bad%ZZ.js"></script></head>');
  assert.throws(check, /checkout\/index\.html.*encoding/);
});

test('explains the Next.js export step for source and server builds', t => {
  const { root } = fixture(t);
  writeFileSync(join(root, 'next.config.mjs'), 'throw new Error("never import the config")');
  const builds = join(tmpdir(), 'packager-builds');
  assert.throws(() => inspectWeb(root, builds), /Next\.js.*export.*out\/.*Server Actions/);
  mkdirSync(join(root, '.next'));
  assert.throws(() => inspectWeb(join(root, '.next'), builds), /Next\.js.*export.*out\//);
});

test('reports loopback, cleartext and absolute server requests without exposing query data', t => {
  const { add, check } = fixture(t);
  add('index.html', '<head><script>fetch("/api/payees?session=private")</script>' +
    '<script src="/app.js"></script></head>');
  add('app.js', 'axios.get("http://localhost:8080/me"); fetch("http://api.example.com/user");' +
    'fetch("https://name:private@backend.example.com/data?key=private");');
  const messages = Array.from(check().warnings).join('\n');
  assert.match(messages, /index\.html.*\/api/);
  assert.match(messages, /app\.js.*localhost:8080.*phone/);
  assert.match(messages, /app\.js.*cleartext.*api\.example\.com/);
  assert.match(messages, /app\.js.*https:\/\/backend\.example\.com.*https:\/\/localhost/);
  assert.doesNotMatch(messages, /private/);
});

test('distinguishes a bundled static API response from features that need a server', t => {
  const { add, check } = fixture(t);
  add('index.html', '<head><script>fetch("/api/rates.json")</script></head>' +
    '<body><img src="/_next/image?url=%2Flogo.png&amp;w=96&amp;q=80"></body>');
  add('api/rates.json', '{}');
  const warnings = Array.from(check().warnings);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /image optimizer/);
});

test('rejects linked inputs and nested directory links before traversing them', t => {
  const { root, source, check } = fixture(t);
  const link = join(root, 'dist-link');
  symlinkSync(source, link, 'junction');
  assert.throws(() => inspectWeb(link, join(root, 'builds')), /regular/);
  symlinkSync(root, join(source, 'cycle'), 'junction');
  assert.throws(check, /regular.*cycle/);
});

test('prevents packaging environment and signing files', t => {
  const { source, add, check } = fixture(t);
  add('assets/upload.jks');
  assert.throws(check, /upload\.jks/);
  rmSync(join(source, 'assets/upload.jks'));
  add('assets/signing.pem', '-----BEGIN PRIVATE KEY-----');
  assert.throws(check, /private keys.*signing\.pem/);
  add('assets/signing.pem', '-----BEGIN CERTIFICATE-----');
  assert.equal(check().files.size, 2);
  add('.env.production');
  assert.throws(check, /built assets/);
});
