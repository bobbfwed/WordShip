# Milestone 5 and cloud sync verification

Date: October 14, 2026 (America/Los_Angeles).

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

## Implemented but not physically verified

Browser Google sign-in is implemented but **has not been demonstrated against a live configured Google/Firebase project on any platform in this session**. No live Firebase configuration was supplied. Local tests and Firestore emulator authorization do not establish OAuth consent-screen configuration, GIS/FedCM chooser appearance, redirect completion, or the same UID on a PC and phone. Follow `FIREBASE_SETUP.md` before enabling it.

Actual Windows Chrome/Edge sign-in, Android Chrome and installed-PWA sign-in, iPhone/iPad Safari and home-screen sign-in, device installation/relaunch, storage eviction, interruption recovery, safe areas, touch/back behavior, audible pronunciation/effects, device/remote voice airplane-mode behavior, performance and parent/child pacing remain release gates. Desktop Chromium and Pixel 7 viewport/touch emulation are not physical-device evidence.

Parent words, ship slots and history synchronize through the tested local merge and Firestore transport contracts. Complete live multi-device and real-hardware acceptance remains unverified. Uploaded audio bytes do not synchronize; new devices require re-import or a reviewed supported replacement. Bundled files are cached after a successful production installation.

## Deferred

Native Android Credential Manager, native iOS Google Sign-In, Capacitor/App Store/Play Store packaging, cloud audio-blob storage, guaranteed closed/suspended background upload, public account deletion UI and public-release policy review are not implemented. The parent can export and remove private development data through Firebase Console as documented. No native-picker claim is made for the browser button.

Free-tier-compatible Auth and Firestore remain the selected services. No billing plan change, Cloud Storage, Cloud Functions, Analytics, advertising, privileged client credential or production Firebase deployment was introduced. The production dependency audit reports zero vulnerabilities after pinning patched `@grpc/grpc-js`; the Firebase development tooling has separate transitive audit findings and is not shipped in the browser bundle.
