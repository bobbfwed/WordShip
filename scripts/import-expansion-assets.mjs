import { cp, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const source = path.join(root, 'wordship-unlock-pack');
const output = path.join(root, 'public/assets/expansion');
const assets = JSON.parse(await readFile(path.join(source, 'asset_manifest.json'), 'utf8'));
const audio = JSON.parse(await readFile(path.join(source, 'audio_manifest.json'), 'utf8'));
await mkdir(output, { recursive: true });
for (const file of [...assets.files, ...audio.files]) {
  const sourceRelative = file.path.replaceAll('\\', '/');
  const outputRelative = sourceRelative.replace(/^assets\//, '');
  await mkdir(path.dirname(path.join(output, outputRelative)), { recursive: true });
  await cp(path.join(source, sourceRelative), path.join(output, outputRelative));
}
for (const [sourceName, publicName, codeName] of [
  ['asset_manifest.json', 'asset_manifest.json', 'asset-manifest.json'],
  ['behavior_catalog.json', 'behavior_catalog.json', 'behavior-catalog.json'],
  ['unlock_catalog.json', 'unlock_catalog.json', 'unlock-catalog.json'],
  ['audio_manifest.json', 'audio_manifest.json', 'audio-manifest.json'],
]) {
  await cp(path.join(source, sourceName), path.join(output, publicName));
  await cp(path.join(source, sourceName), path.join(root, 'src/expansion', codeName));
}
console.log(`Imported ${assets.files.length} PNGs and ${audio.files.length} WAVs into public/assets/expansion with source manifests in src/expansion`);
