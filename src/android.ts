import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, dirname, join, resolve } from 'node:path';
import type { inspectWeb } from './web.ts';

const root = resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const cli = join(dirname(require.resolve('@capacitor/cli/package.json')), 'bin/capacitor');
export const buildsDir = resolve('builds');
// Generated projects can live outside the packager, so give Capacitor our module lookup paths.
const nodePath = [...(require.resolve.paths('@capacitor/android') ?? []), process.env.NODE_PATH].filter(Boolean).join(delimiter);
const workspaceSdk = join(root, '.android-sdk');

function run(cwd: string, program: string, args: string[]) {
  const result = spawnSync(program, args, {
    cwd, stdio: 'inherit', env: { ...process.env, CI: 'true', CAPACITOR_TELEMETRY_DISABLED: '1', NODE_PATH: nodePath }
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(program + ' failed (' + (result.signal ?? result.status) + ').');
}

export function prepare(web: ReturnType<typeof inspectWeb>, appId: string, appName: string) {
  if (!/^[a-zA-Z]\w*(\.[a-zA-Z]\w*)+$/.test(appId) || appId.length > 150 ||
      appId.split('.').some(s => /^(abstract|assert|boolean|break|byte|case|catch|char|class|const|continue|default|do|double|else|enum|extends|false|final|finally|float|for|goto|if|implements|import|instanceof|int|interface|long|native|new|null|package|private|protected|public|return|short|static|strictfp|super|switch|synchronized|this|throw|throws|transient|true|try|void|volatile|while)$/.test(s))) {
    throw new Error('Use a Java package ID such as com.example.shop, without reserved words.');
  }
  if (!appName.trim() || /[\p{Cc}\\$]|^[@?]/u.test(appName)) {
    throw new Error('Enter an app name without control characters, backslashes, $, or a leading @ or ?.');
  }
  mkdirSync(buildsDir, { recursive: true });
  const job = mkdtempSync(join(buildsDir, appId + '-'));
  const android = join(job, 'android');
  const main = join(android, 'app/src/main');
  try {
    const { dependencies } = require('../package.json');
    writeFileSync(join(job, 'package.json'), JSON.stringify({ name: 'generated-app', private: true, dependencies }));
    writeFileSync(join(job, 'capacitor.config.json'), JSON.stringify({ appId, appName, webDir: 'www' }, null, 2));
    cpSync(web.source, join(job, 'www'), { recursive: true });
    run(job, process.execPath, [cli, 'add', 'android']);

    if (!process.env.ANDROID_HOME && !process.env.ANDROID_SDK_ROOT &&
        existsSync(join(workspaceSdk, 'platforms')) && !existsSync(join(android, 'local.properties'))) {
      writeFileSync(join(android, 'local.properties'), 'sdk.dir=' + workspaceSdk.replaceAll('\\', '/') + '\n');
    }

    const activity = readFileSync(join(root, 'src/MainActivity.java'), 'utf8');
    writeFileSync(join(main, 'java', ...appId.split('.'), 'MainActivity.java'),
      activity.replace('package com.example.packager;', 'package ' + appId + ';'));

    // Capacitor may report a failed sync inside a successful "add" command.
    for (const file of web.files) {
      const asset = join(main, 'assets/public', file);
      if (!statSync(asset).isFile()) throw new Error('Capacitor did not copy ' + file);
    }
    return android;
  } catch (error) {
    rmSync(job, { recursive: true, force: true });
    throw error;
  }
}

export function compile(android: string, format: string) {
  const bundle = format === 'aab';
  const task = bundle ? 'bundleRelease' : 'assembleDebug';
  if (process.platform === 'win32') {
    run(android, 'cmd.exe', ['/d', '/c', '.\\gradlew.bat', task]);
  } else {
    run(android, 'sh', ['gradlew', task]);
  }
  const file = join(android, 'app/build/outputs', bundle
    ? 'bundle/release/app-release.aab' : 'apk/debug/app-debug.apk');
  if (!statSync(file).size) throw new Error('Gradle produced an empty artifact.');
  return file;
}
