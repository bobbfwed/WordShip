import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyAssets } from './verify-assets.mjs';

function png({ width = 2, height = 3, colorType = 6 } = {}) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = colorType;
  const chunk = (name, data) => { const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); out.write(name, 4); data.copy(out, 8); out.writeUInt32BE(0, 8 + data.length); return out; };
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IEND', Buffer.alloc(0))]);
}
function wav({ channels = 1, sampleRate = 22050, bits = 16, frames = 2205, encoding = 1 } = {}) {
  const data = Buffer.alloc(frames * channels * bits / 8);
  const fmt = Buffer.alloc(16); fmt.writeUInt16LE(encoding,0); fmt.writeUInt16LE(channels,2); fmt.writeUInt32LE(sampleRate,4);
  const byteRate = sampleRate * channels * bits / 8; fmt.writeUInt32LE(byteRate,8); fmt.writeUInt16LE(channels * bits / 8,12); fmt.writeUInt16LE(bits,14);
  const chunk = (name, body) => { const h=Buffer.alloc(8); h.write(name); h.writeUInt32LE(body.length,4); return Buffer.concat([h,body]); };
  const body = Buffer.concat([Buffer.from('WAVE'), chunk('fmt ',fmt), chunk('data',data)]);
  const head=Buffer.alloc(8); head.write('RIFF'); head.writeUInt32LE(body.length,4); return Buffer.concat([head,body]);
}
async function fixture(t) {
  const scratchParent = path.resolve(os.tmpdir());
  const root = await mkdtemp(path.join(scratchParent, 'wordship-asset-check-'));
  if (path.dirname(root) !== scratchParent || !path.basename(root).startsWith('wordship-asset-check-')) throw new Error('Unexpected fixture directory');
  t.after(() => rm(root, { recursive: true, force: true }));
  const put = async (rel, value) => { const file=path.join(root,rel); await mkdir(path.dirname(file),{recursive:true}); await writeFile(file,value); };
  const assetManifest = { schemaVersion:1, files:[{id:'test.ship',path:'assets/test.png',sizePx:[2,3],alpha:true}] };
  const audioManifest = { sampleRateHz:22050, files:[{id:'test.sfx',path:'assets/test.wav',seconds:0.1}] };
  const wordBytes = wav(), cueBytes = wav({channels:2});
  const recordings=[{id:'word',path:'/assets/audio/words/test.wav',sha256:createHash('sha256').update(wordBytes).digest('hex'),mimeType:'audio/wav'}];
  const cues=[{id:'find',path:'/assets/audio/words/cue.wav',sha256:createHash('sha256').update(cueBytes).digest('hex'),mimeType:'audio/wav'}];
  const json = value => `${JSON.stringify(value)}\n`;
  await put('src/expansion/asset-manifest.json',json(assetManifest)); await put('src/expansion/audio-manifest.json',json(audioManifest));
  await put('public/assets/expansion/asset_manifest.json',JSON.stringify({files:[{alpha:true,sizePx:[2,3],path:'assets/test.png',id:'test.ship'}],schemaVersion:1}));
  await put('public/assets/expansion/audio_manifest.json',json(audioManifest));
  await put('public/assets/expansion/test.png',png()); await put('public/assets/expansion/test.wav',wav());
  await put('src/audio/starter-recordings.json',json(recordings)); await put('src/audio/mission-cues.json',json(cues));
  await put('public/assets/audio/words/test.wav',wordBytes); await put('public/assets/audio/words/cue.wav',cueBytes);
  return {root,put,assetManifest,audioManifest};
}

test('passes coherent runtime manifests and checks declared asset metadata', async t => {
  const {root}=await fixture(t);
  const result=await verifyAssets({root});
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.counts,{png:1,expansionWav:1,speechWav:1,cueWav:1});
});

