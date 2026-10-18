import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function fail(errors, label, message) { errors.push(`${label}: ${message}`); }
function safeRelative(root, relative) {
  const clean = relative.replace(/^\/+/, '').replaceAll('\\', '/');
  const target = path.resolve(root, clean);
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) throw new Error(`path escapes asset root: ${relative}`);
  return target;
}
function assetRelative(manifestPath) {
  return manifestPath.replaceAll('\\', '/').replace(/^assets\//, '');
}
async function loadJson(file) { return JSON.parse(await readFile(file, 'utf8')); }
async function exists(file) { try { return (await stat(file)).isFile(); } catch { return false; } }

function pngInfo(buffer) {
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE) || buffer.readUInt32BE(8) !== 13 || buffer.toString('ascii', 12, 16) !== 'IHDR') throw new Error('invalid PNG signature or 13-byte IHDR');
  const width = buffer.readUInt32BE(16), height = buffer.readUInt32BE(20), colorType = buffer[25];
  if (!width || !height) throw new Error('PNG dimensions must be nonzero');
  // PNG color types 4 and 6 carry alpha; palette transparency needs a full chunk scan.
  let alpha = colorType === 4 || colorType === 6;
  let offset = 8, ended = false;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    if (offset + 12 + length > buffer.length) throw new Error('truncated PNG chunk');
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    if (type === 'tRNS') alpha = true;
    offset += 12 + length;
    if (type === 'IEND') { if (length !== 0) throw new Error('invalid IEND length'); ended = true; break; }
  }
  if (!ended) throw new Error('missing PNG IEND');
  return { width, height, alpha };
}

function wavInfo(buffer) {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') throw new Error('invalid RIFF/WAVE header');
  const riffEnd = buffer.readUInt32LE(4) + 8;
  if (riffEnd > buffer.length) throw new Error('RIFF size exceeds file length');
  let format, dataBytes = 0, offset = 12;
  while (offset + 8 <= riffEnd) {
    const length = buffer.readUInt32LE(offset + 4), end = offset + 8 + length;
    if (end > riffEnd) throw new Error(`truncated ${buffer.toString('ascii', offset, offset + 4)} chunk`);
    const chunk = buffer.toString('ascii', offset, offset + 4);
    if (chunk === 'fmt ') {
      if (length < 16) throw new Error('short fmt chunk');
      format = { encoding: buffer.readUInt16LE(offset + 8), channels: buffer.readUInt16LE(offset + 10), sampleRate: buffer.readUInt32LE(offset + 12), byteRate: buffer.readUInt32LE(offset + 16), blockAlign: buffer.readUInt16LE(offset + 20), bits: buffer.readUInt16LE(offset + 22) };
    } else if (chunk === 'data') dataBytes += length;
    offset = end + (length & 1);
  }
  if (!format || !dataBytes) throw new Error('missing fmt or data chunk');
  if (format.encoding !== 1) throw new Error(`expected PCM encoding 1, found ${format.encoding}`);
  if (format.channels < 1 || format.sampleRate < 1 || format.bits < 1 || format.byteRate < 1) throw new Error('invalid PCM format values');
  const expectedAlign = format.channels * format.bits / 8;
  if (!Number.isInteger(expectedAlign) || format.blockAlign !== expectedAlign) throw new Error('PCM block alignment is inconsistent with channels/bit depth');
  if (format.byteRate !== format.sampleRate * expectedAlign) throw new Error('PCM byte rate is inconsistent with sample rate/block alignment');
  if (dataBytes % expectedAlign !== 0) throw new Error('PCM data size is not aligned to complete sample frames');
  return { ...format, duration: dataBytes / format.byteRate };
}

