# WordShip

A family arcade learning game built with TypeScript, Phaser 4.2.1, React, and Vite. It includes question-count missions, optional keyboard spelling, multiple child profiles, parent reports, Adventure Star and Salvage reward tracks, and a standalone visual ship builder. The expanded catalog supplies 24 weapons, 14 maps, 10 Pulse abilities and 98 cosmetic unlocks with modular pixel art. **Milestone 5** covers PWA/release verification. Sounds requires actual parent-reviewed phoneme recordings; none are bundled. See [the game design](Wordship_Game_Design.md) and [implementation status](IMPLEMENTATION_STATUS.md).

The [cloud sync addendum](Wordship_Cloud_Sync_Google_SignIn_Addendum.md) now authorizes optional parent Google sign-in and Firebase synchronization. Production builds include PWA caching. Local play needs no Firebase configuration. See [Firebase setup](docs/FIREBASE_SETUP.md), [save/sync interactions](docs/SYNC_BEHAVIOR.md), and the [verification report](docs/SYNC_TEST_REPORT.md) for configuration, test evidence and remaining release gates.

The parent has deployed **https://wordship-91.web.app/**. The computer and hosted phone upload queues have both cleared after association; a newly earned live round trip still needs confirmation. The older localhost phone installation is a separate copy; follow the [current phone association and installation steps](docs/FIREBASE_SETUP.md#current-family-deployment-october-18-2026). The [reproducible pacing report](docs/PROGRESSION_PACING_REPORT.md) separates theoretical unlock intervals from playtest measurements; [the phonics checklist](docs/PHONICS_CONTENT_CHECKLIST.md) lists the recordings and review still needed for Sounds.

The [expanded catalog review](docs/EXPANDED_UNLOCK_TEST_REPORT.md) records the Luna implementation work, Sol integration corrections, exact test results and remaining pacing/device checks.

Enemy hits now show a ship impact, a shield highlight and a short damage notice. Parents can switch combat screen shake separately; reduced effects and the system motion preference suppress it. `npm run mobile:build` creates the portable production PWA archive at `dist/wordship-mobile.zip`; `npm run test:e2e:mobile` runs the isolated mobile browser checks. Physical Samsung Android checks passed for keyboard entry/recovery, touch steering, pause, backgrounding and cached offline saves. See [mobile setup](docs/MOBILE_TEST_GUIDE.md) and [actual test results and remaining iOS, installation and audio checks](docs/MOBILE_TEST_REPORT.md).

## Run locally

The last question now leads into renewed enemy waves and a larger boss. Automatic landing waits for victory and ten safe seconds to collect gold Salvage; **Finish now** remains available. Pickups pulse gold and fly to the top counter when collected, with calmer reduced effects. Ordinary post-answer battles retain their existing length.

On phones, **tap the Parent icon once, then tap the padlock below it** to set and confirm a four-digit play lock. Holding Parent for three seconds still opens the Parent area. Parent now starts with eight collapsed section headers that fit on one screen; open **Device and pilot settings** for the other lock and Android pinning controls. One section opens at a time and its header stays reachable while scrolling, so it can be collapsed without searching for the top. Draft settings stay intact when switching sections. Unlock using your code or **Forgot code?**; attempts are unlimited and the game lock expires after one hour. Android pinning is separate and requires the phone's own unpin procedure. See [the Parent menu verification](docs/PARENT_MENU_TEST_REPORT.md) and [battle/lock details](docs/BATTLE_LOCK_TEST_REPORT.md).

Install **Node.js 24 LTS, version 24.20.0 or newer in the 24.x line**. npm is included. Git, Node.js, npm, project dependencies, and the Chromium test browser were installed during initial setup on this computer. Reopen your terminal after installing Node.js so Windows picks up its PATH changes.

From this folder:

```powershell
npm ci
npm run dev
```

