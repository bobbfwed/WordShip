# Milestone 5 and cloud sync verification

Date: October 14, 2026 (America/Los_Angeles).

## October 18 follow-up: phone-free release work

The phone was disconnected at the parent's request. Three Luna agents worked in disjoint file areas: PWA update application, emulator offline round-trip coverage and a reproducible pacing report. Sol reviewed each result and corrected the integration. No phone, production Firebase writes, deployment or push was used for this round.

The update fix waits for the captured worker's `activated` state and verifies both registration/controller identity before reloading the requesting page once. It ignores the old early activation message, retains the worker's legacy message for older open copies, keeps the shared play lock through activation/foreground return, cancels on unmount and cleans up timers/listeners on errors. A worker derived from the built production script deliberately delays activation after its legacy message; the browser verifies that a single Apply action loads the new marked shell and keeps IndexedDB data. Additional cases check hidden/foreground return, leaving App settings, another tab's active mission, offline math saving and auth-cache exclusions.

The first PWA run passed seven cases and exposed a navigation race in the new foreground test's `page.evaluate` poll. Sol changed the fixture to await the actual main-frame navigation and DOM readiness. All eight cases then passed. A final run after cleanup changes is recorded below. The initial nonce/confirmation implementation was rejected in review because it would break older open copies and rely on volatile worker globals; it was not shipped.

The new emulator cases use real storage, engine and Firestore transport in two isolated simulated installations. They import a common earned guest record plus a 100-count parent adjustment, independently earn one Star and one Salvage, edit distinct words/settings/ship slots, reconnect in both orders, repeat exchanges, reopen each database, and recover/ZIP-round-trip the ledger in a fresh third installation. Both tracks converge to 102 and the common grant remains unique. Sol corrected no-op retries on stopped engines, realistic event/session data, fresh-install bootstrap and cleanup. An initial 16-pass/one-failure run exposed parallel test files clearing the same emulator database; serializing file execution made all 17 cases pass.

Pacing and content preparation are in `PROGRESSION_PACING_REPORT.md` and `PHONICS_CONTENT_CHECKLIST.md`. The pacing generator uses runtime thresholds, weapon difficulty and combat-duration APIs without reading `.env.local`. Its corrected scenarios include all question-cycle time and show that late 30-36-Star gaps exceed the 3-4-minute target even before learning time when full combat bursts run. No tuning changed, no sounds were fabricated or approved, and no physical enjoyment/audio claim follows from these tools.

Commands actually run:

- `npm.cmd run typecheck`: passed in agent checks; the final mobile build repeats it after all integration changes. An intermediate check during parallel edits caught type errors in the unfinished emulator file, corrected before execution.
- `npm.cmd test`: all 254 unit tests passed in 33 files, including inexpensive audio unit tests.
- `npm.cmd run test:firebase`: final 17 tests passed in three serialized files. The CLI metadata-fetch warning remained nonfatal. Only `demo-wordship-local` was used.
- `node --check scripts/analyze-progression.mjs` and `node scripts/analyze-progression.mjs`: passed. The generated totals are 1352 Stars across 45 rewards and 2093 Salvage across 98 rewards.
- `node --check scripts/pwa-preview-server.mjs`: passed in Luna's check. A scoped Vitest invocation for `src/platform/pwa` found no unit files and exited 1; the actual hook behavior is covered in production browser tests instead.
- `npm.cmd run test:e2e:pwa`: all eight routine production-PWA cases passed after the navigation-fixture correction (40.9 seconds), then all eight passed again after final cleanup changes (41.4 seconds). This command excludes `@audio`; no routine 150-case or combined full regression was requested or run this round.
- `npm.cmd run mobile:build`: final strict typecheck, normal-config production build and mobile packaging passed; 409 production files, entry `index-BgPgb-NY.js`. Existing Firebase dynamic-import/bundle-size warnings remain. A local Node/fflate inspection verified that the final worker and ZIP contain no alternate test worker or test-shell marker.
- `git diff --check`: passed. No source pack, personal backup or `.env.local` was staged.

The PWA test server explicitly clears public Firebase environment values, as the routine browser suite already does. Final packaging is rebuilt with the developer's normal build configuration after isolated PWA tests so no test worker or test-only shell is deployed. No opt-in audio browser suite or combined full regression was run; audio implementation was unchanged. Physical Android/iOS sign-in and installation, offline voices, audible/interruption quality, Back behavior and sustained device performance remain open.

## October 18 follow-up: imported spelling history

