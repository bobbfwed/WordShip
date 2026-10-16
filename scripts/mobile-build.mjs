import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const entries = {};
async function collect(directory, prefix = '') {
  for (const item of await readdir(path.join(root, directory), { withFileTypes: true })) {
    const relative = path.posix.join(prefix, item.name);
    const absolute = path.join(root, directory, item.name);
    if (item.isDirectory()) await collect(path.join(directory, item.name), relative);
    else if (item.isFile() && item.name !== 'wordship-mobile.zip') entries[relative] = new Uint8Array(await readFile(absolute));
  }
}

await collect('');
const archive = zipSync(entries, { level: 6 });
await writeFile(path.join(root, 'wordship-mobile.zip'), archive);
const kib = Math.ceil(archive.byteLength / 1024);
console.log(`Created dist/wordship-mobile.zip (${Object.keys(entries).length} production files, ${kib} KiB).`);
