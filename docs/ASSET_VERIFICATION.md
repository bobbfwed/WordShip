# Offline asset verification

Run the dependency-free integrity check from the repository root:

```sh
npm run verify:assets
```

It reads `src/expansion/asset-manifest.json` and `audio-manifest.json`, then checks the paths as the runtime uses them: expansion paths beginning with `assets/` map beneath `public/assets/expansion/` after removing that prefix. It also compares the copied public manifests with the source manifests. Bundled words and mission cues use their absolute `/assets/...` URLs relative to `public/` and are verified against their declared SHA-256 values.

The check validates file presence; duplicate expansion paths and speech/cue IDs; PNG signature, 13-byte IHDR, nonzero dimensions, alpha encoding by an alpha color type or `tRNS`, and IEND presence; WAV RIFF/WAVE container, PCM encoding, channels, sample rate, bit depth, block alignment, byte rate, data-frame alignment and declared duration; copied-manifest agreement; and speech/cue checksums. Manifest comparison ignores JSON object key order while preserving array order and values. Expansion IDs may intentionally repeat for layered map/audio assets. PNG validation inspects metadata/chunk structure only, without CRC verification or pixel decoding/rendering.

After `npm run build`, add `--dist` to verify that the production output contains byte-identical runtime assets and that the generated service worker precaches them:

```sh
npm run verify:assets -- --dist
```

`npm run mobile:build` runs the production build, this `--dist` check, then ZIP packaging. A failed check stops packaging. The current production gate passes for 264 PNGs, 34 expansion WAVs, seven word recordings and three mission cues.

The current Vite build uses the root base (`/`). The production check reads the generated worker's URL list and resolves output paths relative to `dist/`; if the app is later built under a non-root base, URL matching still uses the listed URL suffix, while files are expected in the standard Vite `dist/assets/...` locations.

Run the five fixture tests with `npm run test:assets` (`node --test scripts/verify-assets.test.mjs`). These create disposable projects under the operating system temporary directory and cover reordered JSON object keys, copied-manifest drift, wrong PNG metadata and truncated PNG, WAV format mismatch and truncation, inconsistent PCM byte rate, missing assets, SHA-256 tampering, changed production bytes, absent precache entries, and known PWA test fixture leakage into production output. See [the verification record](LOCAL_RESILIENCE_TEST_REPORT.md).

This is an integrity check, not content review. Passing does not verify pronunciation, phonetic accuracy, recording quality, successful playback on a device, or copyright/license status. Bundled recordings may still require parent review as indicated in their metadata. The tool never approves recordings or makes rights claims.
