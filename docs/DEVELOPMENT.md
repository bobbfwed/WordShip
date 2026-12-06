# WordShip development guide

This is the guide for working on WordShip's code. For what the game is and how to play it, see the [README](../README.md). For the full gameplay rules and parent controls, see the [parent guide](PARENT_GUIDE.md).

WordShip is built with TypeScript, Phaser 4.2.1, React and Vite. Saves are kept locally in IndexedDB; optional cloud sync uses Firebase Authentication and Firestore.

## Key documents

- [Game design](../Wordship_Game_Design.md): the authoritative full specification.
- [Cloud sync addendum](../Wordship_Cloud_Sync_Google_SignIn_Addendum.md): optional parent Google sign-in and Firebase synchronization.
- [Start here](../CODEX_START_HERE.md): implementation instructions and critical constraints for coding agents.
- [Agent instructions](../AGENTS.md): commit, deployment and test rules for every development round.
- [Implementation status](../IMPLEMENTATION_STATUS.md): actual verification results and remaining work.
- [Firebase setup](FIREBASE_SETUP.md), [save/sync interactions](SYNC_BEHAVIOR.md) and the [sync verification report](SYNC_TEST_REPORT.md).
- [Mobile setup](MOBILE_TEST_GUIDE.md) and [mobile test results](MOBILE_TEST_REPORT.md).
- [Progression pacing report](PROGRESSION_PACING_REPORT.md), [unlock migration and tuning](EXPANDED_UNLOCK_MIGRATION.md) and the [expanded catalog review](EXPANDED_UNLOCK_TEST_REPORT.md).
- [Phonics content checklist](PHONICS_CONTENT_CHECKLIST.md): the recordings and review still needed for Sounds.
- [Asset verification](ASSET_VERIFICATION.md) and the [save/update resilience report](LOCAL_RESILIENCE_TEST_REPORT.md).

## Run locally

Install **Node.js 24 LTS, version 24.20.0 or newer in the 24.x line**. npm is included. Reopen your terminal after installing Node.js so Windows picks up its PATH changes.

From the repository folder:

```powershell
npm ci
npm run dev
```

`npm ci` installs the exact versions in `package-lock.json`. Open the Local URL printed by Vite, normally `http://localhost:5173`. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm` without changing the machine execution policy.

Local play needs no Firebase configuration. To use cloud sync locally, copy `.env.example` to `.env.local` and fill in the public web configuration; see [Firebase setup](FIREBASE_SETUP.md).

For a phone on the same trusted network, `npm run dev -- --host 0.0.0.0` exposes the dev server at the printed network URL. Windows Firewall may need to allow it on your private network. The flight check works there, but scored missions require a secure context (HTTPS or localhost) for Web Locks and storage/audio APIs, so a plain HTTP network address cannot launch missions. Opening `index.html` directly with `file://` is unsupported.

## Installed packages

| Package | Purpose |
| --- | --- |
| Phaser 4.2.1 | Game rendering and input; engine version pinned by the design. |
| React and React DOM | Menus and accessible HTML controls. |
| idb | Typed IndexedDB access for local saves. |
| fflate 0.8.3 | Portable ZIP backups with bounded, validated entries. |
| Firebase 13.0.0 | Optional parent Google authentication and private Firestore transport. |
| TypeScript | Strict type checking. |
| Vite and its React plugin | Local development server and production build. |
| Vitest and fake-indexeddb | Deterministic unit tests, including saved data. |
| Playwright | Browser workflow tests. Its Chromium browser is a separate test download. |

Every direct package is pinned exactly. `package-lock.json` records the resolved dependency tree. Optional cloud sync needs a public Firebase web configuration and a Google web client ID; no private credentials, paid service or native phone SDK is required.

## Verification commands

```powershell
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run test:assets
npm run verify:assets
```

On a fresh computer, install the test browser before `test:e2e`:

```powershell
npx playwright install chromium
```

`test:e2e` is the routine browser suite. It excludes voice/audio-focused tests tagged `@audio`. Its desktop and touch cases cover subject setup and math, keyboard spelling, profiles, parent content, backups, review evidence, answer integrity, layout, controls, timing, reward tracks, customization and cloud account isolation. Some workflows still play short audio, so routine verification is not a full audio check.

The browser tests start and stop their own local server on port 4173. They cover desktop Chromium and Chromium with Pixel 7 touch/viewport emulation. Neither is a physical-device test or an actual Safari test.

Run voice/audio checks when changing narration, speech speed, playback, pronunciation assets, voice consent, or audio interruption/ownership:

```powershell
npm run test:e2e:audio
```

When a full regression is explicitly requested, such as before a key release:

```powershell
npm run test:e2e:full
```

`npm test` keeps all inexpensive unit tests, including audio safety. Add `-- --list` after any browser command to see which tests it selects without launching browsers. New tests dedicated to voice or audio should carry `@audio`; gameplay and persistence checks stay in the routine suite.

PWA checks use a separate production server and include real service-worker control and offline navigation:

```powershell
npm run test:e2e:pwa
npm run test:e2e:pwa:audio
npm run test:firebase
```

The Firebase command uses the emulator, never production. It needs Java 21 or newer on `PATH` or in `JAVA_HOME`; see [Firebase setup](FIREBASE_SETUP.md). The runner also recognizes an existing workspace portable runtime and keeps emulator/config caches under the ignored `.tools` folder.

## Builds

