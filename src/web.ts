import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parse, type DefaultTreeAdapterMap } from 'parse5';

const origin = 'https://localhost';

function signingMaterial(file: string) {
  if (/\.(?:jks|keystore|p12|pfx|key|pk8|ppk)$/i.test(file)) return true;
  return /\.pem$/i.test(file) && /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(readFileSync(file, 'utf8'));
}

function inspectUrl(url: URL, page: string, files: Set<string>, warnings: Set<string>, isAsset: boolean) {
  if (url.protocol === 'data:') return;
  if (!['https:', 'http:', 'ws:', 'wss:'].includes(url.protocol)) {
    warnings.add(page + ': check support for the ' + url.protocol + ' URL scheme in Android WebView.');
    return;
  }
  if (url.origin !== origin) {
    if (['localhost', '[::1]', '0.0.0.0'].includes(url.hostname) || /^127\./.test(url.hostname)) {
      warnings.add(page + ': ' + url.origin + ' points to the phone. Use a reachable HTTPS endpoint.');
    } else if (url.protocol === 'http:' || url.protocol === 'ws:') {
      warnings.add(page + ': cleartext endpoint ' + url.origin + ' may be blocked on Android. Use HTTPS or WSS.');
    } else {
      warnings.add(page + ': ' + url.origin + (isAsset
        ? ' serves external assets. Bundle them for offline startup.'
        : ' requires a network connection. Check API access from ' + origin + '.'));
    }
    return;
  }
  let path: string;
  try {
    path = decodeURIComponent(url.pathname).slice(1);
  } catch {
    throw new Error(page + ': invalid URL encoding in local path ' + url.pathname);
  }
  if (files.has(path)) return;
  if (/^api(?:\/|$)/.test(path)) {
    warnings.add(page + ': /api requests resolve to the local app. Use a hosted HTTPS API for server routes.');
  } else if (path === '_next/image') {
    warnings.add(page + ': the Next.js image optimizer needs a server. Export unoptimized images or use a custom image loader.');
  } else if (isAsset) {
    throw new Error('Missing local asset referenced by ' + page + ': ' + url.pathname +
      '. Pass the complete web build and check its base URL.');
  }
}

// Match only literal request targets. Do not execute application code or print tokens from query strings.
function inspectRequests(code: string, page: string, files: Set<string>, warnings: Set<string>) {
  const calls = /\b(?:fetch|axios(?:\.(?:get|post|put|delete|patch|head|options))?|WebSocket|EventSource)\s*\(\s*["'\x60]((?:(?:https?|wss?):\/\/|\/)[^"'\x60\s]*)/gi;
  for (const match of code.matchAll(calls)) {
    const url = URL.parse(match[1], origin);
    if (url) inspectUrl(url, page, files, warnings, false);
  }
}

function inspectPage(html: string, page: string, files: Set<string>, warnings: Set<string>) {
  const document = parse(html, { sourceCodeLocationInfo: true });
  const elements: DefaultTreeAdapterMap['element'][] = [];
  function visit(node: DefaultTreeAdapterMap['node']) {
    if ('tagName' in node) elements.push(node);
    if ('childNodes' in node) node.childNodes.forEach(visit);
  }
  visit(document);

  // parse5 synthesizes missing tags. Capacitor needs an actual head in the file.
  if (!elements.some(el => el.tagName === 'head' && el.sourceCodeLocation?.startTag)) {
    throw new Error('Add an explicit <head> to ' + page + ' so Capacitor can load its bridge.');
  }

  const attr = (el: DefaultTreeAdapterMap['element'], key: string) =>
    el.attrs.find(a => a.name === key)?.value;
  const base = elements.find(el => el.tagName === 'base' && attr(el, 'href'));
  const pageUrl = new URL('/' + page.split('/').map(encodeURIComponent).join('/'), origin);
  const baseUrl = base ? URL.parse(attr(base, 'href')!, pageUrl) : pageUrl;
  if (!baseUrl) throw new Error(page + ': invalid <base href>. Check the web build base URL.');
  for (const el of elements) {
    const rel = attr(el, 'rel')?.toLowerCase().split(/\s+/) ?? [];
    const resource = el.tagName === 'link' && (rel.includes('stylesheet') || rel.includes('modulepreload') ||
      (rel.includes('preload') && ['script', 'style'].includes(attr(el, 'as') ?? '')));
    const script = el.tagName === 'script';
    if (script && !attr(el, 'src')) {
      for (const child of el.childNodes) {
        if ('value' in child) inspectRequests(child.value, page, files, warnings);
      }
    }
    if (!resource && !script && el.tagName !== 'form' && el.tagName !== 'img') continue;
    const src = attr(el, resource ? 'href' : el.tagName === 'form' ? 'action' : 'src');
    if (src === undefined) continue;
    const url = URL.parse(src, baseUrl);
    if (!url) throw new Error(page + ': invalid URL on <' + el.tagName + '>.');
    inspectUrl(url, page, files, warnings, resource || script);
  }
}

export function inspectWeb(input: string, buildsDir: string) {
  const entry = lstatSync(resolve(input), { throwIfNoEntry: false });
  if (!entry?.isDirectory()) throw new Error('Pass a regular web build directory containing index.html.');
  const source = realpathSync(input);
  const output = relative(source, buildsDir);
  if (output !== '..' && !output.startsWith('..' + sep) && !isAbsolute(output)) {
    throw new Error('The builds folder would be inside the web output directory. Run this command from the parent folder.');
  }
  const names = readdirSync(source);
  if (basename(source) === '.next' || names.some(name => /^next\.config\.[cm]?[jt]s$/.test(name)) ||
      (names.includes('.next') && !names.includes('index.html'))) {
    throw new Error('Next.js requires a static export for this packager. Set output: "export" in next.config, ' +
      'run next build and pass out/ with index.html. Host Server Actions, API routes and request-time rendering on a server.');
  }
  if (!names.includes('index.html')) {
    throw new Error('Expected a web build containing index.html. Pass dist/ after a production build. For Next.js set output: "export", run next build and pass out/.');
  }
  const files = new Set<string>();
  const warnings = new Set<string>();
  // Inspect each directory entry before descending into it, including Windows junctions.
  function collect(dir: string) {
    for (const name of readdirSync(join(source, dir))) {
      const file = dir ? dir + '/' + name : name;
      const entry = lstatSync(join(source, file));
      if (entry.isSymbolicLink() || !(entry.isDirectory() || entry.isFile())) {
        throw new Error('Web assets must be regular files and directories: ' + file);
      }
      if (/^(node_modules|\.git|\.next|\.env(?:\..*)?)$/i.test(name)) {
        throw new Error('Found ' + file + '. Pass built assets only.');
      }
      if (entry.isDirectory()) {
        collect(file);
      } else {
        if (signingMaterial(join(source, file))) {
          throw new Error('Remove signing material or private keys from web assets: ' + file + '. Keep signing files outside the web build.');
        }
        files.add(file);
      }
    }
  }
  collect('');
  if (!files.has('index.html')) throw new Error('Expected a regular index.html file.');
  for (const file of files) {
    if (/\.html$/i.test(file)) inspectPage(readFileSync(join(source, file), 'utf8'), file, files, warnings);
    if (/\.[cm]?js$/i.test(file)) inspectRequests(readFileSync(join(source, file), 'utf8'), file, files, warnings);
  }
  return { source, files, warnings };
}