The parent merged the phone ZIP into the computer's connected child and reported a durable stop at 389 pending entries with `Invalid practiceEvents payload.` The copied ZIP passes full backup validation. Nine of its 366 practice events have attempt indices 101-109, exceeding the cloud-only cap of 100. The game does not cap retries, and the backup validator already accepts nonnegative safe integers. Both the TypeScript validator and Firestore rules now use that range for attempts, replays, spelling mistakes and timeouts. Other field bounds, strict shapes, account ownership and immutable-write protections are unchanged. No record is renumbered, clamped or discarded.

Luna implemented the validator/rules changes and synthetic boundary tests. Sol reviewed the diff and added a repository/real-transport emulator regression: import a guest ZIP with nine long-retry spelling records, close/reopen the retained queue, upload and acknowledge each record, retry the same bytes, download into a fresh repository twice and ZIP-round-trip the resulting ledger. Original evidence and IDs survive, with exactly one completion grant and one Salvage award. Negative, fractional and unsafe counters remain rejected by app validation and database rules.

Validation for this fix:

- `npm.cmd test -- src/sync/types.test.ts`: four focused validator tests passed (Luna).
- `npm.cmd test`: all 254 unit tests passed in 33 files (Sol).
- `npm.cmd run test:firebase`: all 15 local demo-project emulator tests passed in two files, including retained-queue recovery. The CLI metadata-fetch warning was nonfatal.
- A read-only Node/Vite SSR check decoded the copied phone ZIP, imported it into temporary in-memory IndexedDB, exported/decoded its cloud ZIP and validated every generated record. All 752 records passed, all 366 original practice-event payloads were preserved, and balances remained 61 Adventure Stars and 108 Salvage. The original file was untouched; no personal fixture was committed or sent to a live cloud service.
- `npm.cmd run mobile:build`: typecheck and production mobile build passed; 409 files, entry `index-BMJQbIpJ.js`. Existing Firebase import and bundle-size warnings remain.
- `npm.cmd run test:e2e -- tests/browser/backups.spec.ts tests/browser/cloud-timing.spec.ts --grep "full ZIP restores|timed-out upload" --output=test-results/cloud-practice-compat`: all four desktop/touch ZIP restore and manual cloud-retry cases passed. This focused routine run excludes `@audio` and uses explicit fake cloud services.
- `git diff --check`: passed. No production deployment or push was performed.

This fix requires a Hosting **and Firestore rules** deployment, followed by an app update and Sync now. The already retained queue can resume without another merge. Production completion, physical-device behavior and audible/audio behavior have not been tested for this fix.

## October 18 update: cloud timing and status

### Stalled-request follow-up

The parent reported “Syncing” with two pending entries after the timing update, with only one WordShip window. A read-only HTTP check verified that the public Hosting HTML referenced the preceding tested build, `index-DbR-1dWV.js`. The exact pending records and network condition in the parent's authenticated browser were not accessible. Local review identified that Firestore SDK reads, writes and queries could keep their promises pending indefinitely. A timeout/cancellation wrapper now bounds each wait to 30 seconds, keeps unconfirmed records queued, and permits the existing retry path to confirm a late server commit. Earlier successful uploads are acknowledged immediately rather than waiting for the entire batch.

A Luna agent implemented transport and mocked-SDK tests; Sol reviewed the code, added late-write retry and timer-cleanup assertions, incremental acknowledgement, and a browser timeout/recovery regression. Browser auth/transport are explicit fixtures; these checks do not prove the underlying live connection issue has cleared. This follow-up requires another Hosting deployment and app update. Physical-device/audio behavior has not been re-tested.

The first affected browser run exposed a second issue: manual sync requests made during a running pass were discarded, leaving newly queued records until the next poll. The engine now coalesces such requests into a follow-up without changing normal timing batching. Unit coverage recreates this race and proves both records upload.

- `npm.cmd test`: 252 tests passed in 33 files after the final scheduler fix (the earlier transport-only run passed 251).
- `npm.cmd run test:firebase`: 13 emulator transport/rules tests passed; the nonfatal CLI metadata-fetch warning remains.
- `npm.cmd run test:e2e -- tests/browser/cloud-timing.spec.ts tests/browser/cloud-settings.spec.ts tests/browser/parent-time.spec.ts --output=test-results/cloud-stall-final`: nine passed and three exposed the manual-sync race. All eight surrounding auth/namespace and Parent-time cases passed.
- `npm.cmd run test:e2e -- tests/browser/cloud-timing.spec.ts --output=test-results/cloud-stall-recovery`: all four desktop/touch cloud timing and retry cases passed after correction, covering all 12 affected cases across the two runs. These exclude `@audio` and use explicit fake cloud services.
- `npm.cmd run mobile:build`: final typecheck and mobile build passed; 409 files, entry `index-CMzqJoc5.js`. Existing import/bundle-size warnings remain.
- `git diff --check`: passed. No production writes, Hosting deployment, push or physical-device/audio check was performed by this follow-up.

