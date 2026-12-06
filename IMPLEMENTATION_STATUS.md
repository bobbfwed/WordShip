# Implementation status

Date: December 6, 2026 (America/Los_Angeles). Authority: `Wordship_Game_Design.md` and `Wordship_Cloud_Sync_Google_SignIn_Addendum.md`.

December 6 narrator voice: all game speech now comes from one pre-generated voice, so every device sounds the same. The library (Kokoro-82M, Apache-2.0, voice af_bella) has 1,540 early-reader words, mission instructions, every math sentence within 0 to 10, and 92 child-screen titles and labels: 1,887 MP3 clips, about 14 MB. A word uses, in order: a parent's approved uploaded recording, the narrator clip, the device voice, then an older bundled David file. Page speech and parent previews use a narrator clip whenever one exists (whole, by sentence, or by comma part) and the device voice otherwise. A saved voice that this device lacks now falls back to a local voice instead of blocking play, and the mission-cue review is gone. All starter words are in the library, so a fresh install can play without any voice setup. The service worker leaves the clips out of the install precache. It keeps each clip after first use, and the app warms the clips for the active words, cues and math. Flagged clips leave the game's index. Tools live in `scripts/voice`: generation, a phone-friendly review page, and the screen-label harvest. Verification: typecheck, 294 unit tests and 5 voice-tool tests, production build, test:assets and verify:assets --dist passed. Audio browser suite: 62 passed, including 10 new narrator cases. PWA suite: 13 passed (including new offline narrator caching), plus PWA audio 1 passed. Routine browser suite: 209 passed, 7 skipped, and the same 4 combat-duration failures that predate this change. Device-voice timing tests now block narrator clips, as on an offline device, so they keep testing the device path. The owner has not yet listened through the library in the review tool, and nothing has been checked on a physical phone. Not deployed or pushed at the owner's request.

December 6 four-choice labels: four-choice answer labels may now extend past their quarter lane when every word fits on one line, staying at least 12px from the other label in their row and inside the mission field; otherwise all four keep the earlier quarter lanes. This stops short words such as "what" and "black" breaking mid-word on phone-width screens. Verification: typecheck, 290 unit tests, production build, test:assets and verify:assets --dist passed. Routine browser suite: 209 passed, 7 skipped, 4 failed; the 4 failures are the two combat-duration cases on both projects, which fail identically without this change because they still expect results right after the first battle, before the October 31 final boss. The new short-word browser case failed on the old code and passes with the fix. Not deployed or pushed at the owner's request.

October 31 Parent navigation follow-up: a mobile Parent tap reveals a padlock below it for direct PIN setup, with the existing three-second hold kept for Parent entry. Parent now opens on eight collapsed section headers in one portrait overview. Only one section opens, its header remains reachable while scrolling, and drafts/transfer state stay mounted. Switching child retains the selected section with that child's data; busy/transfer guards remain. The duplicate Device settings disclosure is removed. Sol reviewed the change and real Samsung QA passed the shortcut, PIN/unlock, no-scroll overview and retained draft. The family save checksum matched and the original child was restored. See [commands and verification](docs/PARENT_MENU_TEST_REPORT.md).

October 31 combat and lock: renewed final waves lead to a larger boss, with victory and ten safe collection seconds required for automatic landing. Ordinary bursts and explicit early finish remain. Gold pickups, proximity collection, persistent Salvage awards and counter flights now work in missions and Salvage Run. Failed saves retain IDs and block leaving until retry. Mobile Parent settings add a confirmed four-digit play lock, unlimited retries, algebra recovery, reload persistence and one-hour wall-clock expiry, with separate Android screen-pinning instructions. Sol reviewed the integration. Samsung Android 17 / Chrome 156 QA passed real-touch lock/recovery, boss defeat, pickups and automatic completion; the one-question mission took 64.99 active seconds including answering/rescue. The family save checksum matched and its original child was restored. See [verification and remaining limits](docs/BATTLE_LOCK_TEST_REPORT.md).

October 19 word workflow: whole-word device speech is approved by default, including existing words awaiting preview. Adding words saves and reads only the new entries in order, with Stop/replay and cancellation across navigation, child/voice changes and transfers. Automatic setup prefers a local US English voice; remote consent is never automatic. Each compact word row has Preview and any needed Approve controls outside its editor. Click the word to edit or flag a pronunciation locally. Recording-only/phoneme checks remain intact, and full ZIP preserves explicit review flags. Play sessions and learning missions now collapse to date/time/length summaries with evidence inside. Three Luna agents implemented the separate areas; Sol reviewed and corrected integration. See [commands, results and physical checks](docs/WORD_WORKFLOW_TEST_REPORT.md). The reviewed build is deployed to wordship-91 as of October 19; live entry assets and service worker match the production build. Future completed, tested rounds deploy automatically; pushes remain parent-managed.

