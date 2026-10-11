# WordShip

A family arcade learning game built with TypeScript, Phaser 4.2.1, React, and Vite. The current build implements **words-only missions**, Milestone 2 word scheduling, and permanent ship customization through the Comet hull from [the game design](Wordship_Game_Design.md). Parent playtesting and physical-device review remain necessary before expanding to other subjects.

## Run locally

Install **Node.js 24 LTS, version 24.20.0 or newer in the 24.x line**. npm is included. Git, Node.js, npm, project dependencies, and the Chromium test browser were installed during initial setup on this computer. Reopen your terminal after installing Node.js so Windows picks up its PATH changes.

From this folder:

```powershell
npm ci
npm run dev
```

`npm ci` installs the exact versions in `package-lock.json`; it is useful for a fresh checkout. Dependencies are already installed on the initial development computer, so you can start with `npm run dev`. Open the Local URL printed by Vite, normally `http://localhost:5173`. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm` without changing the machine execution policy.

Before the first mission:

1. Hold **Parent area** for three seconds (mouse/touch, Space, or Enter).
2. Under Controls and sound, preview the mission cues, check that they are clear, and save parent settings. Precision controls let a tap/click command capture; otherwise steer directly.
3. Open each word, preview its recording, then approve its pronunciation. Starter files use Microsoft David Desktop and require your review. You can upload a whole-word recording instead, or choose a device voice and preview/approve new words with it. Remote voices require explicit consent.
4. Return to the hangar and choose **Play word mission**, then Start. Every enabled word needs usable approved audio; the game lists missing approvals. New pasted words need the same review, without code changes.

Use WASD, arrow keys, or relative touch drag to steer. Hold the ship in a pod for 200 ms to collect it. New words are first taught visibly; later questions speak the target and keep it out of the banner. Replay (`R`) repeats audio. Help models the answer and pauses active time. Pause (`Esc`) and Finish now are always available. A full power meter queues a burst during a question; Power, Shift, or right-click activates it during combat.

Use a portrait phone or a sufficiently tall window. If the available playfield cannot keep the words legible and separate, the mission pauses and asks for more room; enlarging it resumes without a penalty.

Each completed word earns one permanent Build Star, restores one shield (up to three), and adds one temporary power charge. Wrong choices cost at most one shield per question; a rescue restores shields instead of ending the game. Lasers fire only during the short battle after word collection. Shooting drones produces explosions and sounds; it does not award points, stars, or power. After capture, labels disappear and the drones become combat targets.

Missions default to **three minutes** of active play. A parent can select **1–5 minutes** under **Mission length**, then **Save parent settings**. The next mission uses that length, shown in the hangar and preflight. Teaching/help, pause, background, loading, and recovery time are excluded. Ending early preserves earned stars. Results do not start another mission automatically.

The optional untimed flight check and original sound check remain available for testing controls and device audio. Nicknames, words, approvals, recordings, first attempts, assisted completions, and stars are saved locally in this browser. The seven starter words import once, with introduction dates assigned on first load.

Your hangar and results show the next reward and lifetime Build Star progress. Unlocks are permanent and do not spend stars: **5** unlocks Sunrise paint and a gold engine trail; **12** the twin cannon; **20** Ice Ring; **30** swept wings and a star cockpit decal; **45** the Comet hull. Results reveal each threshold crossed in that mission, including guided practice. Mistakes, rescues, and finishing early keep every earned part.

Use **Build your ship** to try hulls, wings, trails, paint, weapons, decals, and maps. **Preview engine + weapon** shows effects before equipping; **Equip ship** commits the whole outfit locally. Locked options show their required stars. The assembled ship appears in the hangar, untimed flight check, mission, and results. A mission keeps the outfit selected at launch; newly earned parts are available on returning home. Hulls share the same movement and collection hitbox. The twin cannon fires two streams only after a word is collected. Ice Ring has pixel crystals, blue aurora/ring scenery and gently curved combat drone paths, with ordinary steering and unchanged answer lanes.

Existing saves need no schema upgrade. Unlock availability derives from committed lifetime stars; the optional outfit is stored with inventory in one transaction, preserving concurrent reward grants. Old saves keep their five-star gold trail until an outfit is chosen. Later Magma Station, Prism beam, and Titan assets remain Milestone 3 work; this builder does not advertise unfinished equipment.

In the parent area, **Backups and manual transfer** exports a **word-list JSON** or **full backup ZIP**. JSON previews new words and conflicts, then merges with an explicit choice to keep existing dates/priorities/active settings or use those in the file. Existing IDs, creation dates, evidence, ship, and approvals are retained. Uploaded recordings travel only in full ZIP; newly imported device-voice words require pronunciation review.

Full ZIP previews the pilot, word/event/star counts and uploaded recordings. Export the current full save first if you want to keep it, then check **Replace this browser’s entire save with this backup** to enable replacement. Restore validates versions, bounded sizes, paths, checksums, media types, references, assistance semantics and reward balance before any database write. All stores replace atomically; a failed write leaves the old save intact. A mission running in another tab blocks transfers. Different devices still have separate progress; this is manual transfer, not synchronization. Voice availability and mobile download/file-picker behavior need device testing.

The archive uses pinned [fflate ZIP support](https://github.com/101arrowz/fflate/blob/master/README.md), with stored (uncompressed) entries for predictable import memory. Import accepts unmodified WordShip archives, not arbitrary ZIPs or repacked/compressed files. Limits are 5 MB for word-list JSON, 100 MB total for full ZIP, and 5 MB per recording. Built-in narration files are referenced by version/hash; user-uploaded bytes are included and checked. The parent word details also show the most frequent wrong choices among the last 30 eligible first picks and per-prompt replay totals. Guided retries, duplicates, and unanswered prompts do not become new first-pick confusions.

**Device voice** in the hangar saves as soon as you choose it and applies throughout the game: page titles, hovered/focused labels, word instructions, corrections, Help, and confirmations. A selected voice takes priority over saved word recordings. Previously reviewed words keep their approval when you switch voices; new words still need review. Selecting **Use approved recordings for words** restores recorded mission audio; page reading then uses an available local English voice. A selected remote voice needs consent for all speech, and an unavailable voice must be replaced on that device.

Every screen has **Page speech: On/Off** and **Hear title**. Titles read automatically on arrival; labels and text read after a short hover or keyboard-focus delay. Each page remembers its own toggle in this browser. Some browsers require a first click on **Hear title** before allowing speech. The toggle controls page reading; game word prompts remain audible. Reading waits for required prompts and pronunciation previews, and pauses mission movement and active time while speaking. Hearing a candidate pod counts as listening help in the practice record and does not highlight which word is correct. Touch dragging does not trigger hover reading.

New-word teaching, **Help**, corrections, and **Replay** now use **75% speech speed**. Ordinary independent prompts, automatic confirmations, and page reading keep normal speed. Replay only repeats audio; Help shows/highlights the answer, pauses active time, and records assistance. During teaching the answer is already shown, so the two controls can feel alike. Device-voice Help and teaching say “Let's learn” before the word. Interrupted Replay resumes at the same slower speed. The rates are centralized in `default-config.json` under `audio.normalSpeechRate` and `audio.supportedSpeechRate`.

Slow recordings use the already-preflighted audio bytes with [pitch-preserving browser playback](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/preservesPitch), leaving recorded instruction cues at normal speed. They reuse approved audio and need no regenerated clips or new pronunciation approvals. Device speech uses the [utterance rate](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/rate); actual pacing can vary by voice and browser and still needs audible review.

The word scheduler combines age, parent priority, recent first-choice difficulty, and due reviews. Every fifth newly scheduled target reserves a word at least seven days old when available. Other slots introduce unpracticed words before weighted selection. Recent targets are avoided, with safe relaxation for small lists; one-word missions remain teaching-only. Retries stay on their original target and do not consume a scheduling slot.

In the parent area, each word shows **New**, **Practicing**, or **Ready for review**, its weighting factors, sample size, help/teaching counts, last practice date, and review date. Readiness requires five correct in the last six eligible first choices across three missions and two profile-local days. Reviews follow 1, 3, 7, then repeating 14-day intervals. Only an independent correct first choice on a due review in a later mission advances the interval, at most once per mission. Early practice leaves the due date unchanged; a wrong due review returns the word to practice and requires fresh readiness evidence. Help, teaching, and unanswered prompts do not advance reviews. These rules guide practice frequency; they are not a mastery assessment.

Review state is reconstructed from saved events, so existing schema-3 saves need no migration. Re-pasting or editing age/priority retains the event history and review date. Local calendar dates determine age and review boundaries, including daylight-saving changes.

## Installed packages

| Package | Purpose |
| --- | --- |
| Phaser 4.2.1 | Game rendering and input; engine version pinned by the design. |
| React and React DOM | Menus and accessible HTML controls. |
| idb | Typed IndexedDB access for local saves. |
| fflate 0.8.3 | Portable ZIP backups with bounded, validated entries. |
| TypeScript | Strict type checking. |
| Vite and its React plugin | Local development server and production build. |
| Vitest and fake-indexeddb | Deterministic unit tests, including saved data. |
| Playwright | Browser workflow tests. Its Chromium browser is a separate test download. |

Every direct package is pinned exactly. `package-lock.json` records the resolved dependency tree. No backend, paid API, provider key, or native phone SDK is required for this phase.

## Verification commands

```powershell
npm run typecheck
npm test
npm run build
npm run test:e2e
```

`test:e2e` is the routine browser suite: it excludes voice/audio-focused tests tagged `@audio`. It currently runs 28 desktop/touch cases covering parent content and persistence, backup downloads/merge/restore, review evidence, answer integrity, Help evidence, concurrent missions, layout, controls, timing, and saved ship progression/customization. Some mixed workflow tests still play a short recording; routine verification is not completely silent and is not a full audio check.

Run voice/audio checks when changing narration, speech speed, playback, pronunciation assets, voice consent, or audio interruption/ownership:

```powershell
npm run test:e2e:audio
```

When a full regression is explicitly requested, such as before a key release:

```powershell
npm run test:e2e:full
```

The audio suite currently has 22 cases; the full suite has all 50. No tests were removed. `npm test` retains all inexpensive unit tests, including audio safety. Use `-- --list` after any browser command to inspect its selection without launching browsers. New tests dedicated to voice or audio should carry `@audio`; gameplay/persistence checks should remain in the routine suite.

On a fresh computer, install the test browser before `test:e2e`:

```powershell
npx playwright install chromium
```

The browser tests start and stop their own local server on port 4173. They cover desktop Chromium and Chromium with Pixel 7 touch/viewport emulation. Neither is a physical-device test or an actual Safari test.

To inspect the production build:

```powershell
npm run build
npm run preview
```

For a phone on the same trusted network, `npm run dev -- --host 0.0.0.0` exposes the dev server at the printed network URL. Windows Firewall may need to allow it on your private network. The flight check works there, but scored missions require a secure context (HTTPS or localhost) for Web Locks and storage/audio APIs. A plain HTTP network address cannot launch missions; HTTPS/device release setup comes later. Opening `index.html` directly with `file://` is unsupported.

