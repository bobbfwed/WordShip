import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const viteCli = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const testWorker = fileURLToPath(new URL('../dist/sw-update-test.js', import.meta.url));
const delayedWorker = fileURLToPath(new URL('../dist/sw-update-delayed.js', import.meta.url));
const failedWorker = fileURLToPath(new URL('../dist/sw-update-failed.js', import.meta.url));

function run(args, options = {}) {
  return spawn(process.execPath, [viteCli, ...args], { stdio: 'inherit', ...options });
}

const build = run(['build']);
const buildCode = await new Promise(resolve => build.on('exit', resolve));
if (buildCode !== 0) process.exit(typeof buildCode === 'number' ? buildCode : 1);

await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
let updatedWorker = await readFile(new URL('../dist/sw.js', import.meta.url), 'utf8');
updatedWorker = updatedWorker.replace(/const CACHE_NAME = CACHE_PREFIX \+ '([a-f0-9]+)';/, "const CACHE_NAME = CACHE_PREFIX + '$1-test-v2';");
updatedWorker = updatedWorker.replace("requester?.postMessage({ type: 'WORDSHIP_UPDATE_ACTIVATED' });", "requester?.postMessage({ type: 'WORDSHIP_UPDATE_ACTIVATED' });\n      await new Promise(resolve => setTimeout(resolve, 400));");
updatedWorker = updatedWorker.replace('    if (cached) return cached;', `    if (cached) {
      if (navigation) {
        const html = await cached.text();
        return new Response(html.replace('</head>', '<script>window.__WORDSHIP_PWA_BUILD__="update-v2"</script></head>'), { headers: cached.headers });
      }
      return cached;
    }`);
if (!updatedWorker.includes('-test-v2\';') || !updatedWorker.includes('window.__WORDSHIP_PWA_BUILD__="update-v2"')) {
  throw new Error('Could not derive the alternate PWA worker from the production worker.');
}
await writeFile(testWorker, updatedWorker, 'utf8');
const delayed = updatedWorker.replace("const CACHE_NAME = CACHE_PREFIX + '", "const CACHE_NAME = CACHE_PREFIX + 'delayed-")
  .replace("event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS)));",
  "event.waitUntil((async () => { await new Promise(resolve => setTimeout(resolve, 1800)); await (await caches.open(CACHE_NAME)).addAll(PRECACHE_URLS); })());");
const failed = updatedWorker.replace("const CACHE_NAME = CACHE_PREFIX + '", "const CACHE_NAME = CACHE_PREFIX + 'failed-")
  .replace("event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS)));",
  "event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll([...PRECACHE_URLS, 'http://127.0.0.1:4177/guaranteed-precache-failure'])));");
if (!delayed.includes('setTimeout(resolve, 1800)') || !failed.includes('http://127.0.0.1:4177/guaranteed-precache-failure')) {
  throw new Error('Could not derive install fixtures from the generated production worker.');
}
await writeFile(delayedWorker, delayed, 'utf8');
await writeFile(failedWorker, failed, 'utf8');
const failureServer = createServer((_request, response) => {
  response.writeHead(503, { 'Access-Control-Allow-Origin': '*', 'Content-Length': '0' });
  response.end();
});
await new Promise((resolve, reject) => {
  failureServer.once('error', reject);
  failureServer.listen(4177, '127.0.0.1', resolve);
});
const preview = run(['preview', '--host', '127.0.0.1', '--port', '4175', '--strictPort']);
const stopPreview = () => { preview.kill(); failureServer.close(); };
process.on('SIGINT', stopPreview);
process.on('SIGTERM', stopPreview);
const previewCode = await new Promise(resolve => preview.on('exit', resolve));
await Promise.all([testWorker, delayedWorker, failedWorker].map(path => rm(path, { force: true })));
failureServer.close();
process.exit(typeof previewCode === 'number' ? previewCode : 1);