```powershell
npm run build
npm run preview
```

`npm run mobile:build` creates the portable production PWA archive at `dist/wordship-mobile.zip` and verifies production artwork/audio bytes and service-worker precache coverage first. `npm run test:e2e:mobile` runs the isolated mobile browser checks. Use `npm run verify:assets -- --dist` to check an existing production build.

## Deployment and Git workflow

The live app is Firebase Hosting project `wordship-91`, at https://wordship-91.web.app/. Each completed and tested app round is deployed with the explicit project ID; Firestore rules and indexes are included when they change and pass their checks. Hosting deployments are separate from Git pushes.

Each completed development round gets a descriptive local Git commit. **The repository owner manages pushes.**

## Source layout

- `default-config.json`: engine, display, gameplay and progression defaults, including the speech rates `audio.normalSpeechRate` and `audio.supportedSpeechRate`.
- `starter-content.json`: seven starter homework words, provisional disabled phonics items and math bounds.
- `src/app/`: React shell and styles.
- `src/game/`: Phaser word mission, optional flight check and lifecycle bridges.
- `src/learning/`: seeded word selection, prompt/assistance rules, event records and rewards.
- `src/parent/`: paste/edit, pronunciation approvals, settings and practice observations.
- `src/platform/`: steering, the portrait app frame and reason-based active-time tracking.
- `src/audio/`: cancellable previews, narration/effects, device consent and synthesized-file provenance manifests.
- `src/storage/`: versioned IndexedDB and atomic evidence/reward transactions.
- `src/auth/`, `src/sync/`, `firebase/`: optional Google identity, immutable synchronization and private-owner authorization rules.
- `src/expansion/`: the expanded ship catalog, combat patterns and Pulse abilities.
- `tests/browser/`: desktop and touch browser workflows.
- `public/assets/voice/bella/`: the narrator library: 1,540 word clips and 269 sentence clips (mission cues, every math sentence), generated with Kokoro-82M (Apache-2.0), voice af_bella. `src/audio/voice-library.json` is the full manifest with review decisions; the game imports only `src/audio/voice-index.json`, which leaves out flagged clips. See [Narrator voice](#narrator-voice).
- `public/assets/audio/`: older Windows System.Speech (Microsoft David Desktop) samples, kept for saves that refer to them; the narrator library takes priority.
- `public/assets/art/`: original grid-drawn pixel sprites and their provenance.
- `scripts/`: reproducible art and Windows audio generators; regenerating audio requires renewed pronunciation review.
- `references/`: generated mood boards, not production assets or gameplay rules.
- `docs/screenshots/`: README screenshots, captured from a local build at a 9:16 phone size.

## Narrator voice

The game's speech comes from pre-generated clips, so every device hears the same voice. `src/audio/voiceLibrary.ts` looks clips up by a normalized key (case, curly apostrophes, spacing and closing punctuation ignored; the same rule as `speechKey()` in `scripts/voice/phonemes.mjs`). For a word, the game uses, in order: a parent's approved uploaded recording, the narrator library, an older bundled starter file, then the device voice. Page speech and parent previews use the library for any text it has, whole or sentence by sentence, and the device voice for the rest. The service worker does not precache the clips (about 14 MB); it keeps each clip after first use, and the app warms the clips for active words, mission cues and math in the background.

Tools live in `scripts/voice` (its own `package.json`; run `npm install` there first):

- `node generate.mjs` makes missing or changed clips and rewrites the manifest and index. `--only chip,ship` regenerates named entries; `--phonemes word…` prints pronunciations without audio; `--index` only rebuilds the index.
- `node review-server.mjs` opens a review page at http://127.0.0.1:4400 to approve, flag, or regenerate a clip from a "say it like" spelling. `--lan` also serves it to a phone on the same trusted network. A flagged clip leaves the game's index until it is fixed.
- `node harvest-ui.mjs` collects child-screen titles and labels into the `ui` group of `phrases.json`.
- `node --test` runs the pronunciation-mapping tests.

The word list is `words.json`; homograph and review fixes are in `pronunciations.json` (Kokoro phoneme symbols). Kokoro is deterministic, so regenerating unchanged text reproduces identical files. The espeak-ng phonemizer (GPL) and the MP3 encoder (LGPL) are used only at build time and are not shipped.

## Save format notes

Review state is reconstructed from saved word events. Database schema 6 keeps the earlier profile-scoped data and adds the sync ledger, outbox and metadata. Inventory progression version 5 adds the expanded catalog without changing database schema 6 or the guest/cloud ZIP versions. Guest ZIP v4 includes spelling, profile images, subject settings, sound clips, history and both reward tracks. Connected-child ZIP v5 also keeps the original immutable cloud records for safe restore; ZIP v1–v4 remain accepted.

The backup archive uses pinned [fflate](https://github.com/101arrowz/fflate/blob/master/README.md) with stored (uncompressed) entries for predictable import memory. Import accepts unmodified WordShip archives, not arbitrary or repacked ZIP files.

## Known limits

The verified phoneme content for Sounds is still missing until real clips are supplied and reviewed; optional CVC blending is deferred. Reward pacing still needs parent review. Browser storage can be cleared by the browser or the user. The game canvas is not claimed to be fully screen-reader accessible. Physical iPhones and Safari, pronunciation quality, and parent/child playtesting need manual review. See [implementation status](../IMPLEMENTATION_STATUS.md) for actual test evidence.
