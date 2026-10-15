import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const viteCli = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const testWorker = fileURLToPath(new URL('../dist/sw-update-test.js', import.meta.url));

function run(args, options = {}) {
  return spawn(process.execPath, [viteCli, ...args], { stdio: 'inherit', ...options });
}

const build = run(['build']);
const buildCode = await new Promise(resolve => build.on('exit', resolve));
if (buildCode !== 0) process.exit(typeof buildCode === 'number' ? buildCode : 1);

await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
await writeFile(testWorker, "self.addEventListener('install', event => event.waitUntil(Promise.resolve()));", 'utf8');
const preview = run(['preview', '--host', '127.0.0.1', '--port', '4175', '--strictPort']);
const stopPreview = () => preview.kill();
process.on('SIGINT', stopPreview);
process.on('SIGTERM', stopPreview);
const previewCode = await new Promise(resolve => preview.on('exit', resolve));
await rm(testWorker, { force: true });
process.exit(typeof previewCode === 'number' ? previewCode : 1);
