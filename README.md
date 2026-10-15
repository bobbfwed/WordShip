# WordShip

A family arcade learning game built with TypeScript, Phaser 4.2.1, React, and Vite. Milestones 2 and 3 are implemented; Milestone 4 is in progress. The October 11 requirements revision adds multiple child profiles, parent session reports and scoped progress controls, separate Adventure Star and Salvage reward tracks, and a standalone visual ship builder. Existing assembled-ship art can support some builder previews, but new or adapted part thumbnails will be needed wherever current art does not show a hull, wing, weapon pattern or other part clearly. **Milestone 5** covers PWA/release verification. Sounds requires actual parent-reviewed phoneme recordings; none are bundled. See [the game design](Wordship_Game_Design.md) and [implementation status](IMPLEMENTATION_STATUS.md).

The [cloud sync addendum](Wordship_Cloud_Sync_Google_SignIn_Addendum.md) now authorizes optional parent Google sign-in and Firebase synchronization. Production builds include PWA caching and hangar-only updates. Local play needs no Firebase configuration. See [Firebase setup](docs/FIREBASE_SETUP.md), [save/sync interactions](docs/SYNC_BEHAVIOR.md), and the [verification report](docs/SYNC_TEST_REPORT.md) for configuration, test evidence and remaining release gates.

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
4. Return to the hangar and choose **Play mission**, then **Words** and Start. Every enabled word needs usable approved audio; the game lists missing approvals. New pasted words need the same review, without code changes.

Choose **Math** to play visible addition/subtraction equations with four unique answer choices, without requiring a voice. Parent settings select 0–10 (default) or 0–5 and either operation. All operands, results and choices stay bounded; zero is included. **Counting visuals** starts enabled: blue circles and green diamonds show addition; crossed-out red shapes show subtraction. These aids count as guided practice. Parents can turn them off for independent mental arithmetic. Help displays the correct result and an accurate ten-frame. Ordered facts such as 3+4, 4+3 and 7−4 have separate histories.

For **Sounds**, open Reviewed letter sounds in the parent area, upload a real phoneme clip under 5 MB, confirm all valid letters, preview, then approve. Proposed /m/, /s/, /t/, /p/, short a and short u begin disabled. Review stop consonants for an added vowel and vowels against the family's instruction/dialect. A selected device voice can speak neutral instructions but never replaces a phoneme clip. Mapping edits and replacement clips need renewed approval. New sound targets receive modeled teaching before independent questions; alternative valid letters for the same sound never appear as incorrect decoys. A single available sound remains teaching-only.

For **Spelling**, enable **Spelling** under **Mission subjects**, add a question block, choose **Spelling** as its subject, set its question count and position, then **Save parent settings**. Choose **Mixed** to include it in the same mission as word recognition/math/sounds, or **Spelling** for just those blocks. Spelling starts disabled so existing missions retain their composition. It uses the same active word list and pronunciation approvals; one-word spelling works too. Recorded spelling plays the word itself without the recognition-only “Find” cue.

Listen, then type the word one character at a time. Only correct letters appear in the input and letter slots; an incorrect letter plays a soft error tone and leaves the correct prefix intact. Uppercase is accepted, Backspace undoes the last correct character, and supported apostrophes/hyphens can be typed. Held keys and pasted words cannot complete an answer. **The first letter has 25 seconds**, starting after the prompt finishes. Each letter or punctuation press, correct or incorrect, resets the next-letter timer to **15 seconds**. Backspace and held-key repeats do not reset it. Replay, Help, saving, backgrounding and pauses stop this timer. At expiry, input stops and **Try this word again** keeps the letters and starts another timed attempt on the same word. No star is earned for a partial word or elapsed time.

Completing the word saves **one Adventure Star** and starts a drone battle with **two extra seconds** to transition back to flying. Mistakes and timeouts cost no shields; subsequent completion is recorded as supported practice. Replay alone preserves independent evidence; Help displays the word and records a modeled completion when the player types it. Spelling outcomes, wrong letters and timeouts appear separately in parent subject/session reports and cannot advance recognition review readiness. During spelling, `R`, WASD and Shift are typing keys; use the Replay button or **Alt+R**, and **Esc** to pause. Physical keyboard entry is the initial interaction; falling letters remain a future option.

