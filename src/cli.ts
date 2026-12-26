#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { buildsDir, compile, prepare } from './android.ts';
import { inspectWeb } from './web.ts';

const program = import.meta.filename.endsWith('.ts') ? 'npm run pack --' : 'android-packager';
const usage = [
  program + ' check <web-directory>',
  program + ' prepare <web-directory> --id com.example.app --name "My App"',
  program + ' build <web-directory> --id com.example.app --name "My App" [--format apk|aab]',
  '',
  'prepare generates an Android project. build also runs Gradle.',
  'APK is debug-signed for testing. AAB is an unsigned release bundle.'
].join('\n');

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      id: { type: 'string' },
      format: { type: 'string' },
      help: { type: 'boolean', short: 'h' }
    }
  });
  if (values.help || positionals.length === 0) return console.log(usage);
  const [command, input] = positionals;
  if (positionals.length !== 2 || !['check', 'prepare', 'build'].includes(command)) throw new Error(usage);
  if (values.format && (command !== 'build' || !['apk', 'aab'].includes(values.format))) {
    throw new Error('Use --format apk or --format aab with build.');
  }
  const web = inspectWeb(input, buildsDir);
  console.log('Validated ' + web.files.size + ' files in ' + web.source);
  for (const message of web.warnings) console.warn('Warning: ' + message);
  if (command === 'check') return;
  if (!values.id || !values.name) throw new Error(usage);
  const project = prepare(web, values.id, values.name);
  console.log('Android project: ' + project);
  if (command === 'build') {
    const format = values.format ?? 'apk';
    console.log((format === 'apk' ? 'Debug APK: ' : 'Unsigned AAB: ') + compile(project, format));
  }
}

try {
  main();
} catch (error) {
  console.error('Error: ' + (error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
}
