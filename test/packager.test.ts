import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { buildsDir, prepare } from '../src/android.ts';
import { inspectWeb } from '../src/web.ts';

function fixture(t: TestContext, head = '') {
  const dir = mkdtempSync(join(tmpdir(), 'web input '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'index.html'), '<html><head>' + head + '</head><body></body></html>');
  return dir;
}

test('resolves base paths, URL escapes and query strings, and warns about network assets', t => {
  const dir = fixture(t, '<base href="/assets/"><script src="main%20app.js?v=1"></script>' +
    '<link rel="stylesheet" href="https://example.org/style.css">');
  assert.throws(() => inspectWeb(dir, buildsDir), /Missing local asset/);
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets/main app.js'), '');
  const web = inspectWeb(dir, buildsDir);
  assert.equal(web.files.size, 2);
  assert.equal(web.warnings.size, 1);
});

test('rejects server output, accidental source inputs and recursive copies', t => {
  const dir = fixture(t);
  mkdirSync(join(dir, '.next'));
  assert.throws(() => inspectWeb(join(dir, '.next'), buildsDir), /export/);
  assert.throws(() => inspectWeb(dir, buildsDir), /built assets/);
  assert.throws(() => inspectWeb(dir, join(dir, 'builds')), /builds folder/);
});

test('rejects malformed Android identifiers and missing head tags before generation', t => {
  const dir = fixture(t);
  const web = inspectWeb(dir, buildsDir);
  assert.throws(() => prepare(web, 'com.example.bad-name', 'App'), /package ID/);
  assert.throws(() => prepare(web, 'com.example.class', 'App'), /package ID/);
  writeFileSync(join(dir, 'index.html'), '<body>Missing head</body>');
  assert.throws(() => inspectWeb(dir, buildsDir), /<head>/);
});

test('generates a Java activity and packages nested exports without changing the input', t => {
  const dir = fixture(t, '<script src="/_next/main.js"></script>');
  mkdirSync(join(dir, '_next'));
  mkdirSync(join(dir, 'about'));
  writeFileSync(join(dir, '_next/main.js'), 'console.log(1)');
  writeFileSync(join(dir, 'about/index.html'), '<html><head></head><body>About</body></html>');
  const project = prepare(inspectWeb(dir, buildsDir), 'org.example.preview', 'A & B');
  t.after(() => rmSync(dirname(project), { recursive: true, force: true }));
  const main = join(project, 'app/src/main');
  assert.match(readFileSync(join(main, 'java/org/example/preview/MainActivity.java'), 'utf8'), /^package org.example.preview;/);
  assert.match(readFileSync(join(main, 'res/values/strings.xml'), 'utf8'), /A &amp; B/);
  assert.match(readFileSync(join(project, 'app/build.gradle'), 'utf8'), /applicationId "org.example.preview"/);
  assert.equal(readFileSync(join(main, 'assets/public/_next/main.js'), 'utf8'), 'console.log(1)');
  assert.match(readFileSync(join(main, 'assets/public/about/index.html'), 'utf8'), /About/);
  assert.ok(!existsSync(join(dir, 'android')));
});

test('writes builds to the current directory and links Capacitor from outside the packager', t => {
  const dir = fixture(t);
  const cwd = mkdtempSync(join(tmpdir(), 'packager cwd '));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const result = spawnSync(process.execPath, [resolve(import.meta.dirname, '../src/cli.ts'), 'prepare', dir,
    '--id', 'org.example.outside', '--name', 'Outside'], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const [job] = readdirSync(join(cwd, 'builds'));
  const android = join(cwd, 'builds', job, 'android');
  const settings = readFileSync(join(android, 'capacitor.settings.gradle'), 'utf8');
  const capacitor = settings.match(/new File\('([^']+)'\)/)![1];
  assert.ok(existsSync(join(resolve(android, capacitor), 'build.gradle')), capacitor);
});