Missions finish after a selected number of questions, with no overall time limit; spelling has its own generous per-word timer. Under **Mission subjects**, parents set question counts, add/remove blocks and move them earlier/later, then save parent settings. The initial composition is six Words, two Sounds and four Math questions; single-subject modes use only their matching blocks. Preflight shows the order and an approximate duration, including spelling budgets when selected. Incorrect choices retry the same question; teaching and guided completions count toward the total. Disabled subjects are skipped; missing content requires an explicit choice to continue with available subjects. An empty configuration prevents launch. Legacy timer fields remain in older saves but no longer end missions.

Use WASD, arrow keys, or relative touch drag to steer. Hold the ship in a pod for 200 ms to collect it. New words are taught alone, then return with two choices, three after one independent success and four after two. Four choices appear across four columns, staggered between two heights; each pod fits its label, with long labels wrapping on narrow screens. Distractors come from already-taught words, so sparse lists can show fewer choices. Later questions keep the target out of the banner. Replay (`R`) repeats audio; Help models the answer and records assistance. Pause (`Esc`) and Finish now are always available. A saved Adventure Star flies from collection to the HUD counter. A full power meter queues a burst during a question; Power, Shift, or right-click activates it during combat. Drones enter from above the screen.

Use a portrait phone or a sufficiently tall window. If the available playfield cannot keep the words legible and separate, the mission pauses and asks for more room; enlarging it resumes without a penalty.

Each completed learning question earns one permanent Adventure Star, restores one shield (up to three), and adds one temporary power charge. Wrong choices cost at most one shield per question; a rescue restores shields instead of ending the game. Mission lasers fire only during the short battle after word collection. Shooting drones during missions produces effects only. Between missions, a separate Salvage Run automatically fires the equipped weapon and awards Salvage when its shots hit alien ships; Salvage unlocks cosmetic ship parts. Failed awards pause the run for saving and can be retried without duplication. After answer capture, labels disappear and the drones become combat targets.

The HUD shows completed/total questions. Completing the final question leads to a short combat phase and then results. You can take longer than the preflight estimate, pause or finish early while keeping earned stars. Results do not start another mission automatically.

The optional untimed flight check and original sound check remain available for testing controls and device audio. Profiles keep their own words, audio, learning history, ship collection, and session reports. Parents can review menu, learning-mission and Salvage Run time, missions played, new words, reinforcements and right/wrong attempts, then reset selected progress or adjust collection totals per profile. These records stay local in this browser. The seven starter words import once, with introduction dates assigned on first load.

Your hangar and results show separate Adventure Star and Salvage tracks: **5 Twin cannon → 15 Ice Ring → 25 Shield bubble → 40 Prism beam → 60 Slow field → 80 Magma Station → 110 Pickup magnet**. Salvage unlocks cosmetic hulls, wings, paint, exhaust and decals. Results reveal each crossed threshold, including guided practice in every subject. Existing saves retain previously earned parts, including Magma unlocked at the former 60-star threshold. Lowering collection totals preserves earned parts; use the matching collection reset to clear ownership.

Session reports count each word's first modeled introduction once and show familiar-word practice separately, with independent, assisted, modeled and wrong attempts. They include early-exit missions, foreground menu/mission/Salvage time, and active mission time excluding pauses. Profile changes, history resets and backup restores start a fresh play session. History resets preserve collection totals and outfit; word-collection resets restore starter words and retain sound content and profile images. Learning missions and Salvage Runs block destructive parent operations in another tab.

Under **Child profiles and progress → Profile image**, choose from six pixel-style shapes, eight colors and letters A–Z, or upload a custom image. Custom files must be static **PNG, 128 × 128 pixels, up to 128 KB**, with 8-bit RGB/RGBA color and no interlacing; transparency is allowed. Preview and save the image for the selected child. Images appear in the parent area and hangar, persist locally, and travel in that profile’s full ZIP backup. Old profiles get a default badge; progress resets preserve the image.

Choose a **Burst ability** in Build your ship: Nova clears drones, Shield absorbs ordinary combat damage, Slow reduces world/pod approach equally, or Magnet attracts decorative scrap. Powers cost three charges and requests during questions queue until the next combat burst. Effects last six active seconds; paused/Help time does not consume them. Shield never suppresses incorrect-choice evidence or its shield cost. Scrap gives no stars, charge or learning credit. Magma uses furnace scenery and moving combat gates with a one-second warning; gates and beams disappear before unresolved questions. All hulls keep the same hitbox and steering.