The parent completed a live Firebase setup and deployment for `wordship-91`. Supplied screenshots show Google authentication, advancing confirmed sync times and a connection preview finding seven cloud words. Physical Android sign-in and a full PC/phone data round trip remain unverified. The original October 14 release boundaries below describe that earlier implementation round.

Three Luna agents implemented separate timing, batching and status changes; Sol reviewed the code and integration. Parent editing no longer produces play-time records, while settings edits still upload. Child timing saves locally every second, accumulates durably in IndexedDB, and publishes immutable minute batches/remainders. Regression coverage checks restarts, inbound exact totals, history reset ordering, profile isolation, close metadata, bootstrap, ZIP export/restore, legacy records and online/deferred/error status distinctions. Browser coverage uses the actual app/repository/engine with explicit fake auth/transport; it does not exercise production OAuth.

Validation for this changed build:

- `npm.cmd test`: 244 tests passed in 32 files. A review regression initially found duplicated legacy timing rows during inbound projection and was corrected. A later concurrent build/emulator/unit run exceeded the five-second limit in two existing tests; rerunning the unchanged unit suite passed.
- `npm.cmd run test:firebase`: 13 tests passed in two files against the local demo-project emulator. Its CLI metadata fetch warning did not prevent startup or tests. No live cloud writes were performed by these checks.
- `npm.cmd run mobile:build`: strict typecheck and production mobile build passed; existing Firebase dynamic-import and large-bundle warnings remain. The ZIP contains 409 production files.
- `npm.cmd run test:e2e -- --output=test-results/cloud-timing-final`: 147 passed, three desktop failures. The builder click was interrupted by a source-reload detachment during concurrent edits; two combat checks exposed an existing 50ms clock-freezing race. All 75 touch cases passed. Combat coverage now freezes before capture and advances to the actual burst boundary.
- `npm.cmd run test:e2e -- tests/browser/builder-carousel.spec.ts tests/browser/combat-duration.spec.ts --project=desktop-chromium --grep "category counts|post-answer combat" --output=test-results/cloud-timing-rerun`: all three earlier desktop failures passed. All 150 unique routine browser cases therefore passed across the final run and focused rerun. The routine suite excludes `@audio`.
- `git diff --check`: passed.

Earlier sandboxed focused runs (`cloud-settings.spec.ts`/`parent-time.spec.ts` and `cloud-timing.spec.ts`/`parent-time.spec.ts`) reported passes but were interrupted during process cleanup. They are superseded by the completed routine run and focused rerun above, executed with normal Windows browser-process access.

The routine browser server clears public Firebase environment values so the developer's `.env.local` cannot silently turn isolated test runs into live Firebase checks. Authentication and transport integration fixtures remain explicit. No audio suite or physical-device test was run for these changes. This build requires a new Hosting deployment and app refresh/update before the parent can verify it live.

Three Luna agents worked concurrently in separate file areas: production PWA caching, local persistence/merging, and Firebase authentication/transport/rules. Root integrated the parent UI and account namespaces, reviewed the combined code, and added integration regressions. No production deployment or push was performed.

## Implemented and tested

- Production precaching, manifest/icons, offline math mission completion with local saving, waiting updates during active missions, and authentication/callback URL exclusion from the cache.
- IndexedDB schema 6 adds a durable outbox, immutable sync ledger, stable device identity/logical sequencing, account binding, aliases and sync metadata. Guest saves remain separate; each Firebase UID has its own database. Existing local child profiles are retained.
- Practice evidence, one-star grants and outbox entries commit in one transaction. A forced grant collision rolls back all three. An acknowledgement alone does not set the last completed sync time.
- Independently imported copies of a 100-star guest save earn 20 and 15 offline and converge to 135 in both reconnect orders in deterministic repository tests. Repeated merge/import does not duplicate grants. This demonstrates local ledger convergence; it is not a claim of a physical PC/phone experiment.
- Actual repository tests cover different-field and conflicting same-field word edits, canonical word aliases/history, session completion, fractional play time, independent hull/trail selections, scoped resets/count reductions, guest audio/settings association, fresh-install recovery without overriding parent edits, and immutable identity through cloud ZIP export/import.
- Server-only acknowledgement checks, idempotent duplicate upload, payload collision detection, paginated server-receipt queries, per-instance cursors, mission-safe inbound application, account cancellation, bounded retries and durable-error stops.
- Emulator rules enforce authenticated ownership, primary-child scope, create-only records, validated payloads and bounded field values. Contract tests upload real generated repository records through the production Firestore transport. Boundary checks accept 20-block/100-question missions, 30 tags of 80 characters and 20 phonics graphemes of 40 characters, while rejecting malformed/oversized fields. Firestore alone encodes mission blocks as parallel subject/count arrays to fit its evaluation limit; local ledgers and ZIPs retain their existing block objects.
- Parent-only Cloud Sync panel with official GIS mounting, redirect action, association preview/confirmation, pending status, conflict history, backup export and explicit pending-data sign-out confirmation. Unconfigured/offline namespaces preserve playable local saves.
- Guest ZIP v4 exports remain available. Cloud ZIP v5 includes the original immutable ledger; imports still accept ZIP v1–v4. Imported recordings and profile images remain local/ZIP data.