## Source and design

- `Wordship_Game_Design.md`: authoritative full specification supplied by the user.
- `CODEX_START_HERE.md`: implementation instructions and critical constraints.
- `default-config.json`: supplied engine, display, gameplay, and progression defaults.
- `starter-content.json`: seven homework words, provisional disabled phonics items, and math bounds.
- `src/app/`: React shell and styles.
- `src/game/`: Phaser word mission, optional flight check, and lifecycle bridges.
- `src/learning/`: seeded word selection, prompt/assistance rules, event records, and rewards.
- `src/parent/`: paste/edit, pronunciation approvals, settings, and practice observations.
- `src/platform/`: steering and reason-based active-time tracking.
- `src/audio/`: cancellable previews, narration/effects, device consent, and synthesized-file provenance manifests.
- `src/storage/`: versioned IndexedDB and atomic evidence/reward transactions.
- `tests/browser/`: desktop and touch browser workflows.
- `public/assets/audio/`: synthesized word samples and short mission cues.
- `public/assets/art/`: original grid-drawn pixel sprites and their provenance.
- `scripts/`: reproducible art and Windows audio generators; regenerating audio requires renewed pronunciation review.
- `references/`: supplied generated mood boards, not production assets or gameplay rules.
- `IMPLEMENTATION_STATUS.md`: actual verification and remaining work.