Open **Build your ship** from the hangar to visit its own page. The equipped ship sits in the center of its upgrades, with image previews for ship variations and locked items labeled with the required currency. Choices save automatically. Existing assembled ship variations and original SVG terrain/ability art supply the previews; weapon and trail effects demonstrate the equipped pattern continuously and stop animating under reduced effects. No new raster assets are required. The assembled ship appears in the hangar, flight check, mission and results. Missions keep the launch outfit; earned parts become available on returning home. Hulls share movement and hitboxes. Starfield has travelling stars; Ice Ring scrolls ice floes/cracks; Magma scrolls lava channels and rock. Ice drones curve gently; terrain keeps ordinary steering and answer lanes.

Unlock availability derives from committed lifetime stars; the optional outfit is stored with inventory in one transaction, preserving concurrent reward grants. Old saves keep their five-star gold trail until an outfit is chosen, and outfits without a burst ability default to Nova. Schema 4 adds sound metadata without resetting existing equipment or rewards.

In the parent area, **Backups and manual transfer** exports a **word-list JSON** or **full backup ZIP**. JSON previews new words and conflicts, then merges with an explicit choice to keep existing dates/priorities/active settings or use those in the file. Existing IDs, creation dates, evidence, ship, and approvals are retained. Uploaded recordings travel only in full ZIP; newly imported device-voice words require pronunciation review.

Full ZIP previews the pilot image, word/event/star counts and uploaded recordings. Export the selected profile’s current full save first if you want to keep it, then check **Replace the selected profile with this backup** to enable replacement. Restore validates versions, bounded sizes, paths, checksums, media types, references, assistance semantics and profile image format before any database write. Guest profiles replace atomically; a failed write leaves the old save intact, and other child profiles remain saved. A mission running in another tab blocks transfers. Cloud-linked saves preserve immutable reward identity when importing. Google connection is configured separately in **Parent area → Cloud Sync**. Voice availability and mobile download/file-picker behavior need device testing.

