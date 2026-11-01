# Parent overview and quick lock — October 31, 2026

A short tap on mobile Parent reveals a padlock below the icon. The padlock opens confirmed PIN setup directly; active flight/mission time pauses while setup is open and cancellation returns to play without enabling a lock. Existing locks use the same unlock/recovery dialog. The three-second Parent hold, drift/cancellation handling, keyboard entry, PIN retries and one-hour deadline remain.

Parent now starts with eight collapsed sections. At compact heights the headers use two columns; larger frames use one. Only one section opens, and its header stays below the pinned navigation while its contents scroll. Device and pilot settings no longer has a second identically named disclosure. Settings drafts, profile/image editor state, word preview state and file transfers stay mounted when sections close. The selected section survives child switching while WordEditor loads the correct child's fresh state. The shared Save action and Back retain their busy/transfer guards. Cloud synchronization still runs while its panel is collapsed; entering Parent does not charge child play time.

Browser tests were updated to open the relevant headers explicitly. They continue to exercise normal summary clicks, save controls and transfers; no product-only test bypass was added.

## Verification

- `npm.cmd run typecheck`: passed, also included in both production builds.
- `npm.cmd test -- --maxWorkers=2`: all **287 tests in 41 files passed**. No learning, reward-ledger, cloud schema or audio synthesis policy changed.
- `npm.cmd run mobile:build`: passed TypeScript, production bundling, asset/precache verification and ZIP packaging (410 production files). Existing large-chunk/Firebase import warnings remain. Final entry is `index-JAyeU2KS.js`, CSS `index-9iYu27Os.css`.
- `npm.cmd run test:e2e -- parent-menu.spec.ts play-lock.spec.ts`: 16 passed, six mobile-only desktop skips in the initial implementation run. The expanded follow-ups additionally cover scrolling back through the pinned header and cancellation of PIN setup during active flight.
- `npm.cmd run test:e2e -- parent-menu.spec.ts play-lock.spec.ts navigation.spec.ts`: initial run passed 35 cases with six skips; two obsolete Cloud-heading visibility assertions and one five-second scene-start deadline needed follow-up. Parent now intentionally hides Cloud content until its header is opened. The navigation assertions were updated to use the always-visible Parent title.
- `npm.cmd run test:e2e -- --config=.tools/playwright.parent-round.config.ts profiles.spec.ts backups.spec.ts cloud-settings.spec.ts cloud-timing.spec.ts parent-time.spec.ts session-overviews.spec.ts pacing-panel.spec.ts platform.spec.ts portrait-frame.spec.ts`: 36 passed initially; four old visibility assertions were updated to open the relevant section. The corrected profile and device cases passed in the next command. Verified backup import/export, profile images/counts/resets/child isolation, cloud namespaces and idle timing, reports, portrait geometry, settings and Parent timing.
- `npm.cmd run test:e2e -- parent-menu.spec.ts navigation.spec.ts platform.spec.ts profiles.spec.ts`: 48 passed and three desktop mobile-only skips. One touch scene-start exceeded the existing five-second startup assertion during parallel browser/build work; the focused final command includes its retry. Both corrected profile-image/device cases and all navigation/overview cases passed.
- `npm.cmd run test:e2e:audio -- --config=.tools/playwright.parent-round.config.ts word-approval.spec.ts word-import-audio.spec.ts speech.spec.ts`: **all 36 passed**. Covered direct word previews/approval, auto-read/Stop/replay/cancellation, local/remote consent, saved narrator and page speech. Browser fixtures/callbacks do not verify audible pronunciation quality on physical hardware.
- `npm.cmd run test:e2e -- mission.spec.ts subjects.spec.ts spelling.spec.ts child-ui.spec.ts platform.spec.ts speech.spec.ts storage-migration.spec.ts --grep "parent review|parent hold|parent adds|parent rearranges|parent math|Parent hold|immediate device|flight input|migrat"`: **all 20 passed**, including the touch scene-start retry. Verified hold/drift behavior, word import/review, subject composition, spelling reports, voice-vs-draft settings and migrated backup exports.
- Across the affected routine commands and corrected retries, **99 distinct runnable cases passed**; seven desktop cases intentionally skip mobile-only behavior (three new shortcut cases and four existing lock cases). The ignored parallel helper configuration uses port 4174 and a separate results directory; the standard suite uses 4173. No full regression was requested or run.
- `git diff --check`: passed.

## Physical Samsung checks

SM-S928U, Android 17 / Chrome 156, isolated QA origin `http://localhost:4178` and the existing Android QA child. Production update applied through the app's update controls, ultimately loading `index-JAyeU2KS.js`. `node .tools/phone-parent-menu.mjs` drove native CDP touches and checked the actual bounds.

Passed: short Parent tap, padlock below its icon, confirmed PIN/mismatch protection, activation and unlock, unchanged three-second Parent entry, all eight closed headers visible without scrolling, Device voice and mobile lock reachable inside Device settings, Words draft retained after switching sections, Backups reachable, and Back to hangar. Real visible area was 384×832 after optional fullscreen. Screenshots of the padlock, overview and Device panel were inspected. Native scripted taps needed stable keyboard/scroll geometry; closing the current section by its pinned header before selecting another gave a reliable complete touch flow.

`node .tools/phone-round-baseline.mjs` and `node .tools/phone-round-restore.mjs` verified the family profile, words, evidence, grants and inventory checksum stayed `12e7105e2b41b0fefba0c63e1c0c51752e15e341ebe0737a4280044e77167a52` (16 words, 366 events, 61 Stars, 108 Salvage). Original child selection was restored, the test lock cleared, wake lock released, temporary ADB forward/reverse removed and preview stopped. Hosted family data was not edited by QA.

Physical listening, installed-PWA lock behavior, OS pin/unpin, iOS and a new live cloud round trip remain separate checks.

## Deployment

Implementation commit `4932363`: Add quick mobile lock shortcut and compact Parent section menu.

`npx.cmd firebase deploy --only hosting --project wordship-91` completed successfully on October 31, 2026 (America/Los_Angeles). `node .tools/verify-parent-menu-deployment.mjs` confirmed that live HTML selects `index-JAyeU2KS.js` and `index-9iYu27Os.css`; SHA-256 readback for both, `/sw.js` and the existing boss SVG matched local production output. Published at [wordship-91.web.app](https://wordship-91.web.app/). No Firestore files changed. Git pushes remain parent-managed.
