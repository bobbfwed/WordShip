# Milestone 5 and cloud sync verification

Date: October 14, 2026 (America/Los_Angeles).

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