## Commands and final evidence

The final verification table is recorded in `IMPLEMENTATION_STATUS.md`. Commands used for this work include:

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:firebase
npm.cmd run test:e2e -- --output=test-results/milestone5-cloud-final
npm.cmd run test:e2e -- tests/browser/cloud-settings.spec.ts tests/browser/platform.spec.ts --output=test-results/cloud-platform-final
npm.cmd run test:e2e:audio -- --output=test-results/audio-cloud-final
npm.cmd run test:e2e:pwa
npm.cmd run test:e2e:pwa:audio
npm.cmd audit --omit=dev --fetch-retries=0 --fetch-timeout=15000
git diff --check
```

The routine browser command excludes `@audio`; its success is not voice/audio verification. The production PWA audio check verifies cached WAV bytes, not audible quality. The voice suite uses the existing browser fixtures and media tests. No `test:e2e:full` run was requested or performed.

Review regressions exposed and corrected premature sync confirmation, retries after durable errors, mutable session IDs, out-of-order field projection, independent loadout slots, word-alias history, guest association, fresh-install bootstrap, sync-cursor contamination by preview reads, and auth-helper caching. Temporary work-in-progress failures are superseded by the final checks recorded in the implementation status.

## Remaining live and physical verification (updated October 18)

The parent supplied Firebase configuration, deployed `wordship-91`, demonstrated computer Google sign-in in screenshots, and reported zero pending computer uploads after importing the phone ZIP and deploying the compatibility fix. This supersedes the October 14 setup limitation. After reconnecting the Samsung phone, direct hosted-Chrome inspection found the configured Google account already connected, observed its queue decrease from 19 to one and then zero, and read 16 words, 366 practice events, 61 Stars and 108 Salvage from the selected account save. The available hosted update applied from `index-BMJQbIpJ.js` to `index-BgPgb-NY.js`. The latest local `index-DeZMkv8Q.js` is not deployed. See [the device commands and scope](MOBILE_TEST_REPORT.md#october-18-hosted-phone-reconnection-and-sync). Fresh two-device earnings, both reconnect orders and the installed-PWA context remain unverified on hardware.

Fresh Android Chrome sign-in/redirect and installed-PWA sign-in, iPhone/iPad Safari/Home Screen sign-in, other desktop browsers, installation/relaunch, storage eviction, audio interruptions, offline device/remote voices, sustained performance and parent/child pacing remain release checks. The phone check reused an existing authenticated Chrome session; it did not exercise a new account chooser. Previously recorded Samsung touch/layout/offline-save checks remain valid for their named builds. Desktop Chromium and Pixel 7 viewport/touch emulation are not physical-device evidence.

Parent words, ship slots and history synchronize through the tested local merge and Firestore transport contracts. Complete live multi-device and real-hardware acceptance remains unverified. Uploaded audio bytes do not synchronize; new devices require re-import or a reviewed supported replacement. Bundled files are cached after a successful production installation.

## Deferred

Native Android Credential Manager, native iOS Google Sign-In, Capacitor/App Store/Play Store packaging, cloud audio-blob storage, guaranteed closed/suspended background upload, public account deletion UI and public-release policy review are not implemented. The parent can export and remove private development data through Firebase Console as documented. No native-picker claim is made for the browser button.

Free-tier-compatible Auth and Firestore remain the selected services. Development introduced no billing plan change, Cloud Storage, Cloud Functions, Analytics, advertising or privileged client credential. The parent performed the production Firebase deployment. The earlier production dependency audit reported zero vulnerabilities after pinning patched `@grpc/grpc-js`; that is dated evidence, not a fresh audit. Firebase development tooling has separate transitive findings and is not shipped in the browser bundle.