The archive uses pinned [fflate ZIP support](https://github.com/101arrowz/fflate/blob/master/README.md), with stored (uncompressed) entries for predictable import memory. Import accepts unmodified WordShip archives, not arbitrary ZIPs or repacked/compressed files. Limits are 5 MB for word-list JSON, 100 MB total for full ZIP, and 5 MB per recording. Built-in narration files are referenced by version/hash; user-uploaded bytes are included and checked. The parent word details also show the most frequent wrong choices among the last 30 eligible first picks and per-prompt replay totals. Guided retries, duplicates, and unanswered prompts do not become new first-pick confusions.

**Device voice** in the hangar saves as soon as you choose it and applies throughout the game: page titles, hovered/focused labels, word instructions, corrections, Help, and confirmations. A selected voice takes priority over saved word recordings. Previously reviewed words keep their approval when you switch voices; new words still need review. Selecting **Use approved recordings for words** restores recorded mission audio; page reading then uses an available local English voice. A selected remote voice needs consent for all speech, and an unavailable voice must be replaced on that device.

Child-facing screens have **Page speech: On/Off** and **Hear title**. Titles read on arrival; labels read after a short hover or focus delay. The Parent area and its entry button stay silent; explicit pronunciation previews remain available. Answer pods never read on hover or focus, including through the canvas in free steering. The page toggle controls menu reading while required word prompts remain audible. Reading waits for prompts and previews, and pauses mission movement while speaking. Touch dragging does not trigger hover reading.

New-word teaching, **Help**, corrections, and **Replay** now use **75% speech speed**. Ordinary independent prompts, automatic confirmations, and page reading keep normal speed. Replay only repeats audio; Help shows/highlights the answer, pauses active time, and records assistance. During teaching the answer is already shown, so the two controls can feel alike. Device-voice Help and teaching say “Let's learn” before the word. Interrupted Replay resumes at the same slower speed. The rates are centralized in `default-config.json` under `audio.normalSpeechRate` and `audio.supportedSpeechRate`.

Slow recordings use the already-preflighted audio bytes with [pitch-preserving browser playback](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/preservesPitch), leaving recorded instruction cues at normal speed. They reuse approved audio and need no regenerated clips or new pronunciation approvals. Device speech uses the [utterance rate](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/rate); actual pacing can vary by voice and browser and still needs audible review.

The word scheduler combines age, parent priority, recent first-choice difficulty, and due reviews. Every fifth newly scheduled target reserves a word at least seven days old when available. Other slots introduce unpracticed words before weighted selection. Recent targets are avoided, with safe relaxation for small lists; one-word missions remain teaching-only. Retries stay on their original target and do not consume a scheduling slot.

In the parent area, each word shows **New**, **Practicing**, or **Ready for review**, its weighting factors, sample size, help/teaching counts, last practice date, and review date. Readiness requires five correct in the last six eligible first choices across three missions and two profile-local days. Reviews follow 1, 3, 7, then repeating 14-day intervals. Only an independent correct first choice on a due review in a later mission advances the interval, at most once per mission. Early practice leaves the due date unchanged; a wrong due review returns the word to practice and requires fresh readiness evidence. Help, teaching, and unanswered prompts do not advance reviews. These rules guide practice frequency; they are not a mastery assessment.

Review state is reconstructed from saved word events. Schema 6 preserves the earlier profile-scoped data and adds the sync ledger/outbox/metadata. Guest ZIP v4 includes spelling, profile images, subject settings, sound clips, history and both reward tracks. Connected-child ZIP v5 also preserves original immutable cloud records for safe restore; ZIP v1–v4 remain accepted. Re-pasting or editing age/priority retains history and review dates. Local calendar dates determine age and review boundaries, including daylight-saving changes.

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

Every direct package is pinned exactly. `package-lock.json` records the resolved dependency tree. Local play needs no backend or provider configuration. Optional cloud sync uses Firebase Authentication and Firestore; public web configuration and a Google web client ID are required. No private credentials, paid service, or native phone SDK is required.

## Verification commands

```powershell
npm run typecheck
npm test
npm run build
npm run test:e2e
```

`test:e2e` is the routine browser suite: it excludes voice/audio-focused tests tagged `@audio`. Its desktop/touch cases cover subject setup and math, keyboard spelling/timers/retries, profiles/images/resets, parent content/persistence, backups, review/Help evidence, answer integrity, concurrent missions, layout, controls, timing, separate reward tracks, Salvage retries, customization, queued powers and cloud account isolation. Some workflows still play short audio; routine verification is not completely silent and is not a full audio check.

Run voice/audio checks when changing narration, speech speed, playback, pronunciation assets, voice consent, or audio interruption/ownership:

```powershell
npm run test:e2e:audio
```

When a full regression is explicitly requested, such as before a key release:

```powershell
npm run test:e2e:full
```

Spelling audio checks cover selected-voice prompts, Replay rates, real recorded-word playback, pitch preservation, recovery and error-tone generation. `npm test` retains all inexpensive unit tests, including audio safety. Use `-- --list` after any browser command to inspect current selection without launching browsers. New tests dedicated to voice or audio should carry `@audio`; gameplay/persistence checks stay in the routine suite.

PWA checks use a separate production server and include actual worker control/offline navigation; they are excluded from the development-server browser suites:

```powershell
npm run test:e2e:pwa
npm run test:e2e:pwa:audio
npm run test:firebase
```

The Firebase command uses the emulator, never production. Install Java 21 or newer and put it on `PATH` or set `JAVA_HOME`; see [Firebase setup](docs/FIREBASE_SETUP.md). The runner also recognizes an existing workspace portable runtime and keeps emulator/config caches under ignored `.tools`. The PWA audio case checks cached recording bytes; it does not assess pronunciation or sound quality.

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
- `src/auth/`, `src/sync/`, `firebase/`: optional Google identity, immutable synchronization and private-owner authorization rules.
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

Milestones 2 and 3 are implemented; the verified phoneme-content gate remains open until actual clips are supplied and reviewed. Optional CVC blending is deferred. Milestone 4 includes profiles, parent reporting and controls, separate reward tracks and the visual builder; its pacing still needs parent review. Milestone 5 and cloud sync now have implementation and automated verification work, with live deployment and physical-device release gates documented separately. Browser storage can be cleared; failed writes require retry before closing. The canvas is not claimed to be fully screen-reader accessible. Physical phones, Safari, pronunciation, and parent/child playtesting need manual review. See [implementation status](IMPLEMENTATION_STATUS.md) for actual test evidence.
