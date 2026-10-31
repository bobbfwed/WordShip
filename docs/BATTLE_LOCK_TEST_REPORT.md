# Final battle, gold Salvage and mobile play lock — October 31, 2026

The final question now starts renewed waves for 35 active seconds, followed by a larger boss. Boss health begins at 24 and grows by four per weapon tier. Landing waits for victory, ten safe collection seconds and a 45-second minimum finale. Effective play targets approximately 45–60 seconds; aiming, damage/rescue and weapon choice affect the actual duration. A persistent boss is never removed by a deadline or rescue. Finish now remains an explicit escape.

Enemy destruction creates gold pickups. Proximity collection supplies the persistent, idempotent Salvage award and a flight animation to the top counter. The final collection phase clears threats and attracts remaining drops. Failed writes pause play and retry the same IDs; pending writes prevent landing/leaving. Adventure Stars and practice evidence remain tied to learning answers.

Mobile Parent settings support a confirmed four-digit PIN, unlimited attempts, algebra recovery and a one-hour wall-clock expiry, retained across reload. Only a salted digest is stored; this convenience control is not a security boundary. It gates Parent and App controls and pauses play during unlock/recovery. Lock data stays in this origin's device-local storage, outside child/cloud data. The game wrapper reserves room for the Unlock strip so fixed child screens cannot cover it. Fullscreen is optional.

Android screen pinning instructions are included in Parent, with the [official Android guide](https://support.google.com/android/answer/9455138?hl=en). WordShip cannot block OS Home, app switching or closing. Android's pin/unpin controls, device PIN and duration remain independent of WordShip's recovery and expiry. Device PIN and screen-pinning settings were not changed for testing.

## Verification

Commands run from the project root:

- `npm.cmd run typecheck`: passed. Also runs inside every production build.
- `npm.cmd test -- --maxWorkers=2`: final run passed all **287 tests in 41 files**. An earlier run alongside build/browser work hit two existing five-second test timeouts (asset reads and cloud-history merge); both passed immediately in an isolated focused retry, then the full final run passed. Finale timing, pause/rescue preservation, pending writes, reachable/unique pickups, PIN expiry/retries/recovery and normal-vs-boss collision sizes have unit coverage.
- `npm.cmd run test:e2e -- final-battle.spec.ts play-lock.spec.ts`: first completed implementation run passed seven cases, with three desktop skips for mobile-only checks. The boss was defeated through real controls, followed by the safe sweep, eight or more persistent awards and exactly one learning grant.
- `npm.cmd run test:e2e -- final-battle.spec.ts play-lock.spec.ts subjects.spec.ts spelling.spec.ts progression.spec.ts`: 49 passed, three mobile-only desktop skips and two obsolete collapsed-report assertions failed. After correction, the follow-up command below passed both report cases. All 51 runnable cases in that set passed across completed runs. This includes the final lower boss-health tuning and independent counter-arrival animations, failed Salvage writes/retries, mixed-subject transitions, spelling and builder persistence.
- `npm.cmd run test:e2e -- --config=.tools/playwright.parent-round.config.ts mission.spec.ts play-lock.spec.ts spelling.spec.ts --grep 'word scene supports|opening mobile unlock|parent adds a spelling'`: five passed, one desktop skip. Verified the updated report disclosure and question-count finale expectations, plus actual pause/resume when an unlock dialog covers an active Salvage Run. The ignored helper config uses port 4174 and a separate output directory so traces do not collide with routine tests on 4173.
- `npm.cmd run test:e2e:audio -- --config=.tools/playwright.parent-round.config.ts mission.spec.ts`: four passed, covering recorded instruction/capture/combat and slow Replay with pitch preservation. These browser callbacks/fixtures do not establish physical pronunciation quality.
- `npm.cmd run mobile:build`: passed TypeScript, production bundling, asset/precache verification and ZIP packaging (**410 production files**). Expected large-chunk and mixed Firebase import warnings remain. `npm.cmd run test:e2e:mobile -- --grep 'hangar and ship builder'`: three passed (Android-shaped, iPhone-shaped and tablet Chromium). These are emulations, not Safari/iOS verification.
- `git diff --check`: passed.
- `npm.cmd run test:e2e -- navigation.spec.ts`: all **22 navigation/Parent navigation cases passed**, including Back/Forward gates, in-flight pauses, transfer guards and portrait Parent toolbar geometry. Across the affected routine commands and corrected retries, **76 distinct runnable browser cases passed**; four desktop cases intentionally skip mobile-only behavior. No full regression was requested or run.

## Physical Samsung checks

SM-S928U, Android **17**, Chrome **156.0.8078.75**, isolated `http://localhost:4178` QA origin and Android QA child. ADB initially rejected authorization; after the parent revoked authorizations and accepted the new prompt, the device connected. Temporary preview/reverse/debugging ports were used. The production update loaded `index-a5kdkHdC.js` / `index-COUXdZNU.css` through the app's update controls.

Native CDP touch passed PIN activation/confirmation, visible Unlock strip without overlap, reload persistence, wrong-then-correct PIN, algebra recovery and removal of the lock record. A focused touch helper needed to wait for scrolling/keyboard geometry before tapping; no product workaround was needed. Android OS pinning itself was not enabled.

The QA child played one math question, renewed combat, defeated the boss by touch, entered the threat-free gold sweep and landed automatically with `questions_complete`. Saved active duration was **64.9874 seconds**, including answering and rescue; one question completed. Its final Salvage total and unique ledger count both equaled 24. Gold pickup and counter-flight screenshots were inspected. The initial results assertion expected the generic heading, but the QA nickname correctly made it “Nice collecting, Android QA!”; a follow-up assertion/readback confirmed the saved result. One-hour expiry passed accelerated browser/model tests rather than waiting an hour on hardware.

The QA origin's family profile, words, events, grants and inventory checksum remained `12e7105e2b41b0fefba0c63e1c0c51752e15e341ebe0737a4280044e77167a52`: **16 words, 366 events, 61 Stars, 108 Salvage**. The original child was restored, the screen wake lock released, temporary ADB forwards/reverses removed and the preview server stopped. Hosted family/cloud data was not changed by device testing.

Physical listening, real OS screen pin/unpin, installed-PWA lock behavior, iOS, sustained-performance and a fresh live cloud round trip remain separate checks. Existing mobile/release gates remain open.

## Deployment

Implementation commit: `394fc31` — Add final boss battles, collectible gold Salvage and mobile parent lock.

`npx.cmd firebase deploy --only hosting --project wordship-91` completed successfully on October 31, 2026. Live HTML selects `index-a5kdkHdC.js` and `index-COUXdZNU.css`. SHA-256 readback matched the local production files for that JavaScript, CSS, `/sw.js` and the new boss SVG. The app is published at [wordship-91.web.app](https://wordship-91.web.app/). No Firestore files changed. Git pushes remain parent-managed.