`npm ci` installs the exact versions in `package-lock.json`; it is useful for a fresh checkout. Dependencies are already installed on the initial development computer, so you can start with `npm run dev`. Open the Local URL printed by Vite, normally `http://localhost:5173`. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm` without changing the machine execution policy.

The child hangar fills one screen: your equipped ship sits above the large **Play** and **Build** buttons. Use **Activities** for Flight check or Salvage Run, and **Collection** to review both reward tracks. The top-right icons open page-reading controls, **App** settings, and the **Parent area**; hold Parent area for three seconds. The whole app stays in a centered portrait frame on computers, tablets and phones. Child menus fit without page scrolling; Parent content scrolls inside the frame with Back to hangar pinned above it.

Before the first mission:

1. Hold the top-right **Parent area** button for three seconds (mouse/touch, Space, or Enter). In **Device and pilot settings**, open **Device voice, sample and app settings** to choose a voice, review the saved sample, and set the pilot nickname.
2. Under Controls and sound, preview the mission cues, check that they are clear, and save parent settings. Precision controls let a tap/click command capture; otherwise steer directly.
3. Paste words and click **Add previewed words** to save and automatically hear only the new entries. Whole-word device speech is approved by default; an available local English narrator is selected when no saved narrator is available. Remote voices still require explicit consent. Each word row has **Preview**; click the word for settings or to flag a pronunciation for review. Flagged words can be previewed and approved directly on the row. Recording-only mode still requires approved recordings; Sounds approval is unchanged.
4. Check **Mission readiness on this device** in Parent for any remaining requirements, then return to the hangar and choose **Play**, **Words** and **Start mission**. Every active, unpaused word needs usable approved audio and narration volume above zero. New pasted words use default-approved device speech, without individual approval.

Choose **Math** to play visible addition/subtraction equations with four unique answer choices, without requiring a voice. Parent settings select 0–10 (default) or 0–5 and either operation. All operands, results and choices stay bounded; zero is included. **Counting visuals** starts enabled: blue circles and green diamonds show addition; crossed-out red shapes show subtraction. These aids count as guided practice. Parents can turn them off for independent mental arithmetic. Help displays the correct result and an accurate ten-frame. Ordered facts such as 3+4, 4+3 and 7−4 have separate histories.

For **Sounds**, open Reviewed letter sounds in the parent area, upload a real phoneme clip under 5 MB, confirm all valid letters, preview, then approve. Proposed /m/, /s/, /t/, /p/, short a and short u begin disabled. Review stop consonants for an added vowel and vowels against the family's instruction/dialect. A selected device voice can speak neutral instructions but never replaces a phoneme clip. Mapping edits and replacement clips need renewed approval. New sound targets receive modeled teaching before independent questions; alternative valid letters for the same sound never appear as incorrect decoys. A single available sound remains teaching-only.

For **Spelling**, enable **Spelling** under **Mission subjects**, add a question block, choose **Spelling** as its subject, set its question count and position, then **Save parent settings**. Choose **Mixed** to include it in the same mission as word recognition/math/sounds, or **Spelling** for just those blocks. Spelling starts disabled so existing missions retain their composition. It uses the same active word list and default approval policy; one-word spelling works too. Recorded spelling plays the word itself without the recognition-only “Find” cue.

After **Play → Mixed**, use the visible **Include Words**, **Include Sounds**, **Include Math**, and **Include Spelling** checkboxes to choose multiple subjects for this mission. Question counts and order follow the parent's configured blocks; unavailable content still needs review before launch. **All** restores the configured selection, and the subject tiles still launch one subject. During flight, keep dragging through a correct collection: steering resumes after the brief answer feedback without lifting your finger. A new touch during feedback also works when combat starts.

Listen, then type the word one character at a time. Only correct letters appear in the input and letter slots; an incorrect letter plays a soft error tone and leaves the correct prefix intact. Uppercase is accepted, Backspace undoes the last correct character, and supported apostrophes/hyphens can be typed. Held keys and pasted words cannot complete an answer. **The first letter has 25 seconds**, starting after the prompt finishes. Each letter or punctuation press, correct or incorrect, resets the next-letter timer to **15 seconds**. Backspace and held-key repeats do not reset it. Replay, Help, saving, backgrounding and pauses stop this timer. At expiry, input stops and **Try this word again** keeps the letters and starts another timed attempt on the same word. No star is earned for a partial word or elapsed time.

Completing the word saves **one Adventure Star** and starts a drone battle with **two extra seconds** to transition back to flying. Mistakes and timeouts cost no shields; subsequent completion is recorded as supported practice. Replay alone preserves independent evidence; Help displays the word and records a modeled completion when the player types it. Spelling outcomes, wrong letters and timeouts appear separately in parent subject/session reports and cannot advance recognition review readiness. During spelling, `R`, WASD and Shift are typing keys; use the Replay button or **Alt+R**, and **Esc** to pause. Tap the spelling input to request a mobile keyboard. The app accepts individual typed characters, incremental keyboard composition and Backspace, and rejects bulk insertion, paste and replacement suggestions. Samsung HoneyBoard entry, wrong-letter recovery and native Backspace passed on Android hardware; other system keyboards remain unverified. Falling letters remain a future option.

Missions finish after a selected number of questions, with no overall time limit; spelling has its own generous per-word timer. Under **Mission subjects**, parents set question counts, add/remove blocks and move them earlier/later, then save parent settings. The initial composition is six Words, two Sounds and four Math questions; single-subject modes use only their matching blocks. Preflight shows the order and an approximate duration, including spelling budgets when selected. Incorrect choices retry the same question; teaching and guided completions count toward the total. Disabled subjects are skipped; missing content requires an explicit choice to continue with available subjects. An empty configuration prevents launch. Legacy timer fields remain in older saves but no longer end missions.

Use WASD, arrow keys, or relative touch drag to steer. Hold the ship in a pod for 200 ms to collect it. New words are taught alone, then return with two choices, three after one independent success and four after two. Four choices appear across four columns, staggered between two heights; each pod fits its label, with long labels wrapping on narrow screens. Distractors come from already-taught words, so sparse lists can show fewer choices. Later questions keep the target out of the banner. Replay (`R`) repeats audio; Help models the answer and records assistance. Pause (`Esc`) and Finish now are always available. A saved Adventure Star flies from collection to the HUD counter. A full power meter queues a burst during a question; Power, Shift, or right-click activates it during combat. Drones enter from above the screen.

Use a portrait phone or a sufficiently tall window. If the available playfield cannot keep the words legible and separate, the mission pauses and asks for more room; enlarging it resumes without a penalty.

Each completed learning question earns one permanent Adventure Star, restores one shield (up to three), and adds one temporary power charge. Wrong choices cost at most one shield per question; a rescue restores shields instead of ending the game. Mission lasers fire only during the short battle after word collection. Shooting drones during missions produces effects only. Between missions, a separate Salvage Run automatically fires the equipped weapon and awards Salvage when its shots destroy alien ships; Salvage unlocks cosmetic ship parts. Failed awards pause the run for saving and can be retried without duplication. After answer capture, labels disappear and the drones become combat targets.

The HUD shows completed/total questions. Completing the final question leads to a short combat phase and then results. You can take longer than the preflight estimate, pause or finish early while keeping earned stars. Results do not start another mission automatically.

Post-answer battles start at **four seconds** and gain one second per completed mission in the current play session, up to **nine seconds** after five missions. Spelling keeps its two-second transition bonus (**six to eleven seconds**). Every tier gained one second in the October 18 pacing update. Pauses stop the combat clock; New play session resets its temporary progression.

The optional untimed flight check and Salvage Run are under **Activities**. Profiles keep their own words, audio, learning history, ship collection, and session reports. Parents can review menu, learning-mission and Salvage Run time, missions played, new words, reinforcements and right/wrong attempts, then reset selected progress or adjust collection totals per profile. These records stay local in this browser. The seven starter words import once, with introduction dates assigned on first load.

Your hangar and results show separate next-reward tracks. Adventure Stars unlock the pack's ordered 45 weapons/maps/Pulse rewards; Salvage unlocks 98 hulls, wings, palettes, trails, canopies and nozzles. Nine starter items are always available. The first seven thresholds retain their existing amounts; configurable increasing gaps extend both queues. The parent-approved goal is roughly one unlock per 3-4 minutes of effective play, with no reward for elapsed time and no guaranteed timing. Results reveal crossed milestones, including guided learning completions. Existing saves retain old equipment through aliases and legacy extras. Lowering collection totals preserves earned parts; use the matching collection reset to clear ownership. See [migration and tuning](docs/EXPANDED_UNLOCK_MIGRATION.md).

Later Star gaps now grow from 12 to 15; Salvage costs are unchanged. In the Parent area, **Practice pace** shows historical completion categories, active mission time, and an estimate for the next unowned Star reward. It excludes unfinished or untimed missions from the rate and does not measure Salvage kill rates. Android/browser Back returns menus to hangar and pauses active play; explicit Home/Finish controls still exit intentionally. Reloads return to hangar. See [the pacing/navigation and physical-phone checks](docs/PACING_NAVIGATION_TEST_REPORT.md).

Session reports count each word's first modeled introduction once and show familiar-word practice separately, with independent, assisted, modeled and wrong attempts. They include early-exit missions, foreground menu/mission/Salvage time, and active mission time excluding pauses. Profile changes, history resets and backup restores start a fresh play session. History resets preserve collection totals and outfit; word-collection resets restore starter words and retain sound content and profile images. Learning missions and Salvage Runs block destructive parent operations in another tab.

Under **Child profiles and progress → Profile image**, choose from six pixel-style shapes, eight colors and letters A–Z, or upload a custom image. Custom files must be static **PNG, 128 × 128 pixels, up to 128 KB**, with 8-bit RGB/RGBA color and no interlacing; transparency is allowed. Preview and save the image for the selected child. Images appear in the parent area and hangar, persist locally, and travel in that profile’s full ZIP backup. Old profiles get a default badge; progress resets preserve the image.

Choose a **Pulse** in Build your ship: Nova Burst, Shock Ring, Frost Time, Chain Thunder, Comet Rain, Gravity Well, Prism Blossom, Twin Guardian, Solar Wall or Chrono Echo. Powers cost three charges and requests during questions queue until combat. Legacy Shield, Slow and Magnet remain usable for pilots who already earned them. Combat effects stop before a new question; paused/Help time does not consume their animation budget. No ability can alter answers or earn learning credit. Maps use three real parallax textures and their own combat formations; hazards are confined to resolved-answer battles. All hulls keep the same hitbox and steering.

Open **Build** from the hangar. The builder shows one of 11 icon-led component categories at a time, including locked previews and required currency. Swipe the horizontal carousel or use keyboard navigation to browse parts; categories show unlocked/total counts. Choices save immediately with retry on failure. Assemble hull, wings, canopy and nozzle on a shared pixel grid; mix primary and accent colors independently from owned palettes. Weapon and Pulse previews use decorative targets and the combat controller, with explicit audio previews. Supplied PNGs and generated combat WAVs are bundled for offline caching. Reduced effects preserves recognizable shapes with calmer motion. The selected ship appears in the hangar, flight check and missions. Missions keep the launch outfit; earned parts become available on returning home. Hulls share movement and hitboxes; terrain keeps ordinary steering and answer lanes.

Unlock availability derives from committed totals in each reward track; the optional outfit is stored with inventory in one transaction, preserving concurrent reward grants. Old saves retain earned parts and compatible outfit aliases. Inventory progression version 5 adds the catalog without changing database schema 6 or guest/cloud ZIP versions.

In the parent area, **Backups and manual transfer** exports a **word-list JSON** or **full backup ZIP**. JSON previews new words and conflicts, then merges with an explicit choice to keep existing dates/priorities/active settings or use those in the file. Existing IDs, creation dates, evidence, ship, and approvals are retained. Uploaded recordings travel only in full ZIP; newly imported device-voice words are approved by default. Explicit device review flags remain local; full ZIP backups preserve them.

Full ZIP previews the pilot image, word/event/star counts and uploaded recordings. Export the selected profile’s current full save first if you want to keep it, then check **Replace the selected profile with this backup** to enable replacement. Restore validates versions, bounded sizes, paths, checksums, media types, references, assistance semantics and profile image format before any database write. Guest profiles replace atomically; a failed write leaves the old save intact, and other child profiles remain saved. A mission running in another tab blocks transfers. Cloud-linked saves preserve immutable reward identity when importing. Google connection is configured separately in **Parent area → Cloud Sync**. Voice availability and mobile download/file-picker behavior need device testing.

The archive uses pinned [fflate ZIP support](https://github.com/101arrowz/fflate/blob/master/README.md), with stored (uncompressed) entries for predictable import memory. Import accepts unmodified WordShip archives, not arbitrary ZIPs or repacked/compressed files. Limits are 5 MB for word-list JSON, 100 MB total for full ZIP, and 5 MB per recording. Built-in narration files are referenced by version/hash; user-uploaded bytes are included and checked. The parent word details also show the most frequent wrong choices among the last 30 eligible first picks and per-prompt replay totals. Guided retries, duplicates, and unanswered prompts do not become new first-pick confusions.

Open the top-right gear, then **App**, to see installation status and **Check for updates**. When an update is ready, choose **Apply update** while idle. **Device voice** is under **Parent area → Device and pilot settings**. It saves as soon as you choose it and applies throughout the game: page titles, hovered/focused labels, word instructions, corrections, Help, and confirmations. A selected voice takes priority over saved word recordings. Previously reviewed words keep their approval when you switch voices; new words are approved by default unless explicitly flagged for review. Selecting **Use approved recordings for words** restores recorded mission audio; page reading then uses an available local English voice. A selected remote voice needs consent for all speech, and an unavailable voice must be replaced on that device.

Child-facing screens put compact speaker and replay icons in the top-right toolbar; their accessible names are **Page speech: On/Off** and **Hear title**. Titles read on arrival; labels read after a short hover or focus delay. The Parent area and its entry button stay silent; explicit pronunciation previews remain available. Answer pods never read on hover or focus, including through the canvas in free steering. The page toggle controls menu reading while required word prompts remain audible. Reading waits for prompts and previews, and pauses mission movement while speaking. Touch dragging does not trigger hover reading.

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
npm run test:assets
npm run verify:assets
```