The initial import had mismatched filenames. File contents were preserved and moved to their matching paths. The original `WORDSHIP_DESIGN.md` contained starter JSON; the user then supplied `Wordship_Game_Design.md`, which is now the authority.

## Git workflow

Each completed development round receives a descriptive local Git commit. **The user manages pushes.** Use `git log --oneline` to review commits and `git push` when ready.

## Current limits

Mission ships, drones, and effects use original grid-drawn art, with animated exhaust and a scrolling Starfield. The optional flight check retains its simpler spike art. Audio files were synthesized locally with Microsoft David Desktop; they are not verified phonics clips or human recordings. Device speech still needs an audible real-device check. New or unreviewed words require pronunciation approval.

Age/priority/evidence weighting, introductory coverage, older-word reservations, cooldowns, and review scheduling are implemented. The rest of Milestone 2 (progress rail, ship builder/unlocks, additional map/weapon, and content/full backups), phonics/math, and PWA cache remain deferred; cloud sync is outside v1. A small gold engine glow appears at five lifetime stars. Browser storage is local and can be cleared; pending failed writes require retry before closing. The canvas is not claimed to be fully screen-reader accessible. Physical phones, Safari, offline operation, and pronunciation quality still need manual review. See [implementation status](IMPLEMENTATION_STATUS.md) for actual test evidence.