test('reports missing files, wrong PNG declarations, WAV format errors, and copied manifest drift', async t => {
  const {root,put,assetManifest}=await fixture(t);
  assetManifest.files.push({id:'missing',path:'assets/missing.png',sizePx:[9,9],alpha:false});
  await put('src/expansion/asset-manifest.json',JSON.stringify(assetManifest));
  await put('public/assets/expansion/asset_manifest.json',JSON.stringify(assetManifest));
  await put('public/assets/expansion/test.png',png({width:1,colorType:2}));
  await put('public/assets/expansion/test.wav',wav({channels:2,sampleRate:44100}));
  const result=await verifyAssets({root});
  assert.match(result.errors.join('\n'),/test\.ship: PNG is 1x3; manifest says 2x3/);
  assert.match(result.errors.join('\n'),/test\.ship: PNG alpha=false; manifest says alpha=true/);
  assert.match(result.errors.join('\n'),/test\.sfx: expected PCM16 mono 22050Hz/);
  assert.match(result.errors.join('\n'),/missing: assets\/missing\.png/);
});

test('detects actual copied-manifest drift, checksum tampering, and truncated media containers', async t => {
  const {root,put,assetManifest}=await fixture(t);
  assetManifest.files[0].sizePx=[4,5];
  await put('public/assets/expansion/asset_manifest.json',JSON.stringify(assetManifest));
  const recordings=JSON.parse(await readFile(path.join(root,'src/audio/starter-recordings.json'),'utf8'));
  recordings[0].sha256='0'.repeat(64);
  await put('src/audio/starter-recordings.json',JSON.stringify(recordings));
  await put('public/assets/expansion/test.png',png().subarray(0,29));
  await put('public/assets/expansion/test.wav',wav().subarray(0,44));
  const result=await verifyAssets({root});
  const failures=result.errors.join('\n');
  assert.match(failures,/asset_manifest\.json: does not semantically match/);
  assert.match(failures,/bundled speech word: SHA-256 mismatch/);
  assert.match(failures,/test\.ship: assets\/test\.png: invalid PNG signature or 13-byte IHDR/);
  assert.match(failures,/test\.sfx: assets\/test\.wav: RIFF size exceeds file length/);
});

test('dist mode rejects altered production bytes and missing precache coverage', async t => {
  const {root,put}=await fixture(t);
  await put('dist/assets/expansion/test.png',png()); await put('dist/assets/expansion/test.wav',wav());
  await put('dist/assets/audio/words/test.wav',wav({frames:2204})); await put('dist/assets/audio/words/cue.wav',wav({channels:2}));
  await put('dist/sw-update-test.js','test fixture');
  await put('dist/sw-update-delayed.js','delayed test fixture');
  await put('dist/sw-update-failed.js','failed test fixture');
  await put('dist/index.html','<!-- __WORDSHIP_PWA_BUILD__ -->');
  await put('dist/sw.js',`const PRECACHE_URLS = ["/assets/expansion/test.png"];`);
  const result=await verifyAssets({root,dist:true});
  assert.match(result.errors.join('\n'),/dist\/assets\/expansion\/test\.wav: not included in service-worker precache/);
  assert.match(result.errors.join('\n'),/dist\/assets\/audio\/words\/test\.wav: bytes differ from public runtime asset/);
  assert.match(result.errors.join('\n'),/dist\/assets\/audio\/words\/cue\.wav: not included in service-worker precache/);
  assert.match(result.errors.join('\n'),/dist\/index\.html: known PWA test marker/);
  assert.match(result.errors.join('\n'),/dist\/sw-update-test\.js: known PWA test fixture/);
  assert.match(result.errors.join('\n'),/dist\/sw-update-delayed\.js: known PWA test fixture/);
  assert.match(result.errors.join('\n'),/dist\/sw-update-failed\.js: known PWA test fixture/);
});

test('rejects internally inconsistent PCM metadata even when RIFF chunks exist', async t => {
  const {root,put} = await fixture(t);
  const bytes = wav();
  bytes.writeUInt32LE(1, 28); // byte rate contradicts sample rate and frame size
  await put('public/assets/expansion/test.wav',bytes);
  const result = await verifyAssets({root});
  assert.match(result.errors.join('\n'),/PCM byte rate is inconsistent/);
});