`mobile:build` also verifies production artwork/audio bytes and service-worker precache coverage before creating the ZIP. Use `npm run verify:assets -- --dist` to check an existing production build. See [asset verification](docs/ASSET_VERIFICATION.md) and the [save/update resilience report](docs/LOCAL_RESILIENCE_TEST_REPORT.md). A failed startup save load shows **Try again** and keeps gameplay and parent editing unavailable until the save opens; App settings remain accessible for updating.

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

The agent deploys each completed, tested app round to Firebase project `wordship-91` automatically, using the explicit project ID. Hosting deployments are separate from Git pushes. Rules/indexes are included when the round changes them and their checks pass.

## Current limits

Mission ships, drones, and effects use original grid-drawn art, with animated exhaust and a scrolling Starfield. The optional flight check retains its simpler spike art. Audio files were synthesized locally with Microsoft David Desktop; they are not verified phonics clips or human recordings. Device speech still needs an audible real-device check. Whole-word device speech is approved by default; explicitly flagged pronunciations need review.

Milestones 2 and 3 are implemented; the verified phoneme-content gate remains open until actual clips are supplied and reviewed. Optional CVC blending is deferred. Milestone 4 includes profiles, parent reporting and controls, separate reward tracks and the visual builder; its pacing still needs parent review. Milestone 5 and cloud sync now have implementation and automated verification work, with live deployment and physical-device release gates documented separately. Browser storage can be cleared; failed writes require retry before closing. The canvas is not claimed to be fully screen-reader accessible. Physical phones, Safari, pronunciation, and parent/child playtesting need manual review. See [implementation status](IMPLEMENTATION_STATUS.md) for actual test evidence.

Parent session reports show compact date, time and length rows. Open a row to see its timing and practice evidence.

## License

Copyright 2026 Brandon Nimon. WordShip is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md), in every version and every commit of this repository. Anyone may play it, change it, share it and build on it for any noncommercial purpose. Only the copyright holder may sell it or use it commercially. Anyone who passes on any part of it must include the license and its "Required Notice" line, which credits the original author.