export async function verifyAssets({ root = ROOT, dist = false } = {}) {
  root = path.resolve(root);
  const errors = [], counts = { png: 0, expansionWav: 0, speechWav: 0, cueWav: 0 };
  const sourceAssets = await loadJson(path.join(root, 'src/expansion/asset-manifest.json'));
  const sourceAudio = await loadJson(path.join(root, 'src/expansion/audio-manifest.json'));
  const publicAssetsPath = path.join(root, 'public/assets/expansion/asset_manifest.json');
  const publicAudioPath = path.join(root, 'public/assets/expansion/audio_manifest.json');
  const publicAssets = await loadJson(publicAssetsPath), publicAudio = await loadJson(publicAudioPath);
  if (!isDeepStrictEqual(sourceAssets, publicAssets)) fail(errors, 'public/assets/expansion/asset_manifest.json', 'does not semantically match src/expansion/asset-manifest.json');
  if (!isDeepStrictEqual(sourceAudio, publicAudio)) fail(errors, 'public/assets/expansion/audio_manifest.json', 'does not semantically match src/expansion/audio-manifest.json');

  const seenPaths = new Set();
  for (const entry of sourceAssets.files ?? []) {
    const label = entry.id || entry.path || 'expansion PNG';
    if (seenPaths.has(entry.path)) fail(errors, label, `duplicate manifest path ${entry.path}`);
    seenPaths.add(entry.path);
    const file = safeRelative(path.resolve(root, 'public/assets/expansion'), assetRelative(entry.path));
    try {
      const info = pngInfo(await readFile(file)); counts.png++;
      if (Array.isArray(entry.sizePx) && (info.width !== entry.sizePx[0] || info.height !== entry.sizePx[1])) fail(errors, label, `PNG is ${info.width}x${info.height}; manifest says ${entry.sizePx.join('x')}`);
      if (typeof entry.alpha === 'boolean' && info.alpha !== entry.alpha) fail(errors, label, `PNG alpha=${info.alpha}; manifest says alpha=${entry.alpha}`);
    } catch (error) { fail(errors, label, `${entry.path}: ${error.message}`); }
  }
  const audioPaths = new Set();
  for (const entry of sourceAudio.files ?? []) {
    const label = entry.id || entry.path || 'expansion WAV';
    if (audioPaths.has(entry.path)) fail(errors, label, `duplicate manifest path ${entry.path}`);
    audioPaths.add(entry.path);
    try {
      const info = wavInfo(await readFile(safeRelative(path.resolve(root, 'public/assets/expansion'), assetRelative(entry.path)))); counts.expansionWav++;
      if (info.channels !== 1 || info.sampleRate !== sourceAudio.sampleRateHz || info.bits !== 16) fail(errors, label, `expected PCM16 mono ${sourceAudio.sampleRateHz}Hz; found PCM${info.bits} ${info.channels}ch ${info.sampleRate}Hz`);
      if (Number.isFinite(entry.seconds) && Math.abs(info.duration - entry.seconds) > 0.015) fail(errors, label, `duration ${info.duration.toFixed(3)}s differs from declared ${entry.seconds}s`);
    } catch (error) { fail(errors, label, `${entry.path}: ${error.message}`); }
  }

  const speech = await loadJson(path.join(root, 'src/audio/starter-recordings.json'));
  const cues = await loadJson(path.join(root, 'src/audio/mission-cues.json'));
  for (const [label, entries, counter] of [['bundled speech', speech, 'speechWav'], ['mission cue', cues, 'cueWav']]) {
    const ids = new Set();
    for (const entry of entries) {
      const name = `${label} ${entry.id}`;
      if (ids.has(entry.id)) fail(errors, name, `duplicate id ${entry.id}`);
      ids.add(entry.id);
      if (!/^\/assets\//.test(entry.path ?? '') || !/^[a-f\d]{64}$/i.test(entry.sha256 ?? '')) { fail(errors, name, 'expected /assets/... path and SHA-256 metadata'); continue; }
      const file = safeRelative(path.join(root, 'public'), entry.path);
      try {
        const bytes = await readFile(file); counts[counter]++;
        const digest = createHash('sha256').update(bytes).digest('hex');
        if (digest !== entry.sha256.toLowerCase()) fail(errors, name, `SHA-256 mismatch at ${entry.path}`);
        const wav = wavInfo(bytes);
        if (entry.mimeType !== 'audio/wav') fail(errors, name, `unexpected MIME metadata ${entry.mimeType}`);
        if (!wav.duration) fail(errors, name, 'WAV has zero duration');
      } catch (error) { fail(errors, name, `${entry.path}: ${error.message}`); }
    }
  }

  if (dist) {
    const distRoot = path.resolve(root, 'dist');
    if (!(await exists(path.join(distRoot, 'sw.js')))) fail(errors, 'dist/sw.js', 'missing; run the production build first');
    const sw = await readFile(path.join(distRoot, 'sw.js'), 'utf8').catch(() => '');
    const cache = sw.match(/const PRECACHE_URLS = (\[[^;]+\]);/);
    let precache = [];
    try { if (cache) precache = JSON.parse(cache[1]); else fail(errors, 'dist/sw.js', 'cannot read generated precache URL list'); } catch { fail(errors, 'dist/sw.js', 'generated precache URL list is invalid'); }
    for (const url of precache) if (/test-fixtures|asset-verification-fixtures/i.test(url)) fail(errors, 'dist/sw.js', `test fixture URL leaked into precache: ${url}`);
    for (const rel of ['index.html', 'sw.js']) {
      const body = await readFile(path.join(distRoot, rel), 'utf8').catch(() => '');
      if (/__WORDSHIP_PWA_BUILD__|sw-update-(?:test|delayed|failed)\.js|sw-[^"'\s]*-test\.js/i.test(body)) fail(errors, `dist/${rel}`, 'known PWA test marker or script reference leaked into production');
    }
    async function scanKnownFixtures(directory, prefix = '') {
      for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
        const rel = `${prefix}${entry.name}`;
        if (/(?:^|\/)(?:sw-update-(?:test|delayed|failed)\.js|sw-[^/]*-test\.js|__WORDSHIP_PWA_BUILD__|test-fixtures|asset-verification-fixtures)(?:\/|$)/i.test(rel)) fail(errors, `dist/${rel}`, 'known PWA test fixture leaked into production output');
        if (entry.isDirectory()) await scanKnownFixtures(path.join(directory, entry.name), `${rel}/`);
      }
    }
    await scanKnownFixtures(distRoot);
    for (const entry of [...(sourceAssets.files ?? []), ...(sourceAudio.files ?? [])]) {
      const rel = `assets/expansion/${assetRelative(entry.path)}`;
      const built = safeRelative(distRoot, rel);
      if (!(await exists(built))) fail(errors, `dist/${rel}`, 'missing production asset');
      else {
        try {
          const [sourceBytes, builtBytes] = await Promise.all([readFile(safeRelative(path.resolve(root, 'public/assets/expansion'), assetRelative(entry.path))), readFile(built)]);
          if (!sourceBytes.equals(builtBytes)) fail(errors, `dist/${rel}`, 'bytes differ from public expansion asset');
        } catch (error) { fail(errors, `dist/${rel}`, `could not compare production bytes: ${error.message}`); }
        if (!precache.some(url => url.endsWith(`/${rel}`) || url === `/${rel}`)) fail(errors, `dist/${rel}`, 'not included in service-worker precache');
      }
    }
    for (const entries of [speech, cues]) for (const entry of entries) {
      const rel = entry.path.replace(/^\//, '');
      const sourceFile = safeRelative(path.join(root, 'public'), entry.path);
      const built = safeRelative(distRoot, rel);
      try {
        const [sourceBytes, builtBytes] = await Promise.all([readFile(sourceFile), readFile(built)]);
        if (!sourceBytes.equals(builtBytes)) fail(errors, `dist/${rel}`, 'bytes differ from public runtime asset');
        if (!precache.some(url => url.endsWith(`/${rel}`) || url === `/${rel}`)) fail(errors, `dist/${rel}`, 'not included in service-worker precache');
      } catch (error) { fail(errors, `dist/${rel}`, `missing production speech/cue file: ${error.message}`); }
    }
  }
  return { errors, counts };
}

export async function main(args = process.argv.slice(2)) {
  const unknown = args.filter(arg => arg !== '--dist');
  if (unknown.length) { console.error(`Unknown option: ${unknown.join(', ')}\nUsage: node scripts/verify-assets.mjs [--dist]`); return 2; }
  try {
    const result = await verifyAssets({ dist: args.includes('--dist') });
    console.log(`Checked ${result.counts.png} PNGs, ${result.counts.expansionWav} expansion WAVs, ${result.counts.speechWav} bundled recordings, ${result.counts.cueWav} mission cues${args.includes('--dist') ? ', plus production output and precache' : ''}.`);
    console.log('Checks cover file presence, PNG IHDR dimensions/alpha metadata, WAV PCM container/format/duration, manifest copies, and declared SHA-256. They do not assess phonetic accuracy, audio quality, playback, or rights/licensing.');
    if (result.errors.length) { for (const error of result.errors) console.error(`FAIL ${error}`); return 1; }
    console.log('Asset verification passed.'); return 0;
  } catch (error) { console.error(`Asset verification could not run: ${error.message}`); return 1; }
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) process.exitCode = await main();