October 19 phone follow-up: the actual hosted-origin copy has `index-BP9ihnuK.js`. `car` and `bat` were unreviewed words with no recordings, and this child's voice was still set to **Use approved recordings**. Saved the available local **English United States** voice through the existing Parent controls. Both previews completed, approval controls became enabled, and the parent confirmed both were clear and handled approval; the parent's `bat` approval was observed. All 22 word previews are enabled. Earning records/counts and word content were preserved; remote consent stayed off. No application code or update was needed. See [the actual phone checks](docs/AUDIO_LAYOUT_TEST_REPORT.md#october-19-actual-phone-words-car-and-bat).

## Next steps

The latest Parent menu follow-up is deployed from commit `4932363` to Firebase `wordship-91`. Live JavaScript/CSS/service worker match the tested production files. Verification passed 287 units, 99 distinct affected routine cases across completed runs, 36 audio cases and real Samsung touch checks. See [the release record](docs/PARENT_MENU_TEST_REPORT.md).

October 31 release is deployed to Firebase `wordship-91` from implementation commit `394fc31`; live JavaScript, CSS, service worker and boss SVG match the tested build. Final checks passed 287 unit tests, 76 distinct affected routine browser cases across completed runs, four audio browser cases and three mobile geometry cases. See the [complete round record](docs/BATTLE_LOCK_TEST_REPORT.md).

### Next session priorities

- [ ] Review actual pronunciation quality and interruptions on the deployed phone copy. New-word preview/approval, reload persistence, Words → Math and real keyboard geometry passed on the separate local Android QA child. Speech start/end callbacks passed, but human listening, remote/offline voice availability and real interruptions remain separate checks. See [the audio/layout verification record](docs/AUDIO_LAYOUT_TEST_REPORT.md).
- [ ] Verify both directions of live phone/computer sync, including offline/reconnect. The reconnected Samsung phone's hosted Chrome save is associated with the configured Google account; its queue reached zero with 16 words, 366 practice events, 61 Stars and 108 Salvage. A new live round trip and installed-PWA context remain unverified; see the [phone report](docs/MOBILE_TEST_REPORT.md#october-18-hosted-phone-reconnection-and-sync).
- [ ] Measure real child question throughput and Salvage kills by weapon tier. Later Star gaps now grow from 12 to 15 (first seven thresholds preserved); the new Parent Practice pace panel reports historical mission-only estimates. Validate that provisional tuning with learner play before further changes. Salvage costs and enemy durability remain unchanged pending measurements; see the [pacing report](docs/PROGRESSION_PACING_REPORT.md).
- [ ] Supply actual phoneme recordings and complete the [parent content review](docs/PHONICS_CONTENT_CHECKLIST.md). Metadata, playback fixtures and whole-word TTS cannot complete that review.
- [ ] Finish physical installation/standalone relaunch, audible/interruption/offline-voice, sustained-performance and iOS checks in the [release checklist](docs/PWA_RELEASE_CHECKLIST.md). Native Android Back now passes in the tested Chrome QA copy; installed-PWA behavior remains separate.

### Current round: word review, mission readiness and portrait frame

The parent-reported whole-word review, Mixed mission and wide-layout problems are implemented. A shared device-voice selector and **Save word voice** action now sit above the word rows in **Your words**. Saving them preserves other unsaved Parent settings. Each word owns its preview and approval is tied to the current text, recording, voice and consent; changes invalidate the preview. Uploaded approval also rejects replaced/empty recordings atomically. Mission preflight and a visible Parent readiness panel share the same content/audio checks. Child warnings stay compact and Parent entry still requires the three-second hold. Mixed keeps included subjects and parent block order; **Continue with ready subjects** remains an explicit choice. AppFrame and container styles center the whole app in a portrait frame, with Parent scrolling and its Back toolbar inside it. Sol reviewed the three Luna agents' changes and corrected the integration, including frame-relative reward-star coordinates.

Unit checks passed all 267 tests with `maxWorkers=2`; all 38 audio browser cases passed across completed runs. All 188 routine browser cases passed across completed runs. The physical Samsung QA copy applied local build `index-U4FMJEFs.js`, previewed/approved a new word with its local English voice, retained approval after reload and advanced from Words to Math by touch. Builder categories, real keyboard resizing and the pinned Parent toolbar passed. Family-save checksums matched and the original child was restored. Human listening, real interruption/offline voice behavior, installed/iOS checks and live cloud round trips remain open. See [the round's verification record](docs/AUDIO_LAYOUT_TEST_REPORT.md). Hosting still needs deployment.

### Phone UI refinements: completed October 18

Requested after the October 15 phone playtest; implemented and checked on the connected Samsung phone:

- [x] **Swipe through ship parts.** Build ship uses a native horizontal carousel with snapping and keyboard access, retaining locked previews, equipping and the single-screen layout.
- [x] **Show unlocked component counts.** Each category shows unlocked/total counts and the active category has an accessible count label. Retained legacy equipment counts only when owned.
- [x] **Align the Settings cog.** The continuous gear outline and inner circle share the same center.
- [x] **Repair the Build symbol.** A coherent wrench silhouette replaces the disconnected symbol.
- [x] **Make Parent navigation obvious.** A fixed, safe-area-aware Back to hangar toolbar appears above Cloud Sync and remains visible while scrolling. It retains the transfer-busy navigation guard.

Three Luna agents handled separate builder, icon and Parent files; Sol reviewed the integration and actual phone screenshots. See the [October 18 verification record](docs/MOBILE_TEST_REPORT.md#october-18-ship-carousel-and-parent-navigation) for commands, results and limits.

### Existing mobile release work

Status of the requested priorities, in order:

1. **Enemy-damage feedback implemented.** Enemy hits highlight shields, show a short damage notice and draw a ship-local impact ring. Optional brief shake only runs during combat; reduced effects and the system motion preference suppress it. Wrong answers, immunity and ignored cooldown hits do not trigger enemy-hit feedback.
2. **Mobile PWA build prepared and Android checked.** `npm run mobile:build` creates `dist/wordship-mobile.zip`. Touch targets, safe areas, short portrait screens and keyboard-sized viewports have implementation and emulation coverage. Samsung HoneyBoard entry, wrong-letter recovery and native Backspace also passed on hardware after composition and transient-save fixes.
3. **Continue the mobile release matrix.** Physical Samsung SM-S928U / Android 16 / Chrome 154 checks passed for touch steering, pause, backgrounding, keyboard geometry, builder overflow, hangar updates and cached offline math saves. Follow [the device guide](docs/MOBILE_TEST_GUIDE.md) for remaining iOS Safari/Home Screen, Android installation/back navigation, punctuation/other keyboards, audible quality/interruption and sustained performance checks. The completed checks and limits are recorded in [the report](docs/MOBILE_TEST_REPORT.md).

## Previous round: progression pacing and Android Back

Three Luna agents owned later-Star tuning, the parent pace report and navigation. Sol reviewed their changes, fixed report arithmetic and zero/missing-time cases, integrated parent navigation guards, retained established reload/visible-Back behavior, and added launch-cancellation coverage. No audio assets or earning rules changed.

Later Adventure Star gaps now rise from 12 to 15, with the first seven thresholds still 5, 15, 25, 40, 60, 80 and 110. The 45th reward is at 608 Stars. The 3-3.75-minute illustration assumes four successful completions per minute; it is not measured learner performance or a guaranteed reward. Existing ownership is retained. Salvage costs, enemies and combat durations remain unchanged. Parent Practice pace uses ended, timed missions; filters profiles; deduplicates prompts; distinguishes independent, assisted and modeled completions; excludes incomplete timing; and estimates the next unowned reward. It creates no new logs or cloud writes.

Browser/Android Back returns child menus to the hangar and pauses active missions/flight without discarding them. Repeated Back retains Resume/Finish; parent transfers and pending/failed Salvage saves stay guarded. Forward cannot bypass the Parent hold. Reloads retain the existing hangar behavior, and hangar Back can still leave the site. Visible Home/Finish controls retain their prior purpose.

The physical Samsung QA copy applied `index-BUvoJtn-.js` and passed native Back in Build/Collection/App, repeated Back and Resume in Flight Check/learning, visible Home, origin-unavailable cached relaunch and math saving, Parent pace rendering/gate, and hangar Back to a known blank page. Family profile/words/evidence/grants/inventory checksums matched before and after; the original family child was restored. Final verification passed 261 unit tests, 17 emulator tests, all 44 affected routine cases and 12 PWA cases across completed runs, and the strict production mobile build/asset gate (409 files, 1787-KiB ZIP). This used localhost USB preview, not a Hosting deployment or live cloud earning test. See [commands, review corrections and results](docs/PACING_NAVIGATION_TEST_REPORT.md).

## Previous round: save recovery, update downloads and asset integrity

Three Luna agents handled legacy-save tests, update checking and packaged-asset verification in separate files. Sol reviewed each result, fixed the integration, added a visible startup recovery screen, and strengthened failure/retry tests. No phone tests were attempted.

- **Save recovery:** An asynchronous database-open failure no longer stays cached forever. Failed schema upgrades roll back and report their error without an unhandled rejection. Startup offers Try again and read-only App settings, keeping gameplay and parent editing unavailable until the saved profile loads. Native Chromium checks preserve schema-3/schema-5 identities, evidence, rewards, sibling separation and recording bytes through upgrade, rollback/retry, reopen and ZIP export. Database schema and backup versions are unchanged.
- **Update downloads:** Manual checks wait for actual worker installation, distinguish download failure from success, time out after 30 seconds, and ignore late completion from canceled checks. A failed initial offline-copy registration can be retried without refreshing. Browser checks verify failed precaching leaves the previous offline copy usable and a later update succeeds.
- **Asset integrity:** `npm run verify:assets` checks declared artwork/audio metadata, copies and checksums. `mobile:build` also requires matching production bytes, precache coverage and absence of known test workers before ZIP creation. Five fixture tests exercise failures. The production gate checked 264 PNGs, 34 expansion WAVs, seven word recordings and three mission cues; it does not approve pronunciation or rights.

Final checks passed 256 unit tests, 17 emulator tests, 16 affected routine browser cases and 12 PWA cases across completed runs, five asset-verifier tests, and the strict production mobile build. The ZIP contains 409 files with entry `index-DeZMkv8Q.js`. See [the review and exact verification record](docs/LOCAL_RESILIENCE_TEST_REPORT.md). Physical installation, live phone sync, audio quality and measured pacing remain open. No push or deployment was performed.

## Previous round: work completed without the phone

Three Luna agents owned separate update, emulator-sync and pacing-analysis files. Sol reviewed every result, requested corrections, fixed the integration and maintained the setup/release notes. No ADB or phone tests were attempted.

- **Update application:** The requesting page now waits for the exact waiting worker to finish activation and become its controller before one reload. The existing worker message remains compatible with older open copies. Requests retain the play lock, defer reload while hidden, cancel on unmount and clean up listeners/deadlines. No global `clients.claim()` or automatic mission reload was added. Production browser coverage exercises a delayed activation using the actual generated worker, verifies new-shell loading and save retention, and covers foreground/cancel/other-tab mission guards.
- **Offline sync acceptance:** Real repository, SyncEngine and Firebase transport integration checks cover both reconnect orders from a common guest ZIP, independent earned grants and Salvage, parent word/settings/ship-slot edits, repeated scans, local restart and fresh third-installation recovery. Shared 100-count baselines plus one new earning on each client converge to 102 on both tracks, with original evidence and common grants deduplicated. The shared emulator database is now tested serially across files so fixture resets cannot erase another test's data.
- **Pacing analysis:** `node scripts/analyze-progression.mjs` generates all 45 Star and 98 Salvage milestones from runtime APIs, with hypothetical learning rates, combat-only throughput limits and required kill rates. Sol corrected infeasible initial rate assumptions and retained assisted-completion earning semantics. This is reproducible arithmetic, not measured learner performance or tuning.
- **Documentation/content preparation:** Current setup now records the parent's successful deployment and cleared computer upload queue, distinguishes localhost from the hosted installation, and provides phone association instructions. The phonics checklist inventories the six starter sounds, upload/preview/approval steps and outstanding asset/audio review. Historical setup limitations are identified as historical rather than current failures.

Final checks passed 254 unit tests, 17 serialized emulator tests, all eight routine production-PWA cases and the strict mobile build/typecheck. The final production ZIP contains 409 files and entry `index-BgPgb-NY.js`; test worker/shell markers are absent. Commands and intermediate corrections are recorded in `docs/SYNC_TEST_REPORT.md`. Actual physical phone/iOS/cloud continuity, audible quality and player pacing remain open. The parent manages deployment and pushes; this runtime update needs a new Hosting deployment and app update.

## Previous round: imported spelling-history compatibility

The phone ZIP merged into the computer's cloud child but stopped at 389 pending entries with `Invalid practiceEvents payload.` Read-only validation of the copied backup found nine legitimate spelling events with attempt indices 101-109. Gameplay and ZIP backups permit those retries; cloud validation incorrectly limited attempts and replays to 100. The app validator and Firestore rules now accept nonnegative safe integers for attempt, replay, spelling mistake and timeout counters. Record IDs, payloads, evidence classifications and rewards are retained without migration or another import. Ownership, create-only writes, strict field shapes and unrelated bounds remain enforced.

A Luna agent implemented the matching validators and boundary tests; Sol reviewed the integration and added an emulator regression covering guest ZIP import, retained-queue reopening, upload, duplicate retry, fresh-device download and cloud ZIP round-trip. A local in-memory import of the copied phone backup produced 752 valid cloud records, preserving all 366 practice events, 61 Adventure Stars and 108 Salvage with no rejected records or rewritten practice evidence. This was local verification, not an upload to production. Full unit checks passed 254 tests, emulator checks passed 15 tests, all four focused desktop/touch browser cases passed, and the mobile build/typecheck passed with entry `index-BMJQbIpJ.js`. See `docs/SYNC_TEST_REPORT.md` for commands and limits.

The parent deployed both Hosting and rules and subsequently reported zero pending computer uploads. Phone association, live cross-device completion and physical audio remain unverified. No backup re-import is needed for that compatibility fix.

## Previous round: cloud timing volume and honest sync status

**Stalled-request follow-up:** After the parent reported a persistent two-entry queue, a read-only public Hosting check confirmed that `index-DbR-1dWV.js` was deployed; the parent reported a single open tab. Review found unbounded waits on Firestore SDK promises. These now have per-request 30-second waiting deadlines and prompt cancellation, preserving the immutable queue for retry and accepting late writes only after subsequent server confirmation. Successful records are acknowledged individually, updating the visible pending count even when a later request fails. This reproduces and fixes indefinite waiting; the specific live request/connection failure in the parent's browser has not been inspected. Luna implemented the transport change; Sol reviewed it, added incremental acknowledgement and browser recovery coverage. See the follow-up verification record in `docs/SYNC_TEST_REPORT.md`.

Browser review also exposed discarded manual requests during a running pass. They now trigger one coalesced follow-up, preserving ordinary minute batching and error backoff. Final follow-up checks passed 252 unit tests, 13 emulator tests, all 12 affected browser cases across final runs, and the mobile build/typecheck. The new entry is `index-CMzqJoc5.js`; another Hosting deployment/app update is required for live diagnosis.

Three Luna agents implemented Parent-time exclusion, durable cloud-time batching and sync status wording in separate files. Sol reviewed the integration and tightened transaction boundaries, legacy timing projection identity and end-to-end browser coverage. The Parent area no longer adds to child session timing. Frequent child-time IndexedDB saves remain in place; cloud timing is accumulated locally and emitted as immutable one-minute batches or flushed during sync/export/reset boundaries. Remainders count as pending records. Original published records and previously earned progress remain intact; old Parent time cannot be separated retroactively.

Inbound rebuilding, export and reset flush timing within their existing transactions, avoiding lost or duplicated local seconds. Tests cover reopen durability, sibling isolation, metadata-only session closes, bootstrap, repeated flushes, ZIP round-trip, reset ordering and legacy record replay. Online backlog, deferred downloads, unavailable transport and actual offline state now have distinct labels. Parent settings continue uploading while download projections wait for the hangar. The browser test server explicitly clears Firebase configuration so local regressions cannot use the developer's live project.

The parent deployed `wordship-91` during guided setup and supplied screenshots of live Google authentication, confirmed sync timestamps and seven cloud words. These are user-reported live checks of the preceding build, not proof of a physical PC/Android round trip. This changed build has not been deployed or physically verified; no new audible/audio check was performed. Validation passed 244 unit tests, 13 Firebase emulator tests, the mobile build/typecheck, and all 150 unique routine browser cases across the final run and a focused three-case rerun. Exact commands, initial failures and final results are recorded in `docs/SYNC_TEST_REPORT.md`.

## Previous round: one extra combat second at every tier

A Luna agent updated the runtime/configuration and learning tests; Sol reviewed the changes and added browser coverage for the actual session launch path. Ordinary post-answer battles now run **4, 5, 6, 7, 8 and 9 seconds** across the existing session tiers. Spelling retains its two-second transition bonus, giving **6–11 seconds**. The default burst is four seconds, and preflight duration estimates include one more second per question. App launch now shares the configured baseline through `combatBurstDuration` instead of duplicating it in a hard-coded curve.

Session advancement/reset, answer rewards, learning clocks, ability-effect durations and the untimed Salvage Run retain their rules. Tests check all curve tiers, fallback expiry, spelling's extra time and paused combat time. The unit suite passed 231 tests in 30 files; the production mobile build and strict typecheck passed. Physical-device combat pacing and audible audio behavior have not been checked for this timing change. The mobile package is available at `dist/wordship-mobile.zip`; use gear → App to check/apply the new build while idle.

Commands run for this round:

- `npm.cmd test -- --run src/learning/mission.test.ts src/learning/subjects.test.ts src/learning/spelling.test.ts`: 66 focused tests passed (Luna).
- `npm.cmd test`: all 231 unit tests passed (Sol).
- `npm.cmd run typecheck`: passed in Luna and Sol runs; also passed within Sol's mobile build.
- `npm.cmd run mobile:build`: production build/package passed, retaining the existing nonfatal Firebase import and bundle-size warnings.
- `npm.cmd run test:e2e -- tests/browser/combat-duration.spec.ts tests/browser/damage.spec.ts tests/browser/subjects.spec.ts tests/browser/spelling.spec.ts --output=.tools/combat-plus-second-checks --max-failures=3`: 19 existing desktop regressions and the early touch timing case passed; three new timing cases hit the original 30-second test budget, leaving 19 touch regressions unrun. The virtual-clock fixture was corrected to skip render-by-render waiting and was rerun separately.
- `npm.cmd run test:e2e -- tests/browser/combat-duration.spec.ts --output=.tools/combat-duration-final --max-failures=1`: all four final desktop/touch timing cases passed in 30.2 seconds. Both the first and capped tiers remain in combat beyond their old duration, exclude paused time, then end with exactly one star for the answer.
- `npm.cmd run test:e2e -- tests/browser/damage.spec.ts tests/browser/subjects.spec.ts tests/browser/spelling.spec.ts --project=touch-chromium --output=.tools/combat-second-touch-regressions --max-failures=2`: 18 passed; one existing two-question results check still allowed only five seconds after combat began. Its bounded results wait was extended to cover the new scale and saving, then rerun below.
- `npm.cmd run test:e2e -- tests/browser/subjects.spec.ts --grep "parent rearranges" --output=.tools/combat-second-composition-final --max-failures=1`: both final desktop/touch composition cases passed in 46.9 seconds. All 42 affected browser cases passed across the completed runs after the timing-fixture updates.
- `git -c core.autocrlf=false diff --check`: passed; staged changes were also checked before committing.

Routine browser verification excludes `@audio`; it does not verify audible device output. The prior physical-phone UI results remain a separate round from this combat-pacing change.

## Previous round: ship carousel and Parent navigation

The builder carousel contains all previews in the selected category and uses native touch scrolling with snap positions. Owned parts still equip/save immediately; browsing does not equip. Category changes reveal the equipped card, locked parts retain their requirements, and preserved legacy equipment remains available without adding unreachable rewards to fresh profiles. Sol corrected the equipped-card scroll calculation, retained the legacy catalog filter, fixed keyboard focus clipping while keeping pointer targets stationary during selection, and reviewed existing preview visibility/performance handling. Settings and Build now use coherent SVG outlines. Parent navigation moved above Cloud Sync inside the silent editor, retaining its existing transfer guard.

Physical Samsung SM-S928U / Android 16 / Chrome 155 checks passed both swipe directions in every overflowing category, all 11 category counts/bounds, last-part reachability, equip/reload/reveal and Parent entry/scrolled Back. The QA child's temporary weapon choice was restored after testing, then the original family child was selected again. No save, backup, progression or cloud schema changed. Remaining work is the mobile release matrix under Next steps; physical iOS and audible audio behavior were not checked this round.

Final verification passed 229 unit tests, strict typecheck/production mobile packaging, 31 affected touch-browser regressions and 12 final desktop/touch UI checks. The earlier desktop run passed all 30 affected cases before its runner stalled between projects. Sol corrected keyboard/pointer focus interactions and the instantaneous-touch test fixture before the final checks. See the mobile report for commands, intermediate results and remaining release gates.

## Previous round: beginning-reader child interface

Three Luna agents implemented the hangar/menus, paged builder, and protected Parent hold/shared icons in separate file groups. Sol reviewed and integrated the result. Home now opens on an animated ship scene with large Play and Build actions. Activities and Collection have separate menus; reading controls, the App gear and Parent entry sit at the top right. Preflight and results use short labels, symbols and compact reward previews. The builder has 11 icon categories and two previews per phone page (four on larger screens), with equipped/locked states and immediate saving preserved. Setup prose, voice selection, nickname and sample review moved to Parent; installation and safe updates are under gear → App. The Parent interface may scroll; supported child portrait/desktop layouts fit one viewport.

Review corrected off-screen mission/Salvage launches and play locks, a collapsed flight canvas, an undersized assembled-ship preview, stale builder pagination after resize, a save-retry control overlap, and voice preference saves overwriting a draft Parent setting. The Parent hold now suppresses selection/callouts, draws a progress ring and cancels on drift, release, capture loss, blur or backgrounding. A separate startup bootstrap prepares offline caching even when App settings is never opened; waiting updates still require an idle menu action. Required learning prompts, readable answer text, reviewed-audio gates and profile/backup/cloud formats are preserved. Native icons retain accessible names and page reading.

The Samsung QA child passed the Parent hold with no text selection, all category pages and child-menu bounds, gear-based update application, multiple subject selection, both continuous-touch collection flows, visible flight canvas, touch steering and pause/resume. Sol inspected phone screenshots as well as geometry. See the [mobile report](docs/MOBILE_TEST_REPORT.md) for final commands/results and remaining device/audio release checks. Source packs remain untracked; nothing was pushed.

Final checks: 229 unit tests, strict typecheck/production packaging, 30 separate audio cases, 14 final UI/cloud cases, eight launch-cancellation cases, four production PWA cases and ten mobile cases passed (two duplicate-offline skips). The initial routine run passed 103 of 124; its remaining failures were resolved and verified through targeted reruns, without repeating the entire suite as one final run. Physical iOS, installation and audible device quality/interruption checks remain release gates.

## Previous round: phone playtest fixes

Two Luna agents implemented separate preflight and scene changes, followed by Sol's integration/code review. **Play mission → Mixed** now offers touch-sized subject checkboxes, retaining parent-enabled content and ordered question blocks. The launch estimate, readiness and saved plan follow that temporary subset. Parent/profile changes clear stale selections, and selection controls lock during launch. Held touch survives answer saving/feedback; a new contact begun during feedback also steers when combat starts, with movement rebased while input is gated and cleared by actual interruptions.

Physical Samsung checks passed for multiple-subject selection, 50-pixel checklist targets, correct saved block order, held-touch continuity and a contact begun during feedback. Each six-CSS-pixel combat move advanced the ship by 15 logical units without another press. Final verification passed 229 unit tests, typecheck/production build, six new checklist cases, four new touch cases, six existing keyboard/background cases and ten mobile cases (two intentional skips). All 12 existing subject cases also passed. The report records fixture corrections, exact commands and remaining device/audio limits. No profile, backup or cloud schema changed.

## Previous round: enemy damage and mobile verification

Three Luna agents implemented combat damage/settings, mobile input/layout, and isolated mobile build/tests in separate file groups. Sol reviewed the model, Phaser scene, React input/focus behavior, persistence/backups/cloud rules, build packaging and tests, then integrated the viewport binding and damage HUD. Review corrections kept spelling independent of the hidden canvas height, preserved Pause/Replay/PageSpeech access with the keyboard open, compacted short phone layouts without shrinking answer text, and replaced React's synthetic input assumptions with native input handling.

The optional screen-shake setting uses the existing profile/backup/sync format; no database or backup version changed. The mobile archive contains the generated production PWA only. The supplied source packs remain untracked, and nothing was pushed. [The mobile verification report](docs/MOBILE_TEST_REPORT.md) records exact commands, corrections and remaining device/audio limitations.

Checks passed: 229 unit tests, strict typecheck/production mobile build, 13 local emulator tests, ten mobile-emulation cases (two duplicate offline skips), six damage-feedback scenarios and 30 separate audio cases. Earlier affected browser runs passed all existing spelling/readability cases but found unreliable new gate-collision fixtures; the final clock-controlled damage fixture passed all six. Hardware testing then exposed Samsung composition, wrong-letter save and composing Backspace issues, which were corrected and verified on the phone. Final reruns passed all 20 existing spelling browser cases, six separate spelling audio cases and ten active mobile cases. The complete routine suite was not rerun; iOS and audible device quality remain pending.

## Previous round: expanded ship catalog and handoff integration

Three Luna agents implemented the expanded catalog/save/sync, modular art/builder, and combat/audio/maps in separate file groups. Root reviewed their implementations and corrected integration defects before committing the final round. The current design and cloud addendum retain precedence over older handoff details: question-count missions, per-letter spelling timers, reviewed audio, profile isolation and existing reward earn conditions remain in effect.

The supplied nine starters, 45 gameplay unlocks and 98 cosmetic unlocks now have canonical stable IDs, increasing configurable thresholds, durable ownership, migrated legacy equipment and per-slot cloud merge support. The builder shows one category at a time with locked previews, two separate next-reward rails, independent primary/accent palettes and modular hull/wing/canopy/nozzle composition. Real PNG/WAV assets support 24 weapons, 10 Pulses, 14 maps and 20 trails in the builder, hangar and runtime. Combat stays separate from educational answers; higher weapons bring more and harder combat enemies. The parent's approximate 3–4 minute unlock goal is an initial tuning target requiring real play measurements.

Root review added regressions for duplicate builder rows, retained old equipment, cross-track ownership, packed-target hit caps, single Chain Thunder activations, paused combat, stale beam hits, Salvage respawn identity, selected sound readiness, launch cancellation and offline expanded assets. See [the expanded verification report](docs/EXPANDED_UNLOCK_TEST_REPORT.md) and [migration/tuning notes](docs/EXPANDED_UNLOCK_MIGRATION.md) for details and actual commands. Physical-device/audio/pacing checks and live Google/Firebase verification remain release gates. Source input folders stay untracked; the user manages pushes.

Validation: 223 unit tests, strict typecheck/build, 12 emulator tests, three production PWA checks and one offline-audio/assets check passed. The broad routine run passed 86 cases and found 12 failures in one adapted test fixture; after correcting it, all 26 progression/expansion cases passed, followed by four final layout and two launch checks. The dedicated audio run passed 29 cases and exposed one clock-margin assumption; all six spelling-audio cases passed after making the test clock deterministic. The full routine/audio suites were not repeated after those fixture corrections.

## Previous round: Milestone 5 and optional Google cloud sync

Three Luna agents worked concurrently in separate areas: production PWA support, IndexedDB/merge storage, and Firebase authentication/transport/rules. Root then reviewed and integrated their changes. The addendum changes the earlier backend/cloud deferral; the current question-count missions, multiple local children, Adventure Stars, Salvage and existing learning/audio rules remain authoritative. [The interaction map](docs/SYNC_BEHAVIOR.md) records those boundaries.

Production builds now provide versioned asset caching, installation guidance, a storage-persistence request and explicit hangar-only updates. Root corrected authentication-helper cache exclusions and delayed-update callbacks, so a pending worker cannot reload a tab after it leaves the hangar. App caching does not establish selected-content speech readiness.

Optional parent Google sign-in uses official GIS/FedCM plus a same-origin redirect fallback. A per-account IndexedDB namespace preserves guest and other-account saves. Schema 6 adds an immutable ledger and durable outbox; local practice, unique grants and outbox markers commit together. Field operations merge parent edits, individual loadout slots and scoped resets. Server-confirmed writes/reads acknowledge uploads; downloaded projections wait for idle menus and the existing play lock. Pending data survives sign-out. Uploaded audio, nicknames, profile images and device voice consent remain local.

Root review added regression fixes for premature sync confirmation, durable-error retry loops, out-of-order field projections, session identity, canonical word aliases, reset balances, independent loadout slots, account changes, fresh-install recovery and preserving original immutable records through ZIP restore. Bootstrap state has logical priority zero, so opening a fresh installation cannot override an explicit existing parent edit. Guest exports remain ZIP v4; cloud ZIP v5 carries the original ledger. ZIP v1-v4 remain accepted.

### Commands and evidence

| Command | Result |
| --- | --- |
| `npm.cmd run typecheck` | Passed strict TypeScript checking. |
| `npm.cmd test` | **184 passed across 23 files**, including inexpensive audio tests and repository convergence/recovery regressions. |
| `npm.cmd run build` | Passed. The large Phaser chunk warning remains; Vite also reports the Firebase Auth module's mixed static/dynamic imports. |
| `npm.cmd run test:firebase` | **10 passed across 2 files** on the demo-only Firestore emulator with portable Java 21; no production credentials. Tests cover ownership/immutability, generated repository records, collisions, wire round-trips and maximum-size/invalid nested payloads. |
| `npm.cmd run test:e2e -- --output=test-results/milestone5-cloud-final` | **82 passed, 2 failed** in 11.5 minutes. Both failures were an obsolete saved-word label assertion, one per desktop/touch project. The app correctly said "7 words saved in this browser." |
| `npm.cmd run test:e2e -- tests/browser/cloud-settings.spec.ts tests/browser/platform.spec.ts --output=test-results/cloud-platform-final` | **10 passed** in 47.8 seconds after correcting that assertion, including both affected platform cases and new wrong-account isolation cases. The main routine suite was not rerun in its entirety after this correction. |
| `npm.cmd run test:e2e:audio -- --output=test-results/audio-cloud-final` | **30 passed** in 3.7 minutes, separately from routine browser verification. |
| `npm.cmd run test:e2e:pwa` | **3 passed** in 16.6 seconds on a production build: offline math completion/local saving, deferred updates and auth/callback cache exclusion. |
| `npm.cmd run test:e2e:pwa:audio` | **1 passed** in 8.8 seconds: bundled WAV bytes remain fetchable offline. This does not assess audible quality. |
| `npm.cmd audit --omit=dev --fetch-retries=0 --fetch-timeout=15000` | **0 production vulnerabilities** after pinning patched `@grpc/grpc-js`. Separate development-tool transitive findings remain. |
| `git diff --check`; `git diff --cached --check -- . ':(exclude)Wordship_Cloud_Sync_Google_SignIn_Addendum.md'` | Implementation changes passed. The supplied addendum retains four intentional Markdown hard-break trailing spaces; a staged check including it reports those four lines. Git also reports LF/CRLF conversion notices. |

The routine browser suite excludes `@audio`; it did not verify voice/audio behavior. Browser speech fixtures verify sequencing/rates and media tests exercise playback, not audible pronunciation. Temporary implementation failures were corrected through focused regressions. PowerShell blocks `npm.ps1`, so commands used `npm.cmd`. No combined `test:e2e:full` run, deployment or push was requested/performed.

### Implemented but unverified, and deferred

No live Firebase/Google configuration was supplied. Real Google OAuth, provider/consent/domain setup, production rule deployment, PC/phone UID continuity and live multi-device reconnect remain unverified. The automated 100+20+15=135 convergence case uses two real repository instances and both upload orders; it is not physical PC/iPad evidence. Browser account-change checks use an adapter fixture rather than Google authentication.

Physical Windows installation, iOS Safari/home-screen and Android Chrome/PWA installation/relaunch, storage eviction, actual airplane-mode speech, safe areas, interruptions/back navigation, audible effects/pronunciation, device performance and parent/child pacing remain release gates. Source asset provenance was reviewed; actual pronunciation and public redistribution clearance for the existing synthesized WAV pack remain open. Newly supplied root-level asset/handoff files were not integrated into shipped assets by this round.

Native Android Credential Manager, native iOS Google Sign-In, native store packaging, cloud audio storage, guaranteed closed-app background uploads and an in-app public account-deletion flow are deferred. Private development deletion/export instructions are documented. No billing plan, paid bucket, Cloud Functions, Analytics or advertising was enabled. See [the test report](docs/SYNC_TEST_REPORT.md), [Firebase setup](docs/FIREBASE_SETUP.md) and [PWA release checklist](docs/PWA_RELEASE_CHECKLIST.md). Changes are committed locally; the user manages pushes.

## Previous round: per-letter spelling timing and session-change review

Spelling now allows 25 seconds for the first letter after prompt audio finishes, then resets the next-letter allowance to 15 seconds after each letter/punctuation press, including incorrect attempts. Backspace, unrelated keys and held-key repeats do not reset it. A timeout retry retains the prefix and receives 25 seconds when no letters are retained, or 15 seconds when continuing a prefix. Replay, Help, audio recovery, explicit/background/focus pauses and saving still suspend the spelling clock. Each completed spelling word adds two seconds to the configured combat burst, including the longest session burst (eight seconds becomes ten). Word recognition, sound and math combat retain their existing duration. Updated the UI, mission duration estimate, defaults, README and design/startup authority documents.

Reviewed the two preceding commits, `996d0d6` (held steering keys) and `f5daafe` (mission settings save placement). New browser regressions hold A and D through answer capture without another keydown, then verify blur clears movement, on desktop and touch emulation. The spelling settings workflow now explicitly verifies the enabled flag, selected subject and question count after a page reload. The review found that a prior "Parent settings saved" message remained after further edits: all parent settings edits now show unsaved feedback, and edits made while a save is in progress cannot receive a misleading saved confirmation.

### Commands and evidence

| Command | Result |
| --- | --- |
| `npm.cmd test` | **159 passed across 19 files**, including audio unit tests, exact first/next-letter deadlines, resets after errors, pause/save exclusions, blank/partial timeout retries and exact additional combat time at both three- and eight-second base durations. |
| `npm.cmd run build` | Strict TypeScript checking and production build passed. The existing large Phaser chunk warning remains. |
| `npm.cmd run test:e2e -- tests/browser/spelling.spec.ts tests/browser/mission.spec.ts --output=test-results/spelling-review-final` | **36 passed** on desktop Chromium and Pixel 7 touch emulation. This targeted routine selection excludes `@audio`. |
| `npm.cmd run test:e2e:audio -- tests/browser/spelling-audio.spec.ts --output=test-results/spelling-audio-review` | **6 passed**: Replay preserves the remaining budget and selected rate, recorded spelling preserves pitch, interrupted audio retains the first-letter allowance, and wrong letters start the error oscillator. |
| `git diff --check` | Passed. Git reports the workspace's existing LF/CRLF conversion notices. |

Initial browser attempts exposed a test fixture dependency on native page-title speech and then a second tab that did not inherit the test voice. The mission-lock case now uses the existing speech stub at browser-context scope so both tabs use the same available voice. Stalled runner/output cleanup attempts were interrupted; the successful runs used separate ignored artifact directories and permission to manage Playwright's browser processes. PowerShell blocked `npm.ps1`, so validation used `npm.cmd`.

No physical iOS/Android device, native installed voice, audible pronunciation/effects quality, offline audio or home-screen behavior was checked in this round. Touch emulation is not physical phone verification. Speech fixtures verify API sequencing and rates; recording checks exercise browser media playback. A full regression was not run.

## Previous round: spelling verification and retry fixes

Added automated checks after the parent's explicit request. The unit baseline passed 129 tests. Added 20 spelling/input-clock tests, three audio tests and three IndexedDB/backup tests, for **155 unit tests across 19 files**. Nine routine spelling browser cases and three opt-in spelling audio cases run on desktop Chromium and Pixel 7 touch emulation, bringing routine selection to 74 and opt-in audio selection to 30.

Coverage includes exact 6-second-per-character budgets, prompt/Replay/Help/background/focus/save exclusions, timeout retention and fresh retries, copy-practice deadlines, wrong-letter feedback, case normalization, Backspace/punctuation, bulk/repeat rejection, R/WASD/Shift isolation, interrupted prompts, partial early exit, ordered mixed missions, one reward per completed word, storage failures, parent reports, ZIP v4, v3 compatibility, invalid spelling metadata, cross-profile restore and history reset balances. Audio checks exercise chosen-voice text/rates, approved recorded-word playback without recognition cues, pitch-preserving Replay, recovery and the native error oscillator. Tone/voice fixtures do not assess audible pronunciation or sound quality.

Browser checks found a focus bug that unit tests could not see: removing a focused retry button could trigger the mission's focus-loss pause, cancel its prompt and leave typing disabled. **Try this word again** now focuses the persistent spelling input before restarting. **Replay audio** and **Retry saving** focus the flight surface before their notices disappear. Regression cases verify typing resumes after timeout/audio recovery and flight resumes after a failed reward is saved. Test helpers also sort persisted decisions by timestamp/attempt; IndexedDB's UUID order cannot be treated as chronological. Storage checks locate the completed event by its outcome for the same reason.

### Commands and evidence

| Command | Result |
| --- | --- |
| `npm.cmd test` | Baseline 129 passed; final **155 passed across 19 files** after adding coverage and fixing retry focus. |
| `npm.cmd test -- src/learning/spelling.test.ts` | Initial focused run: 19 passed; one further interruption case is included in the final unit suite. |
| `npm.cmd test -- src/audio/words.test.ts src/storage/spelling.test.ts` | 10 passed. |
| `npm.cmd run typecheck` | Passed after adding the browser fixtures. |
| `npm.cmd run build` | Passed strict TypeScript checking and production compilation after production fixes. Existing large Phaser chunk warning remains. |
| `npm.cmd run test:e2e -- spelling.spec.ts` | Initial: 14 passed, four failed on the desktop/touch timeout focus bug. |
| `npm.cmd run test:e2e -- spelling.spec.ts -g 'spelling timeout\|Help reveals'` | Retry focus worked after correction; one passed and three exposed the fixture's incorrect assumption about UUID event order, since corrected. |
| `npm.cmd run test:e2e:audio -- spelling-audio.spec.ts` | Initial four passed/two failed on audio-retry focus; final **six passed in 32.3 seconds** after correction. |
| `npm.cmd run test:e2e` | Final clean routine regression: **74 passed in 9.5 minutes** across desktop/touch, including all 18 spelling gameplay cases. |
| `npm.cmd run test:e2e:audio` | Final clean opt-in audio regression: **30 passed in 3.5 minutes**, separately from routine checks. |
| `git diff --check` | Passed. |

Desktop/touch long-word screenshots were inspected: text is readable, letter slots wrap and input stays within the panel. Browser suites ran with the established setup outside the sandbox. Tests use injected clocks and device/voice fixtures; physical keyboards/phones, virtual keyboards, Safari, actual audible pronunciation/pacing and parent/child usability still need manual checks. No combined `test:e2e:full` run or push was requested or performed.

## Previous round: keyboard spelling reinforcement

Implemented the newly requested spelling slice in the existing missions. Spelling uses the selected child's active word list and existing pronunciation approvals, with separate scheduling/evidence from word recognition. Parents enable **Spelling**, add a **Spelling** question block under **Mission subjects**, choose its count/order and save; Mixed includes those blocks, while Spelling mode plays only them. Spelling starts disabled and existing compositions are retained. No additional pronunciation assets, dependencies, database stores or falling-letter placeholders were introduced.

After the word is spoken, the keyboard accepts one correct next character at a time and echoes its prefix/letter slots. Wrong letters leave that prefix intact and play a soft error tone respecting Effects volume; a visible message accompanies the tone. Uppercase, Backspace and the supported apostrophe/hyphen characters work. Repeat keydown, paste/drop and bulk input cannot fill an answer; R/WASD/Shift do not trigger replay, steering or power while typing. Replay remains available through its button or Alt+R; Escape pauses. The ship waits during typing and ordinary flight controls return for combat.

The input limit is word length × **6,000 ms**, beginning after prompt playback. A separate injected active clock excludes Replay, Help/model audio, pauses, background/focus interruption, audio recovery and saving; spelling input still receives a timer during copy practice even though modeled practice is excluded from active mission time. A timeout stops input, records a separate unanswered timed attempt, retains correct letters and offers another timed attempt on the same prompt. Wrong letters/timeouts cost no shields and do not consume a question slot. Only a fully typed word saves one idempotent Adventure Star, restores a shield/adds a power charge and starts the normal post-answer battle. Early exit, a partial word and elapsed time cannot earn a reward. Saving failures retain the same event for retry.

The full target is hidden until completion or explicit Help. Replay alone retains independent status; a wrong letter or timed retry makes completion supported, and Help produces modeled/copy evidence. Parent subject/session reports show spelling completions, wrong letters and timeouts without advancing recognition review readiness or counting spelling as another word introduction. ZIP **v4** validates spelling metadata and complete-word grants, supports four selected subjects and restores ZIP v1–v3; IndexedDB remains schema 5. Existing cross-profile reference remapping covers spelling's shared word IDs. Preflight duration estimates include selected spelling budgets.

Main code changes: `src/learning/mission.ts`, `spelling.ts`, `subjects.ts`, `records.ts`, `challenges.ts` and `sessionReports.ts`; `src/game/SpellingPanel.tsx`, `MissionView.tsx` and `scenes/WordScene.ts`; `src/audio/words.ts`; App/styles, parent subject/profile panels and word editor, backup validation, defaults and project documentation. Updated the existing all-subjects-disabled browser fixture for the explicit disabled spelling field.

| Command | Result |
| --- | --- |
| `npm.cmd run build` | Passed strict TypeScript checking and production compilation after implementation and subsequent refinements. Existing large Phaser chunk warning remains. |
| `git diff --check` | Passed. |

No unit/browser/audio suites were run and no spelling test cases were added in this round. The previous review's test results below apply to that earlier commit. Keyboard gameplay, timing/reward behavior, recording/voice playback, audible error feedback and desktop/touch layout have not yet been verified in a browser. Physical keyboards/phones, Safari, virtual keyboards, pronunciation, audible pacing, file pickers, offline readiness and parent/child pacing acceptance also remain unverified. Falling-letter spelling and sentence missions remain deferred. Changes are committed locally; the user manages pushes.

## Previous round: specification review and corrections

Reviewed the answer-pod, multi-profile, reward-track, builder and avatar rounds against the design, then corrected the implementation and outdated regression fixtures.

- **Pods:** Phaser had been overwriting content-sized widths each frame. Width and capture regions now follow the visible container; four choices keep separate, vertically staggered columns, with a 24 CSS-pixel font and wrapping on narrow screens. Imported pod IDs no longer enter a CSS selector unchecked.
- **Profile integrity:** Imports, queued voice/page preferences, recording writes and asset reads capture their owning profile before awaiting work. Restoring a backup into another child remaps colliding content, session, event and audio references, preserves siblings, and keeps subsequent parent settings edits on the selected child. Unsaved badge choices survive unrelated settings refreshes; renaming preserves the avatar.
- **Resets and balances:** Count updates validate both currencies before one atomic write. Lowering counts retains earned ownership; explicit Adventure/Salvage resets clear only that track. History/word resets clear linked grants and maintain a signed balance adjustment so the remaining collection still exports/restores. Word resets preserve sound content and recordings. Backups carry the Salvage deduplication ledger. Destructive edits are blocked while another tab holds the learning/Salvage play lock.
- **Reports and timing:** A dedicated tracker captures foreground time at actual activity/profile/session transitions, includes the first interval and fractional tails, flushes before resets/restores, and retries failed deltas. Reports join missions to their play session, count early exits, distinguish independent/assisted/model outcomes and right/wrong attempts, and count a word's first introduction only once using historical events. Active mission time excludes pauses; menu, mission wall time and Salvage time are shown separately.
- **Progression:** Inventory version 4 migrates the actual version 1/2/3 catalogs, preserves legacy rewards and records permanent ownership as earned. Rewards now alternate categories at 5 Twin, 15 Ice, 25 Shield, 40 Prism, 60 Slow, 80 Magma and 110 Magnet. Legacy 60-star Magma ownership remains. Mission results still reveal newly crossed thresholds after inventory refresh.
- **Salvage:** Awards require actual equipped-weapon projectile collisions. Saving no longer remounts the scene after each kill. Failed writes abort the whole award transaction, pause the run and retry the same IDs; navigation waits for pending awards. Pauses stop motion/fire and the shared play lock prevents concurrent learning/Salvage mutation.
- **Builder:** Original SVG thumbnails now show distinct terrain and abilities, accurate weapon beams and the actual next cosmetic change. Equipped weapon/trail/ability effects preview continuously and honor reduced effects. No raster asset generation was necessary.

### Verification in this review

| Command | Result |
| --- | --- |
| `npm.cmd test` | Initial baseline: 19 failed, 96 passed. Final: **129 passed across 17 files**, including migration, independent reset tracks, atomic rollback, backup cloning, asynchronous profile ownership, reports, timing and projectile collisions. |
| `npm.cmd run build` | Passed TypeScript checking and production compilation after the corrections. Existing large Phaser chunk warning remains. |
| `npm.cmd run test:e2e` | Final: **56 passed in 7.6 minutes** across desktop Chromium and Pixel 7 touch emulation. Covers profile images, foreign-profile restore, counts/resets, standalone previews, reward separation, real Salvage collisions/retry/locking, readable pod layout and mission behavior. |
| `npm.cmd run test:e2e -- profiles.spec.ts progression.spec.ts mission.spec.ts -g 'badge choices\|PNG uploads\|parent counts\|mission lock in another\|restoring into a second\|standalone builder\|four long words'` | **14 passed in 1.4 minutes** after the final queued-preference ownership fix. |
| `npm.cmd run test:e2e:audio` | **24 passed in 3.0 minutes**, separately from routine checks. Covers speech rates/ownership, silent parent/pods, recording playback/approval and voice consent. |
| `npm.cmd run test:e2e:audio -- speech.spec.ts -g 'titles, hover and focus reading'` | **2 passed in 20.0 seconds** after the final queued-preference ownership fix. |
| `git diff --check` | Passed after removing an extra trailing blank line. |

The initial browser startup exposed a Node JSON-import incompatibility in a new fixture; the fixture now reads the initialized inventory version. The next run passed 50 cases and failed four because two fixtures used a removed index and two expected a stationary ship to hit randomly respawning aliens more than once. Updated those fixtures/assertions; the final routine run above exited cleanly. Reviewed desktop and touch builder and long-word screenshots for clipping and overlap. Long words wrap within their individual columns on narrow portrait screens. Browser runs used the established setup outside the sandbox to avoid the prior local-server shutdown stall. Automated audio fixtures do not validate pronunciation or audible pacing. Physical phones, Safari, real file pickers, touch feel, actual speech/phoneme quality, offline readiness and parent/child reward-pacing acceptance remain manual checks. No combined `test:e2e:full` run or push was requested or performed.

## Previous round: profile badges and custom images

Added a parent profile-image picker with six original SVG badge shapes (Starburst, Shield, Comet, Pixel planet, Diamond and Rocket), eight named colors and letters A–Z. A preview is saved explicitly to the selected profile and shown in the parent selector, hangar and full-backup preview. Profile creation and switching now keep the parent area open so the image can be configured immediately.

Custom uploads accept static PNG images of exactly 128 × 128 pixels, up to 128 KB, encoded as 8-bit RGB/RGBA without interlacing. Transparency is supported. Validation checks actual signature, chunk CRCs, dimensions, animation flags, bounded pixel-stream length, filters and checksums before saving or importing. Invalid uploads retain the existing preview and saved image. Uploaded data stays local in the profile and travels in full ZIP backups; progress resets and stale parent-settings forms preserve it. The optional avatar field keeps older saves/backups compatible without another database-version change; older profiles display a default badge.

The initial TypeScript check found nine errors in the previous profile implementation. Fixed schema-5 migration cursors and legacy-index deletion to use native IndexedDB objects from `idb.unwrap`, and separated typed restore deletions. A migration test now confirms schema-4 words and sounds retain the original profile identity.

| Command | Result |
| --- | --- |
| `npm.cmd run typecheck` | Initial run failed on the earlier storage errors; passed after correction. |
| `npm.cmd run build` | Passed TypeScript checking and production compilation. Existing large Phaser chunk warning remains. |
| `npm.cmd test -- src/profiles/avatars.test.ts` | 5 passed: PNG constraints/damage, badge validation, profile isolation/reopening, stale settings/reset protection, image backup round-trips and schema-4 migration. |
| `npm.cmd run test:e2e -- profiles.spec.ts` | Final clean run: 4 passed in 33.6 seconds across desktop Chromium and Pixel 7 touch emulation. Covers badge choices, profile switching, PNG rejection/upload, settings-save protection and full-backup preview/restore. |
| `git diff --check` | Passed. |

The first sandbox browser attempt passed all four cases but stalled during local-server shutdown and was stopped; the final run used the established browser setup outside the sandbox and exited successfully. The touch picker screenshot was inspected for legibility and clipping. No full browser regression or audio suite ran. Actual phones, Safari, physical file pickers and speech/audio output remain unverified. No push was made.

## Previous implementation rounds

The non-builder parent/progression work is committed as `939f21e` (`Add per-profile reports and separate reward tracks`). IndexedDB schema 5 scopes words and phonics by profile, migrates existing saves to the original pilot, and stores per-play-session menu, learning-mission and Salvage Run timing plus idempotent Salvage awards. The parent area creates and switches profiles, reports session lengths, mission counts and learning outcomes, and resets or adjusts selected profile progress. Adventure Stars unlock alternating maps, weapons and burst abilities; Salvage from a separate alien-shooting run unlocks cosmetic ship parts.

Milestone 4's standalone builder is implemented in this round. It uses a dedicated page, a central assembled-ship preview, categories around the ship, and option cards showing the resulting assembled ship or a focused code-drawn effect/map preview. Existing assembled ship SVG variants supply hull, wing, paint, decal and weapon artwork; the map and ability previews use CSS/native interface art, so no new raster assets are required for this pass. Choices save automatically and locked options show the appropriate currency threshold. Browser and acceptance checks remain open.

Commands run in these rounds: `git diff --check` passed. No tests, typecheck, production build, browser checks, physical-device checks or audio checks were run. The commits are local; no push was made. Physical controls, touchscreen feel, speech/audio output and real-device behavior remain unverified.

## Earlier Milestone 4 trial implementation (superseded)

Replaced the builder dropdowns and Equip button with grouped visual equipment cards. Owned choices save as soon as selected, save failures expose a retry action, and locked choices show their star requirement. The assembled ship stays on screen with active engine, weapon-pattern and burst-power demonstrations; reduced-effects mode removes their animations. The home screen now has separate customization and map progress, with preview art for the next customization and distinct ice/magma map cards.

Combat now uses 7, 8 or 10 enemies for pulse, twin or prism weapons. Three enemy silhouettes use different movement patterns; enemies telegraph their aimed projectiles before firing. Destroyed enemies grant temporary arcade points only. Points and completed missions persist in `sessionStorage` for the tab, can be reset with **New play session**, and extend later post-answer battles from three seconds up to eight. The mission HUD labels arcade points separately from permanent Build Stars; neither arcade points nor combat kills touch learning evidence.

The new unlock curve places the first customization at five Build Stars and subsequent rewards farther apart; Ice Ring and Magma Station are larger goals at 90 and 160 stars. Inventory version 2 records parts earned under the former thresholds and validates migrated outfits and older backups against that ownership, while new pilots use the updated curve. Lifetime stars are unchanged. Still open in Milestone 4: desktop/touch tuning of the hangar and reward pacing, and the remaining acceptance checks. No tests, build, browser checks, or device/audio checks were run for this implementation round. The prior round's results below belong to that earlier code state.

## Current round: answer pod sizing and four-choice layout

Answer pods now use content-sized containers with a maximum width set by their lane, so short labels get compact pods and long labels wrap within their available space. Four-choice prompts use four horizontal columns with alternating high/low positions rather than a two-by-two grid. On narrow screens the four-choice text scales down and can wrap while keeping each pod in its column. The design authority and README now describe this layout.

Changed `src/game/podLayout.ts`, `src/game/scenes/WordScene.ts`, `src/game/MissionView.tsx`, `src/app/styles.css`, `Wordship_Game_Design.md`, and `README.md`. `git diff --check` passed. No tests, build, browser, physical-device, or audio checks were run for this round.

## New parent playtest scope

The October 11 feedback is recorded in the authoritative design. **Milestone 4: Interactive ship building and progression** covers visual customization, automatic saving and previews, separate customization/map progress, a slower compatible unlock curve, expanded combat patterns, temporary arcade points and session-reset combat-duration upgrades. Its first implementation slice is recorded above; the compatible unlock curve and full acceptance gate remain open. PWA/offline/release verification moves to Milestone 5.

Immediate gameplay revisions cover requests 2, 3, 5, 6, 7, 8, 10 and 13. Their implementation is recorded below.

The previous documentation-only round reviewed design/start/defaults/starter content and source. No test/build verification was run for this current code round. The user manages pushes.

## Current round: October 11 gameplay revisions

Implemented silent parent entry/interface and silent answer pods, including keyboard focus and transparent free-steering labels. Explicit parent previews and required game prompts remain available. Removed the old automatic candidate-reading assistance path.

Missions follow ordered question blocks instead of a deadline. Parents edit counts, change subjects, add/remove blocks and move them earlier/later, then save parent settings. Default blocks are six Words, two Sounds and four Math questions; selected modes and disabled subjects filter this order. Preflight estimates 12–24 seconds per question including ordinary combat, rounded to a minute range; this is an estimate, never a deadline. Plans allow 1–50 questions per block, up to 20 blocks and 100 questions total. Incorrect attempts retry the same slot; modeled/guided completions count. The last completion still gets its combat phase, then lands without recording an extra unanswered question. Finish now remains available. Active time still supports reporting, pauses, hints and temporary powers.

Word difficulty is reconstructed per target/profile from eligible independent successes: teaching alone, then two choices, three after one success and four after two. Only introduced eligible words become decoys; sparse/ambiguous lists can show fewer. Help, teaching and duplicate decisions do not advance difficulty. Math starts with four distinct bounded options. Two-column/two-row layouts accommodate four choices; long words use spaced single-column lanes at 24px text. Mission steering extends upward so all four settled lanes are reachable. React places new answer labels from the scene layout immediately; precision capture retains quick clicks received before the next Phaser layout frame and discards commands belonging to earlier questions.

Counting visuals start enabled: blue circles plus green diamonds for addition; all starting objects with red crossed-out removals for subtraction, with explicit zero cues. Visible counting support marks first choices assisted; parents can disable it for mental arithmetic. Help retains the accurate ten-frame. Shapes stay above descending options. Starfield has travelling streaks; Ice and Magma scroll frozen floes/cracks or lava channels/rock, with no stars over their terrain. Reduced effects slow terrain and replace star flight with a brief calmer cue.

A completion launches a cosmetic star from the ship to the HUD after its reward write succeeds. The visible counter updates after the animation; early landing cannot erase the committed reward. Every combat enemy now starts beyond the top edge, removing the leftover-pod spawn beside the ship. Existing maps, outfits, history, stars and approvals are retained. Optional profile composition/counting preferences and session question plans round-trip through ZIP v2; older v1/v2 saves and legacy timer fields remain accepted. No schema bump, new dependencies or production audio assets were needed.

Changed mission/challenge/settings logic, App/parent controls, narration filtering, renderer/HUD/scenery, storage/backup validation, corresponding tests and run/start documentation. Added `MathCounters.tsx` and a shared pod-layout helper. Milestone 4 builder/progression implementation is deferred as requested.

For parent playtesting: compose six Words/four Math, remove the Sounds block if unused, reorder blocks and reload after saving; check the displayed order/count/estimate and automatic ending. Hover/focus the parent button, parent controls and answer pods to confirm silence while Replay/Help still work. Revisit taught words across missions to see two/three/four choices; try long words on a portrait phone. Compare counting Math with mental-arithmetic mode, all three map backgrounds, star flights/counter updates and enemy entrances. The builder still uses the previous controls and unlock curve until Milestone 4.

### Verification for this round

Commands used `npm.cmd` with `C:\Program Files\nodejs` added to this process's PATH. Browser checks used the established setup outside the sandbox.

| Command | Result |
| --- | --- |
| `npm.cmd test` | Final run: 110 passed across 12 files in 1.37 seconds. Includes per-word difficulty/history deduplication, introduced-only distractors, guided counting evidence, question completion/retries/legacy timer independence, reachable four-choice geometry and backup plan validation. |
| `npm.cmd run build` | Passed strict TypeScript checking and production compilation. Existing Phaser chunk warning remains (~1.375 MB minified / 358 KB gzip). |
| `npm.cmd run test:e2e -- subjects.spec.ts mission.spec.ts -g "parent rearranges\|four long words\|counting shapes\|silent math"` | Focused verification: 10 passed in 2.1 minutes across desktop/touch. |
| `npm.cmd run test:e2e` | Final clean routine regression: 42 passed in 6.0 minutes, desktop Chromium and Pixel 7 touch/viewport emulation. |
| `npm.cmd run test:e2e:audio` | Final clean opt-in audio regression: 24 passed in 3.0 minutes across desktop/touch. Includes silent parent entry/controls and precision/free-steering pods, retained independent evidence, Replay/Help rates, required-prompt ownership and explicit previews/uploads. |
| `git diff --check` | Passed, including final report updates. |

Earlier browser runs were interrupted or failed while correcting a cleared-pod landing frame, immediate precision-click/layout timing, unreachable upper long-word lanes, an old timer selector and a five-second expectation shorter than ship traversal plus feedback. A backup unit assertion initially awaited a deliberately rejected export before installing its rejection expectation; corrected the test. These attempts are not counted as final passes. Final checks above ran after the fixes. Desktop/touch four-word layouts and addition/subtraction screens, plus Ice/Magma combat screenshots, were inspected for legibility and separation.

Audio/device limitations: speech fixtures verify ownership, rates and silence, not audible pronunciation. The phonics upload workflow uses a whole-word WAV solely as a transport/playback fixture. Actual phoneme clips/dialect, slowed-recording pitch quality, physical iOS/Android/Safari, touch feel, offline readiness and parent/child enjoyment remain unverified. The full release browser command was not requested or run. No push is authorized; the user manages pushes.

## Previous round: Milestone 3 implementation; phoneme-content gate remains open

Milestone 2 was completed and committed locally as `2245fb2` before beginning this round. The parent authorized proceeding to the next milestone and will playtest both later. Milestone 3 code now supports Words, Sounds, Math and mixed missions, subject blocks/settings, separate evidence, remaining maps/loadouts and temporary powers. **There are no supplied verified phoneme recordings.** Sounds stays gated until actual clips are uploaded, previewed and approved by the parent. This is implemented gameplay with an honest content gate, not a claim that the three-subject release or physical-device acceptance gate has passed. Optional CVC blending and PWA/offline work (now Milestone 5) remain deferred.

Mixed missions use 60% Words / 20% Sounds / 20% Math by default, with Words split into two shorter blocks. Enabled positive weights rescale to fill the saved active duration; subjects change only between resolved questions. Parent toggles/weights, 0–5/0–10 math bounds, operation toggles and saved mode selection apply to the next mission. All-disabled configurations stay visibly blocked. Missing content shows a setup message and an explicit available-subject choice, never a silent omission. Math works with visible equations and optional speech, including when narration is muted or no voice exists. Audio-dependent Words/Sounds require usable approved audio and audible narration.

Math samples finite valid ordered pools: 66 addition and 66 subtraction facts in 0–10, 21 each in 0–5, including zero. Operands, results and unique choices stay bounded; facts avoid immediate repetition and enabled operations have equal target weight. Each ordered fact keeps separate evidence with a family ID. The computed result stays hidden during independent questions. Help displays the accurate answer and ten-frame, pauses active time and records assistance. Wrong-first evidence survives Help and completion; all subjects use the existing idempotent reward, retry, rescue, interruption and ending rules.

Sound metadata seeds the six supplied proposals disabled, without fabricated assets. Parent upload/preview/approval uses actual recorded bytes; changing mappings or replacing clips requires new review. Letter mappings validate and equivalent sounds cannot introduce an alternative valid letter as a wrong decoy. New sound targets get a modeled introduction, then independent revisits where distractors exist. One available sound stays teaching-only. Actual sound playback always uses its approved clip; any device speech gives neutral whole instructions only. Help/teaching/Replay recordings retain 75% pitch-preserving playback. There is no generic TTS phoneme or letter-name substitute. Parent reporting separates Words/Sounds/Math and shows sound/fact first choices, assistance, teaching and confusions independently.

Completed the reward catalog: Magma Station at 60 stars, Prism beam at 75, Titan and large decorative exhaust at 100. Added original pixel layers and regenerated 72 ship combinations (40 additional SVGs), keeping the same hitbox and steering. Magma has furnace tiles/embers and moving combat gates with a one-second warning, cleared before questions. Prism fires short broad beams only at combat enemies. Choose Nova, Shield, Slow or Magnet in the builder. A full meter queues requests during questions; effects activate after capture and last six active seconds. Shield absorbs ordinary combat hits, never wrong-choice damage/evidence. Slow scales world/pod approach uniformly; steering and dwell remain stable. Magnet affects only decorative scrap, which awards no credit, stars or charge. Reduced effects retain clear cues while limiting particles, motion and flashes.

IndexedDB schema 4 adds the sound store while preserving schema-3 profiles, words, ledger and rewards. Full ZIP v2 includes subject settings, sound mappings/recordings and all evidence; old v1/schema-3 backups remain accepted and seed disabled sound proposals. All stores still replace atomically. Old outfits without an ability default to Nova. Strict imports validate subject/content/audio references and assistance semantics.

Changed shared mission/audio/renderer, App/builder/styles, repository/backups, parent editor/reporting and art/provenance. Added `src/learning/{subjects,challenges}.ts`, `src/parent/SubjectPanel.tsx`, subject domain/audio/storage tests and `tests/browser/subjects.spec.ts`. Updated existing browser fixtures to explicitly choose Words for words-only checks. README/start notes describe setup, content gates, save compatibility and the retained opt-in audio policy. No new dependencies or production audio assets were needed.

### Actual verification

Commands used `npm.cmd` with `C:\Program Files\nodejs` added to this process's PATH. Browser checks used the established setup outside the sandbox.

| Command | Result |
| --- | --- |
| `& 'C:\Program Files\nodejs\node.exe' scripts/generate-art.mjs` | Generated 72 original assembled SVG ships and updated provenance. |
| `npm.cmd run typecheck` | Passed strict TypeScript checking; also included in production build. |
| `npm.cmd test` | Final run: 108 passed across 11 files in 1.31 seconds. Exhaustive arithmetic domains, unique/valid options, ambiguity rejection, subject boundaries, teaching/Help evidence, queued powers/Shield safety, audio gates/rates, schema-3 migration and ZIP v1/v2 compatibility included. |
| `npm.cmd run build` | Passed strict checking and production compilation. Existing Phaser chunk warning remains (~1.375 MB minified / 358 KB gzip). |
| `npm.cmd run test:e2e` | Clean routine regression: 36 passed in 4.6 minutes, desktop Chromium and Pixel 7 touch/viewport emulation. Includes silent math, exact Help dots, preserved wrong-first evidence, disabled/missing subjects, parent operation/range settings, Titan/Prism/Magma and queued Magnet. |
| `npm.cmd run test:e2e:audio` | 22 existing cases passed; two new phonics cases failed on a test selector for a closed details row (3.8 minutes). Corrected the selector; no playback-code fix was needed. |
| `npm.cmd run test:e2e:audio -- subjects.spec.ts` | Both corrected phonics workflows passed, desktop and touch, in 23.9 seconds. All 24 selected audio cases were verified across these runs; this was not one clean 24-case run. |
| `git diff --check` | Passed, including final report updates. |

Initial checks exposed expected outdated assumptions: the old progression test ended at Comet and a parent browser check assumed the default preflight was words-only. Updated them for the new rewards/mode. The first routine run passed 26 and failed those two desktop/touch mode checks. A targeted new-subject run passed four and failed two because its test requested Help before precision capture reached the wrong pod; it now waits for the committed wrong choice. These failed attempts are not counted as passes; the clean routine regression passed afterward. Desktop math Help and Titan/Prism/Magma screenshots were inspected; equation/dots and answer labels remain distinct and readable.

The phonics audio browser workflow uses a whole-word WAV solely as a file/playback fixture, not a verified phoneme asset or pronunciation assessment. Device speech fixtures test ownership/rates/evidence, not audible quality. Actual phonemes, instructional dialect, acoustic quality/pitch preservation, physical iOS/Android/Safari behavior, touch feel, offline readiness and parent/child enjoyment remain unverified. The full release browser command was not requested or run. This round is committed locally after verification; the user manages pushes.

## Previous round: Milestone 2 implementation complete; playtesting deferred

Finished content-only JSON/full ZIP export, import previews, metadata conflict choices, parent-confirmed full replacement, and recent-confusion reporting. Together with prior scheduling/review, ages/priorities, inventory/progression, Ice Ring and twin cannon work, this completes Milestone 2 implementation. The parent explicitly requested committing it and continuing to Milestone 3 before their later playtest; this is not a claim that hardware or enjoyment gates have passed.

Content imports merge by ID/normalized spelling, preserve immutable identity/history and ship progress, and offer keep-existing/use-imported dates/priorities/active settings. New device-voice items need pronunciation review; user recording bytes are full-backup only. Full backups include profile/preferences, words, sessions/events, reward grants, inventory/outfit, and uploaded bytes. Bundled clips use existing hashes. ZIP imports validate format/version, bounded sizes, safe unique paths, checksums, media types, references, assistance semantics and ledger/star balance. Stored/uncompressed entries prevent decompression expansion; repacked or foreign ZIPs are rejected. Limits are 5 MB word JSON, 100 MB full ZIP, 5 MB per audio file, and bounded record/entry counts.

Export/merge/restore acquire the existing mission lock. A full restore requires a visible confirmation checkbox and offers current-save export first. It replaces every store in one IndexedDB transaction; failure rolls back all stores. The parent editor resets after transfers, while ordinary word saves preserve open rows and confirmation. Confusion reporting counts wrong eligible first choices among the last 30 first picks, excludes assistance/retries/duplicates, and explains that selections can reflect movement. Replay totals take the maximum per prompt rather than double-counting cumulative retry events.

Added `src/storage/backups.ts`/tests, `src/parent/BackupPanel.tsx`, `src/learning/confusions.ts`, and browser backup workflows. Updated repository, parent editor/styles, README/start notes, package/lockfile, and TS config. Pinned fflate 0.8.3 for ZIP and @types/node 24.19.2 for download-file test typing. Dependency installs audited 55 packages with no reported vulnerabilities.

### Actual verification

Node's installed directory was added to process PATH; commands used `npm.cmd`. Browser checks ran outside the sandbox using the established setup.

| Command | Result |
| --- | --- |
| `npm.cmd view fflate version` | Registry returned 0.8.3; official ZIP API documentation was also consulted. |
| `npm.cmd install --save-exact fflate@0.8.3` | Installed/pinned successfully. |
| `npm.cmd install --save-dev --save-exact @types/node@24.19.2` | Installed/pinned successfully. |
| `npm.cmd test` | 87 tests passed across eight files in the final 534 ms run. Includes round-trip user audio, fractional clocks, preserved evidence/loadout, duplicate reward after restore, conflict handling, invalid data and transaction rollback. |
| `npm.cmd run build` | Final production build and strict typecheck passed. Existing Phaser chunk warning remains (~1.375 MB minified / 358 KB gzip). |
| `npm.cmd run test:e2e` | Clean routine regression: 28 passed in 2.8 minutes on desktop Chromium and emulated Pixel 7 touch. Includes actual browser downloads, file input previews, confirmed replacement and exact WAV byte restoration. |
| `git diff --check` | Passed, including final report updates. |

The first build found missing Node types for download verification; added the pinned types and explicit TS configuration. The first browser run passed 26 and failed two existing editor checks because an updated timestamp remounted rows during ordinary saves. Restricted resets to imports/restores; the clean rerun passed. These initial failures are not counted as passes. Voice-focused/full browser suites were not run, as no speech playback behavior changed. Audio-byte restoration is verified, audible pronunciation is not. Physical iOS/Android downloads, picker/share behavior, storage failures on hardware, offline behavior, and parent/child playtesting remain untested.

Milestone 2 changes are committed locally before continuing. The next milestone is three-subject gameplay and remaining equipment, with actual approved phonics recordings required before sound missions can launch. The user manages pushes.

## Previous round: permanent ship progression and hangar customization

Implemented the next Milestone 2 slice: a visible next-reward rail, threshold reveals on landing, and saved hangar customization through the Comet hull. Lifetime Build Stars unlock Sunrise paint/gold trail at 5, twin cannon at 12, Ice Ring at 20, swept wings/star cockpit decal at 30, and Comet at 45. All rewards derive from committed lifetime stars; there is no spending, mistake penalty, or loss on early finish. Later Magma Station, Prism beam, and Titan assets remain Milestone 3 work and are not presented as available equipment.

The builder previews hull, wings, trail, paint, weapon, decal, and map before a deliberate Equip ship save. It is expandable so phone pilots can reach Play without scrolling through all the options. Engine/weapon previews honor reduced-effects preferences. Assembled outfits appear in the hangar, flight check, mission, and results. Each mission takes a fixed outfit snapshot at launch; newly earned parts become available in the hangar. All hulls retain the same steering, collection, and collision rules. Results offer Done prominently and reveal every threshold crossed, including rewards from player-completed guided practice.

Added 32 original grid-drawn SVG ship combinations, generated by `scripts/generate-art.mjs` and listed in the art provenance manifest. The flight check now uses the same included ship art as missions. Ice Ring adds original pixel crystals, aurora bands and broken ring scenery, plus gentle curved combat drone paths. Starfield retains straight formations. Twin cannon fires paired streams during resolved-word combat only. Unresolved pods remain weapon-immune, answer labels/lanes are unchanged, and combat grants no Build Stars.

`src/learning/progression.ts` centralizes available equipment, configured reward thresholds, safe outfit defaults, and unlock/reveal calculations. IndexedDB stores an optional loadout in the existing inventory record, without a schema upgrade or resetting old history. Equip validates against the latest committed stars and writes inventory transactionally; concurrent grants preserve the outfit and equipping preserves stars. Existing five-star saves retain their earlier gold engine appearance until the pilot chooses an outfit. Save failures retain the draft and show a retry message.

Changed App/styles, new builder/domain/scenery modules, both game scenes and their React hosts, inventory types/repository, art generator/provenance, README/start notes, and this report. Added domain/repository coverage for threshold boundaries, multi-unlocks, locked parts, defaults, concurrent equip/reward/preference writes, duplicate rewards, and reopen persistence. New routine browser checks cover locked controls, preview/equip, outfit reload, Ice Ring/twin playback during combat, no shots before capture, guided unlocks, Comet reveal, and phone layout.

### Actual verification

Commands used `npm.cmd` with the installed Node.js directory added to this process's PATH. Browser execution used the established setup outside the sandbox.

| Command | Result |
| --- | --- |
| `& 'C:\Program Files\nodejs\node.exe' scripts/generate-art.mjs` | Regenerated original sprites/provenance and created 32 interchangeable ship SVGs. |
| `npm.cmd run typecheck` | Passed strict TypeScript checking; also checked by the final build. |
| `npm.cmd test` | Final unit run: 81 passed across seven files in 489 ms. |
| `npm.cmd run build` | Passed strict checking and production compilation. Existing Phaser chunk warning remains (~1.375 MB minified / 358 KB gzip). |
| `npm.cmd run test:e2e` | Clean routine regression: 22 passed in 2.4 minutes, on desktop Chromium and Pixel 7 touch/viewport emulation. Voice/audio-focused checks excluded. |
| `npm.cmd run test:e2e -- progression.spec.ts` | Six passed in 27.8 seconds after the final flight-title adjustment, including the assembled Comet in the flight check. |
| `git diff --check` | Passed, including final documentation updates. |

The initial routine browser run exposed implicit form labels whose text included dropdown options: two desktop checks could not find exact Hull/Paint labels. Fixed with explicit label/control associations. That run passed 20 and failed two; it is not reported as a successful regression. The clean run passed after the fix and expandable-builder adjustment. The final flight-check title now names the equipped hull; its targeted checks and production build passed afterward. Desktop and emulated-touch Comet builder and Ice Ring/twin-cannon screenshots were inspected; the builder fits without horizontal overflow, and paired cannon streams render within the combat field.

Voice/audio-focused and full browser suites were not run, following the saved testing policy. New progression scenarios use short deterministic speech fixtures to exercise gameplay, not pronunciation or audio quality. Physical iOS/Android behavior, audible quality, touch feel, offline performance, and parent/child enjoyment remain unverified. No new dependencies, audio assets, or speech timing/playback changes were needed. Changes are committed locally after verification; the user manages pushes.

Milestone 2 remains incomplete: portable content JSON/full ZIP backups and richer confusion reporting are next. Existing scheduling, ages/priorities, practice reporting, and this progression slice are implemented. Milestones 3–4 still cover other subjects, later maps/loadouts, and PWA/physical-device release verification.

## Previous round: routine browser checks skip voice/audio tests

Split browser verification into three commands at the parent's request. `npm run test:e2e` now excludes `@audio` tests and selects 16 desktop/touch cases. `npm run test:e2e:audio` selects 22 voice/audio cases. `npm run test:e2e:full` selects all 38, for an explicitly requested full regression such as before a key release. Earlier report entries used `test:e2e` for the full suite before this split.

Tagged dedicated page-reading/voice tests, recorded speed/pitch and playback checks, and the real local-device voice preview. Routine checks still cover parent content/review persistence, independent target privacy and wrong-then-Help evidence, mission locks, readable layout, controls, and timing. Mixed workflow tests retain short audio where it is needed to exercise the workflow, so this is not a completely silent suite. All inexpensive audio unit tests remain in `npm test`.

Changed `package.json`, the three browser spec files, AGENTS, start notes, README, and this report. No gameplay code, audio assets, dependencies, or save data changed. Project instructions now persist the parent's testing preference for future rounds: run the audio browser suite when voice/audio behavior changes or it is requested; run full browser regression only when explicitly requested. Routine browser success must not be described as full voice/audio verification.

### Actual verification

Commands used `npm.cmd` with the installed Node.js directory added to this process's PATH. Browser execution used the established setup outside the sandbox.

| Command | Result |
| --- | --- |
| `npm.cmd test` | 72 passed across six files in 465 ms, including audio unit checks. |
| `npm.cmd run typecheck` | Passed strict TypeScript checking of the test tags and source. |
| `npm.cmd run test:e2e -- --list` | Listed 16 routine cases, excluding the audio tag. |
| `npm.cmd run test:e2e:audio -- --list` | Listed 22 audio cases without executing them. |
| `npm.cmd run test:e2e:full -- --list` | Listed all 38 cases without executing them; routine and audio lists together cover the full list. |
| `npm.cmd run test:e2e` | 16 passed on desktop Chromium and Pixel 7 touch/viewport emulation in 2.0 minutes, compared with the previous full run's 4.5 minutes. |
| `git diff --check` | Passed, including final documentation updates. |

Audio-only and full browser suites were not executed this round, in keeping with the requested policy. No physical-device or audible-quality verification was performed; earlier device/audio limitations still apply. Changes are committed locally after verification; the user manages pushes.

## Previous round: slower teaching, Help, corrections and Replay

Applied the parent's requested 70–80% speech tuning at a 75% rate for new-word teaching, Help/models, corrections, and Replay. Ordinary independent prompts, automatic confirmations, and page/menu narration retain normal speed. Rate defaults live in `default-config.json`; no new preference, schema migration, dependency, or recording asset was needed.

Replay and Help already had different learning behavior in independent questions, although during modeled teaching the answer is already visible. Replay still repeats audio without revealing/highlighting an unresolved independent answer or marking assistance. Help reveals/highlights the answer, pauses active time, and marks assisted evidence. Device-voice modeling now says “Let's learn” before the word, matching the recorded teaching cue. Resume preserves the interrupted speech's rate; confirmations and later prompts return to normal speed. Slower speech gets a longer completion deadline.

Approved recorded words retain their normal decoded-buffer playback at normal speed. For slower playback, `WordAudio` retains preflighted file bytes and uses a reusable local Blob URL with HTML media playback rate 0.75 and pitch preservation enabled. Recorded instruction cues stay at normal speed. There is no replay-time file fetch, audio regeneration, or renewed approval. Cancellation keeps existing ownership/generation safeguards, and disposal revokes URLs and clears cached bytes/buffers. The browser APIs are documented in the README with the [speech rate](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/rate) and [pitch preservation](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/preservesPitch) references.

Changed `src/audio/{preview,words}.ts`, `src/learning/mission.ts`, config, design/start notes, and README. Unit coverage checks selective rates, interrupted Replay, slower deadlines, normal-rate reset, pitch settings, no replay-time fetch, and URL disposal. New desktop/touch checks verify normal and slower device utterances, Replay target privacy/independent evidence, Help/correction assistance, and actual WAV completion at 75% with pitch preservation requested.

### Actual verification

Commands used `npm.cmd` with the installed Node.js directory added to this process's PATH. Browser checks run outside the sandbox as in previous rounds.

| Command | Result |
| --- | --- |
| `npm.cmd test` | 72 passed across six files. |
| `npm.cmd run typecheck` | Passed strict TypeScript checking, also checked within the build. |
| `npm.cmd run build` | Passed production compilation. Existing Phaser chunk warning remains (~1.375 MB minified / 358 KB gzip). |
| `npm.cmd run test:e2e -- --grep 'Replay slows\|recorded teaching and Replay'` | Four passed on desktop and Pixel 7 touch/viewport emulation, in 56.6 seconds. |
| `npm.cmd run test:e2e` | Final full regression: 38 passed, none skipped, in 4.5 minutes. Desktop Chromium and Pixel 7 touch/viewport emulation. |
| `git diff --check` | Passed, including final documentation updates. |

No unit, targeted browser, or full-regression failures occurred. Device-speech fixtures verify rate selection/text/evidence, not audible pronunciation or an exact duration ratio. WAV checks exercise real playback completion and browser pitch/rate settings; they do not measure acoustic fidelity. Audible quality and actual iOS/Android speed, pitch preservation, autoplay permissions, and interruption recovery remain untested on physical devices. Parent/child playtesting is still needed. Milestone 2 progression/customization/backups remain the next development work. Changes are committed locally after verification; the user manages pushes.

## Previous round: Milestone 2 word scheduling and parent review evidence

Implemented the word-scheduling portion of Milestone 2. Target weights now combine the supplied recency, priority, recent-difficulty, sparse-evidence, and due-review factors. Every fifth newly scheduled target reserves eligible words at least seven days old. Coverage introductions drain in ordinary slots; reserved introductions also leave the coverage queue. Cooldown tracks the last two distinct targets, relaxing within the older pool first, then safely for small lists. Retries keep the same target and scheduling slot. Archived/paused words are excluded from target, introduction, and distractor pools. Audio approval remains the preflight gate; one-word missions remain visibly teaching-only and zero-word configurations retain the setup requirement.

`src/learning/review.ts` derives per-word status and review dates from committed profile-scoped target events. Readiness needs six eligible first choices, at least five correct, spanning three missions and two profile-local calendar days. Help, modeling, retries, skipped/unanswered prompts, and interruption do not advance reviews; replay alone remains eligible. Successful due first choices in later missions advance 1/3/7/14-day intervals, with repeating 14-day reviews and at most one advancement per mission. Early practice does not postpone a review. A wrong due review returns the item to practice and begins a fresh readiness window, preserving lifetime evidence and rewards. These are documented scheduling choices, not a mastery claim.

Review state is reconstructed from the saved ledger rather than stored in a second mutable aggregate, so existing schema-3 saves need no migration. Live selection observes evidence only after a successful repository write. Duplicate decisions are ignored. Re-pasting and editing introduction dates/priorities preserve evidence and review dates. `src/learning/dates.ts` provides shared profile-local dates and calendar-day arithmetic, including daylight-saving boundaries; missions refresh the local date between targets.

The parent word details now show New/Practicing/Ready for review, review date/interval, last target practice, all weighting factors, independent sample counts, help/teaching counts, and unanswered/interrupted counts. Copy explains reservations, cooldowns, audio eligibility, and the limits of relative weights. Changed `src/learning/{words,mission}.ts`, `src/parent/WordEditor.tsx`, shared storage date usage, README, unit fixtures, and browser fixtures. Added `src/learning/scheduling.test.ts`, save/reopen coverage, a profile-isolation check, and a desktop/touch parent review persistence check.

### Actual verification

Commands used the installed Node.js directory added to this process's PATH. `npm test` initially hit PowerShell's blocked `npm.ps1`; subsequent commands used `npm.cmd` without changing execution policy. Browser checks run outside the sandbox as documented in earlier rounds.

| Command | Result |
| --- | --- |
| `npm.cmd test` | Final unit run: 68 passed across six files. |
| `npm.cmd run typecheck` | Passed strict TypeScript checking; also passed within each build. |
| `npm.cmd run build` | Passed production compilation. Existing Phaser chunk warning remains (~1.375 MB minified / 358 KB gzip). |
| `npm.cmd run test:e2e` | Final full regression: 34 passed, none skipped, in 3.5 minutes. Desktop Chromium and Pixel 7 touch/viewport emulation. |
| `git diff --check` | Passed, including final documentation updates. |

The first unit run found two test-fixture assumptions (a draw exactly on a weighting boundary and a decoy with prior evidence); corrected fixtures then passed. The first full browser run passed 32 and failed the two long-word cases because their old synthetic events lacked profile identity. Those fixtures were repaired with complete event records; these initial failures are not counted as passes. Parent review screenshots were inspected on desktop and emulated touch; review details wrap within the existing panel without clipping. Speech fixtures verify words, voice selection, and sequencing rather than audible quality; existing platform checks also exercised real WAV playback and an available local Windows voice.

### Remaining review and Milestone 2 work

Parent/child game feel and audible pronunciation still require review. Physical iOS Safari/Android Chrome, actual touch sensitivity, app switching, audio interruption/recovery, offline behavior, and performance remain untested; Chromium Pixel 7 emulation is not a phone test. Scheduling heuristics have deterministic coverage, not educational validation.

Milestone 2 remains incomplete: progress rail, permanent ship/part unlocks and loadout customization, the second map/weapon, content-only/full backups, and richer confusion reporting are still deferred. The next development slice is visible permanent progression and hangar customization. Phonics/math and PWA/offline release work remain Milestones 3–4. This round changes no art/audio assets or dependencies. Changes are committed locally after verification; the user manages pushes.

## Previous round: page reading and one game voice

Added spoken arrival titles and delayed hover/keyboard-focus reading to the hangar, flight check, parent area, preflight, word mission, and results. Each has a saved Page speech toggle and a Hear title button for replay or browsers requiring an initial speech gesture. Reading covers controls, headings, paragraphs and static captions. Page toggles do not mute required word instructions. Decorative icons and typed field values are not read as labels. Touch drag does not trigger hover narration; free-steering word labels remain transparent to flight input while still supporting mouse reading.

The hangar device voice now saves immediately and is used throughout the game, including word prompts, corrections, models and confirmations for words with approved recordings. Recording preparation/cue review is only required in recording mode. Previously reviewed words remain reviewed when changing voices; unreviewed words are still blocked. Missing selected voices and unconsented remote voices do not silently fall back to recordings or another voice. With no device voice selected, page narration uses an available local English voice and mission audio uses approved clips.

Audio previews now track ownership so disabling or unmounting an idle page reader cannot cancel another component's word instruction. Hover reading waits for required word prompts and explicit previews. Mission reading pauses movement and active time with its own pause reason, preserving user/background/layout pauses. Hearing a word candidate marks listening help without revealing or highlighting the target; later capture records assisted evidence. Stale hover requests do not carry into a new prompt.

Preference changes merge within a single IndexedDB transaction, preserving other profile fields and independently changed page toggles. The speech timeout allows longer paragraphs to finish rather than imposing the short word-preview limit.

Regression work also exposed a precision-capture bug after a wrong answer: the ship could complete another dwell in the previous pod while departing for the newly clicked pod, recording an unintended second wrong choice. `WordScene.ts` now restricts a pending precision command to its selected pod. Direct steering retains physical pod collection. Existing wrong-then-Help browser scenarios verify exactly the intended first wrong event and assisted completion, with no extra wrong event.

Changed `src/audio/PageSpeech.tsx`, `src/audio/{preview,words}.ts`, `src/app/{App.tsx,styles.css}`, `src/game/{MissionView.tsx,scenes/WordScene.ts}`, `src/learning/mission.ts`, `src/storage/repository.ts`, `src/parent/WordEditor.tsx`, design/start notes and README. Added unit checks for voice priority/consent, audio ownership, longer speech, concurrent preference persistence and assisted evidence, plus `tests/browser/speech.spec.ts` for title/hover/focus, per-page persistence, global voice, remote consent, free-steering labels and instruction priority. Updated existing mission browser tests to allow the spoken introduction and wait for Phaser's teaching layout before clicking modeled pods.

Actual verification used the installed Node.js with its directory added to this process's PATH. Browser checks ran outside the sandbox, as in previous rounds.

| Command | Result |
| --- | --- |
| `npm test` | 47 passed across five files. |
| `npm run typecheck` | Passed strict TypeScript checking. |
| `npm run build` | Passed strict checking and production compilation. The existing Phaser large-chunk warning remains (~1.375 MB minified / 358 KB gzip). |
| `npm run test:e2e` | Final full regression: 32 passed, none skipped, in 3.4 minutes. Desktop Chromium and Pixel 7 touch/viewport emulation. |
| `npm run test:e2e -- --grep 'independent answer stays private\|global voice overrides' --repeat-each=2` | After the precision fix: eight passed in 1.4 minutes, covering both scenarios twice on both projects. |
| `git diff --check` | Passed. |

Initial browser runs exposed the old five-second recorded-startup limit, a need to wait for Phaser's guided-pod layout, and the precision departure/capture bug described above. These failures are not counted as passes. Desktop and touch mission screenshots were inspected; reading controls fit above the playfield and words remain legible. Physical phone/browser audio, actual pronunciation and initial autoplay permissions still require device review; deterministic speech fixtures verify text, voice selection and sequencing rather than audible quality. Existing platform checks exercised actual available local Windows speech and WAV playback. No new dependencies were needed. Changes are committed locally; the user manages pushes.

## Previous round: parent playtest tuning

The parent requested shorter missions and reported confusing lasers during word choices. Missions now default to three active minutes; the parent area offers a saved 1–5 minute selection. Existing profiles without that setting also use three minutes. Hangar/preflight copy reflects the saved choice, and each session records its planned length. Timer completion and saved active duration use that mission's fixed length, while the existing pause/Help rules stay in effect.

Lasers now fire only during the post-word drone battle. Leaving combat clears all remaining shots before the next word, feedback, or rescue. Shooting drones currently creates arcade effects only; word completion awards one Build Star, one capped shield restoration, and one temporary power charge. No additional combat reward was introduced.

Changed `default-config.json`, `src/learning/settings.ts`, `mission.ts`, `records.ts`, profile typing, the parent selector, hangar/preflight text, and `WordScene.ts`. Updated browser/unit coverage and recorded the user override in the design, start instructions, and README.

Verification: `npm test` passed 39 tests; `npm run build` passed strict checking and production compilation; `npm run test:e2e` passed all 20 desktop/touch checks in 2.1 minutes, none skipped; `git diff --check` passed. New checks cover all supported durations, invalid/missing setting fallback, parent preference surviving reload, default three-minute natural completion, no shots during word choices, firing during combat, and clearing shots when returning to teaching. The existing Phaser large-chunk warning remains. Physical-device gameplay/audio testing remains outstanding.

## Previous round: Milestone 1 words-only vertical slice

Implemented the playable Scout word mission and parent editor. This completes the local implementation of the first slice; enjoyment, pronunciation clarity, and physical-device support still need parent playtesting before widening scope. No pushes were made.

### Changed files and resulting behavior

- `src/learning/{words,mission,records}.ts`: seeded introductory coverage and age/priority selection, separate first-choice/retry evidence, audio-led prompts, Help, replay counts, 200 ms capture dwell, three shields, cooldown/rescue, queued power, and the four-minute active clock. Help/teaching, external pause/background, loading, audio recovery, and storage recovery exclude time. An unanswered finish never becomes an incorrect answer.
- `src/storage/repository.ts`: additive schema-3 migration, immutable word identity/date preservation, archived content, uploaded audio, chronological observations, and atomic event/grant/inventory writes. A unique profile/session/prompt grant gives at most one star even when callbacks or writes repeat.
- `src/app/App.tsx`, `HoldButton.tsx`, `src/parent/WordEditor.tsx`: three-second parent hold, paste preview and validation/deduplication, editable dates/priorities/case/archive/voice overrides, saved control/volume settings, per-word preview/approval, and practice observations. Launch lists every missing audio approval rather than dropping enabled words. Single-word practice is explicitly teaching-only. Web Locks prevent concurrent missions in this browser profile.
- `src/game/MissionView.tsx`, `scenes/WordScene.ts`, `styles.css`: portrait Starfield mission, original pixel-grid Scout/drone art, animated exhaust, fixed pod lanes with long-word stacking, a neutral capture ring, keyboard/relative-touch/precision inputs, protected unanswered pods, pooled pulse shots/enemies/particles, short combat bursts, Nova, safe rescue animation, results, and persistent star totals. Fresh player input is required for each new capture. The independent banner and control names do not print the target. Labels disappear before drones become weapon targets.
- `src/audio/{preview,words}.ts`, `starter-recordings.json`, `mission-cues.json`, `public/assets/audio/words/`, `scripts/New-StarterAudio.ps1`: seven real locally synthesized WAVs and three short instruction cues, with SHA-256 provenance and required parent approval. Recorded prompts combine “Find” with the selected word; corrections and teaching have explicit spoken cues. Uploaded recordings stay in IndexedDB. Device TTS remains an explicitly approved whole-word alternative with remote consent. There are no phonics claims.
- `scripts/generate-art.mjs`, `public/assets/art/`: original transparent grid-drawn SVG sprites and provenance. No mood-board images were reused as gameplay art. A simple gold engine glow appears at five lifetime stars; the complete ship builder remains deferred.
- `src/**/*.test.ts`, `tests/browser/mission.spec.ts`, `README.md`: rule/persistence and browser coverage, launch instructions, and accurate setup/device limits. The optional Milestone 0 flight and sound checks remain usable.

### Actual verification in this round

Commands ran with `C:\Program Files\nodejs` added to the process PATH. Browser checks ran outside the sandbox because sandboxed browser-server teardown had stalled during Milestone 0.

| Command | Result |
| --- | --- |
| `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/New-StarterAudio.ps1` | Generated real WAV words/cues with Microsoft David Desktop and recorded hashes. Execution policy changed only for that trusted script process. |
| `node scripts/generate-art.mjs` | Generated original pixel-grid SVG assets and provenance. |
| `npm test` | 30 passed across four files. Covers migrations, stable IDs/dates, paste validation, reward duplication, event ordering, uploaded-blob approval, assistance/first choices, dwell, 240-second time boundary, overlapping pauses, storage retry, shields/rescue, and queued power. |
| `npm run build` | Strict TypeScript check and production build passed. The existing Phaser large-chunk warning remains (~1.375 MB minified / 358 KB gzip), with the engine loaded separately on launch. |
| `npm run test:e2e` | Complete regression: 20 passed, none skipped, in 2.0 minutes. |
| `npm run test:e2e -- --grep 'long words'` | 2 passed after adding the short-window pause/resize safeguard. |
| `git diff --check` | Passed. |

Browser coverage includes the parent hold barrier, rejected paste/deduplication, actual starter recording preview and approval, teaching capture and post-answer combat, one persisted star with no passive repeat capture, independent target privacy, wrong-then-Help evidence, pause/background behavior, desktop and emulated-touch steering, readable 12-character stacked choices, safe clock-paused fallback and recovery in short windows, the 240-second natural finish, concurrent-tab rejection/release, and the existing profile/flight/audio checks.

Independent-choice browser fixtures replace browser speech APIs with a deterministic local voice; these tests verify workflow and evidence, not audible TTS quality. Separate recording tests use the actual WAVs and Web Audio. Existing platform tests also exercise a real available local Windows voice. The natural-finish browser test advances the browser clock; unit tests check the exact active-time boundary without clock replacement. Screenshots cover desktop and touch teaching, independent choices, combat, parent editing, and long words.

Initial browser runs found and fixed a native focusout/focusin race that disabled Help, movement keys prevented before reaching Phaser, and a test/report assumption that UUID order meant event chronology. Those failures are not counted as passes.

### Remaining review and deferred work

- Test pronunciation and game feel with the parent/child. Synthesized files need the in-app review even when an automated playback callback completes. Regenerated files require renewed review.
- Physical iOS Safari/Android Chrome, actual app switching, audio interruptions/recovery, touch sensitivity, performance, and assistive technology are untested. Chromium Pixel 7 emulation on Windows is not a phone test. The canvas is not claimed to be fully screen-reader accessible.
- Scored missions require HTTPS or localhost for Web Locks and secure browser APIs. Plain HTTP LAN URLs support the flight check but cannot launch scored missions. No offline-ready/PWA claim is made.
- Storage-failure retry is covered with injected repository failures; real quota exhaustion, browser eviction, abrupt process termination, and interrupted-session recovery remain unverified. Saved events and stars survive reload, but an in-progress mission is not resumed after closing/reloading.
- Full review/cooldown/reservation scheduling, complete unlock/loadout customization, backup/import/export, additional maps/weapons, phonics/math, and PWA/offline release work remain Milestones 2–4. Introductory coverage and age/priority weighting are not presented as the complete spaced-review system.

## Previous round: Milestone 0 platform foundation

Implemented a runnable TypeScript/React/Vite shell and a Phaser 4.2.1 flight check. This is the platform spike, not the words-only mission or a complete game. All changes are committed locally; the user manages pushes.

### Files changed

- `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `playwright.config.ts`, `index.html`: pinned dependencies, strict checking, development/build/test commands.
- `src/main.tsx`, `src/app/App.tsx`, `src/app/styles.css`: responsive flight deck, audio and save checks, accessible DOM controls.
- `src/game/FlightDeck.tsx`, `src/game/scenes/FlightScene.ts`: lazy-loaded portrait Phaser scene, placeholder ship, scrolling starfield, normalized keyboard and relative drag input, lifecycle cleanup.
- `src/platform/flight.ts`: bounded steering and injected-clock pause handling with independent reasons.
- `src/storage/repository.ts`: version-1 IndexedDB profile and word stores, one-time starter import, stable seed IDs and introduction dates, transaction-based saves.
- `src/audio/preview.ts`, `public/assets/audio/`: saved synthesized sample, device voice preview, remote voice consent, cancellation, error handling, and asset provenance.
- `src/**/*.test.ts`, `tests/browser/platform.spec.ts`: domain, persistence, audio safety, and browser checks.
- `.gitignore`, `README.md`, this report: generated-output exclusions, commands, workflow, and verification limits.

Earlier rounds repaired the mislabeled handoff files without changing their bytes and adopted the full specification subsequently supplied by the user. `AGENTS.md` records the requested local-commit/no-push workflow.

### Actual commands and results

The terminal's existing PATH predates Node installation, so automation used the equivalent commands through `C:\Program Files\nodejs\npm.cmd` with that directory added to the process PATH.

| Command | Result |
| --- | --- |
| `winget install --id OpenJS.NodeJS.LTS ...` | Installed Node.js 24.20.0 and npm 11.19.0; user accepted the Windows installer prompt. |
| `npm install` | Installed the pinned dependency tree and wrote the lockfile; npm reported zero known vulnerabilities. |
| `node node_modules/playwright/cli.js install chromium` | Installed Chromium/Chrome Headless Shell 156.0.8078.4 and its test support files. |
| `npm test` | 11 tests passed across three files. |
| `npm run build` | Strict TypeScript check and production build passed. |
| `npm run test:e2e` | Final run: 8 passed, none skipped, in 21.0 seconds. |
| `git diff --check` | Passed. |

Initial build errors in seed-data typing and Vite 8 chunk configuration were fixed. The initial browser run caught a one-frame stale diagnostic clock value at pause; it was fixed and subsequent checks passed. Sandbox browser-server cleanup stalled during the first run; complete browser runs were then performed outside the sandbox. Test servers exited after verification.

The build emits Vite's large-chunk warning for the Phaser engine (approximately 1.375 MB minified / 358 KB gzip). Phaser is a separate lazy-loaded chunk requested when launching the flight check; the warning remains visible. Actual phone performance has not been measured.

### Implemented and automatically verified

- Seven starter words imported once; later reloads preserve IDs and introduction dates. Concurrent initialization does not duplicate seeds.
- Nickname, device voice choice, remote consent, and sample-review settings survive a new IndexedDB connection and browser reload.
- Keyboard movement is normalized diagonally; relative drag applies movement deltas and stays within the lower playfield bounds.
- Browser checks exercised keyboard steering on desktop and touch steering with Chromium's touch-event emulation.
- Explicit pause freezes active time. Unit tests cover overlapping pause reasons, and browser tests simulate visibility events to verify that Resume cannot override a still-backgrounded scene.
- Editor focus pauses flight. Canvas rendering remains within its resized container.
- Saved WAV playback reaches its completion callback. The file has a valid RIFF header and a provenance manifest with its verified SHA-256 hash.
- Local US-English device TTS completed its preview in both browser projects on this Windows host. Remote speech requires consent; audio unit tests cover interruption and stale callback handling.
- Desktop and touch screenshots were visually inspected. Flight controls were moved directly below the canvas and its height constrained to keep them accessible in the phone layout.

### Test environment

Windows x64, Node.js 24.20.0, npm 11.19.0, Playwright 1.64.0, Chromium 156.0.8078.4. Desktop project: 1280 × 720 CSS-pixel viewport. Touch project: Playwright's Pixel 7 preset (393 × 851 CSS pixels, touch/mobile emulation, device scale factor 2.75). Both execute Chromium on this Windows computer, not on an Android phone. Browser resize checks also used 600 × 850 CSS pixels.

### Implemented but awaiting manual/device review

- Real keyboard/mouse feel, drag sensitivity, and usable resize behavior on actual hardware.
- iOS Safari, iPad, Android Chrome, actual app switching, pointer cancellation, phone-call interruptions, and browser audio recovery.
- Audible clarity of “class” and the selected device voice; automated completion callbacks do not prove speaker output or pronunciation quality.
- Airplane-mode audio behavior. No offline-ready claim is made.
- Screen-reader behavior and all assistive-technology pathways.
- Storage quota/eviction failures and their recovery UI; no forced browser quota failure was exercised.

### Assets and audio gap

The ship is original procedural placeholder art, with a matching CSS hangar illustration. It is explicitly an early functional spike, not the approved final pixel-art slice. The supplied images are generated mood boards used only as references.

No human-recorded or approved narrated starter pack was supplied. For the Milestone 0 file-playback path, a real WAV file saying “class” was synthesized locally using Windows System.Speech and Microsoft David Desktop. Its manifest marks it `needs_parent_review`. This substitution is documented; it is not claimed as human-recorded audio, verified phonics, or a complete narration pack. It can be previewed and its review setting saved. No microphone, external speech generation service, or provider key was used.

## Historical next-step plan after Milestone 0

The words-only collect-and-blast mission described above is now implemented. Preserve the seven homework words and obtain parent audio/visual review before widening scope.

Milestones 2–4 remain unimplemented: full scheduler/review/progression/customization/backup, phonics and math subjects, and PWA/offline/physical-device release verification. No speculative screens or backend services have been created for them.
