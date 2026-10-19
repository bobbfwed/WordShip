# Mobile build and test report

## October 18 pacing and native Android Back follow-up

The latest local production build `index-BUvoJtn-.js` passed native Android Back from child menus, repeated Back during flight/learning, Resume, visible Home, cached math completion with the QA server unreachable, Parent pace rendering/gate and hangar exit to a known blank page. Checks used the isolated Android QA child on the Samsung phone; the original family profile/words/evidence/grants/inventory checksum matched before and after, and the original child was restored. [The complete report](PACING_NAVIGATION_TEST_REPORT.md) records actual commands, integration corrections, automated results and physical limits. This is localhost Chrome evidence, not a hosted deployment, standalone installation, audible review or live cloud earning test.

## October 18 hosted phone reconnection and sync

The parent reconnected the Samsung SM-S928U, Android 16, Chrome 155.0.8059.79. Repository-local ADB found an authorized, awake device. No existing ADB forwards/reverses were present; a temporary Chrome debugger forward used port 9223. A dedicated hosted WordShip tab opened at `https://wordship-91.web.app/`, 384 x 693 CSS pixels. A per-page screen wake lock kept inspection active; global sleep/network settings were unchanged. This was ordinary Chrome (`display-mode: standalone` false), not an installed-PWA launch.

Parent inspection found the configured Google account already signed in and associated with the selected save. No new sign-in, merge, import, reset or learning question was performed. The UI initially showed 19 pending uploads on cached build `index-BMJQbIpJ.js`. Gear -> App -> Check for updates -> Apply update loaded the available hosted `index-BgPgb-NY.js`. The queue decreased to one, then a manual Sync now completed with zero pending uploads, no displayed errors, and the deferred-download message. Returning to the hangar allowed inbound application. Read-only native IndexedDB inspection of the selected account profile found 16 words, 366 practice events, 61 Adventure Stars and 108 Salvage in schema 6, matching the imported backup totals. No tokens, owner IDs or word contents were exported.

Commands actually run: local `adb devices -l`, `reverse --list`, `forward --list`, `forward tcp:9223 localabstract:chrome_devtools_remote`, power/lock state inspection, Chrome VIEW launch, device properties and Chrome package inspection; `node .tools/phone-hosted-status.mjs`, `phone-hosted-cloud-inspect.mjs`, `phone-hosted-update.mjs`, and `phone-hosted-sync-confirm.mjs`. Ignored scripts attached only to the hosted WordShip tab, used a native touch hold to enter Parent, and used existing UI update/sync actions. Inspection, update application and zero-pending assertions passed. The temporary screen wake lock and debug forward were released afterward; the tab remained in the hangar. No application source changed and no unit/browser suites were rerun for this documentation-only follow-up.

The newest local save-recovery/update-download changes (`index-DeZMkv8Q.js`) are not yet hosted; this device result does not verify them. Newly earned phone/computer round trips, offline reconnect order, fresh Google redirect, installed-PWA storage, Android Back, physical audio, sustained performance and iOS remain open. Clearing an existing upload queue does not establish all bidirectional acceptance tests. Deployment and Git pushes remain with the parent.

## October 18 ship carousel and Parent navigation

Three Luna agents worked in separate builder, icon and Parent file groups. Sol reviewed the source and integrated the changes, corrected the equipped-card reveal calculation, restored the legacy reward filter and fixed keyboard focus leaving late cards partly clipped on narrow screens. The focus correction also keeps pointer targets stationary until their click completes, preserving reliable selection. The builder now uses native horizontal scrolling with snap positions, all previews for the active category, unlocked/total category counts and an accessible count in the heading. Browsing never equips; saved selections, locked requirements, retry controls, reduced effects and offscreen preview throttling are preserved. Fresh profiles do not acquire unreachable legacy collection targets; previously owned legacy extras remain visible. The Settings icon is a centered gear, and Build is a coherent wrench. Parent now has one fixed Back to hangar toolbar above Cloud Sync, visible while scrolling and disabled during backup transfers. No save, backup, progression or cloud schema changed.

Physical checks used the connected Samsung **SM-S928U**, **Android 16**, **Chrome 155.0.8059.79**, portrait **384 × 693 CSS pixels** at the dedicated `http://localhost:4178` QA origin. ADB reverse connected device 4178 to the host production preview on 4176; Chrome debugging used a temporary 9223 forward. The initial sandboxed ADB call could not initialize its home directory; running the local tools with normal Windows device access connected successfully. Only the existing **Android QA** child was used for equipment changes. Its temporary weapon choice was restored, then the originally selected family child was restored to the hangar. A per-page screen wake lock kept testing active; global sleep settings were unchanged. The wake lock and debugging forward were released afterward; the production preview and USB reverse remain available for updates.

The final production build applied through gear → App → Check for updates → Apply update. Both swipe directions passed in all ten overflowing categories; the one-item decal category already fit. All 11 category counts and page bounds passed, and the last preview in each category was reachable without body scrolling or Next/Prev controls. Browsing left the loadout unchanged. Equipping Twin Needles persisted through reload, and switching categories revealed the equipped part. Parent entry retained the three-second hold with no selected text; its Back control was above Cloud Sync on entry and remained visible at the bottom of the long page. Sol inspected home, builder and Parent screenshots at actual phone size.

Commands and verification for this round:

| Command | Result |
| --- | --- |
| `npm.cmd test` | 229 tests passed in 30 files, including inexpensive audio unit tests. |
| `npm.cmd run typecheck` | Final run passed. |
| `npm.cmd run mobile:build` | Final strict typecheck, production build and packaging passed; `dist/wordship-mobile.zip` contains 409 production files, about 1782 KiB. Test-helper type errors in an earlier attempt were corrected. Existing Firebase import and bundle-size warnings remain nonfatal. |
| `npm.cmd run test:e2e -- tests/browser/builder-carousel.spec.ts tests/browser/parent-navigation.spec.ts tests/browser/child-ui.spec.ts tests/browser/expansion.spec.ts tests/browser/progression.spec.ts tests/browser/backups.spec.ts tests/browser/cloud-settings.spec.ts --max-failures=5` | All 30 desktop cases passed before the sandboxed runner stalled between projects and was stopped. Separate touch/final UI runs are recorded below. |
| `npm.cmd run test:e2e -- tests/browser/builder-carousel.spec.ts tests/browser/parent-navigation.spec.ts tests/browser/child-ui.spec.ts tests/browser/expansion.spec.ts tests/browser/progression.spec.ts tests/browser/backups.spec.ts tests/browser/cloud-settings.spec.ts --project=touch-chromium --max-failures=3` | Stalled before starting cases; stopped and retried with a separate output folder. |
| `npm.cmd run test:e2e -- tests/browser/builder-carousel.spec.ts tests/browser/parent-navigation.spec.ts tests/browser/child-ui.spec.ts tests/browser/expansion.spec.ts tests/browser/progression.spec.ts tests/browser/backups.spec.ts tests/browser/cloud-settings.spec.ts --project=touch-chromium --output=.tools/oct18-touch-results --max-failures=3` | Five cases passed; keyboard reachability exposed partial card clipping. Corrected focus scrolling before the final run; the stalled runner was stopped. |
| `npm.cmd run test:e2e -- tests/browser/builder-carousel.spec.ts tests/browser/parent-navigation.spec.ts tests/browser/child-ui.spec.ts tests/browser/expansion.spec.ts tests/browser/progression.spec.ts tests/browser/backups.spec.ts tests/browser/cloud-settings.spec.ts --project=touch-chromium --output=.tools/oct18-touch-final --max-failures=3` | With normal Windows browser/process access, 23 passed and three selection cases failed; five did not run. Corrected focus scrolling moving a pointer target during selection, then reran the affected suite. |
| `npm.cmd run test:e2e -- tests/browser/builder-carousel.spec.ts tests/browser/parent-navigation.spec.ts tests/browser/child-ui.spec.ts tests/browser/expansion.spec.ts tests/browser/progression.spec.ts tests/browser/backups.spec.ts tests/browser/cloud-settings.spec.ts --project=touch-chromium --output=.tools/oct18-touch-reviewed --max-failures=2` | All 31 passed in 3.6 minutes. Covers expanded/retained parts, independent palette channels, learning/combat safety, save retry, backup restore, profile/cloud isolation, viewport fit, Parent entry/navigation and transfer guard. Native touch compatibility focus timing was then checked separately below and on hardware. |
| `npm.cmd run test:e2e -- tests/browser/builder-carousel.spec.ts --grep "touch swipes" --output=.tools/oct18-paced-tap` | Both projects passed the stronger swipe-then-native-tap check after correcting instantaneous gesture samples. |
| `npm.cmd run test:e2e -- tests/browser/builder-carousel.spec.ts tests/browser/parent-navigation.spec.ts --output=.tools/oct18-final-checks --max-failures=2` | All 12 final desktop/touch UI checks passed in 45.1 seconds, including native tap selection, keyboard reachability, counts, resize/equipped reveal and transfer-safe persistent Parent navigation. |
| `node .tools/phone-connect-oct18.mjs` | Connected to the existing QA profile and acquired a screen wake lock. Initial profile guard correctly stopped when the family child was selected; switching through Parent selected QA before testing. |
| `node .tools/phone-refinements-oct18.mjs` and `node .tools/phone-refinements-oct18.mjs --skip-update` | Final production update, Parent hold/navigation, category counts, swipes, last previews, no accidental equipping and no page overflow passed. An earlier fixture incorrectly expected the single decal to scroll; the fixture now checks scrolling only when there is overflow. |
| `node .tools/phone-refinements-equip.mjs` | Native touch equip, reload persistence and equipped-item reveal passed; original QA weapon restored. |
| `node .tools/phone-finalize-oct18.mjs` | Restored the initially selected child to the hangar and released the wake lock. |
| Local `adb devices -l`, `reverse`, `forward`, Chrome VIEW launch, wake input, model/OS/package inspection and `forward --remove tcp:9223` | Connected and tested the named phone; left only the dedicated preview reverse available. |
| `git -c core.autocrlf=false diff --check` | Passed. |

Earlier native-tap fixture iterations used `.tools/oct18-ui-final`, `oct18-ui-reviewed`, `oct18-tap-debug`, `oct18-native-tap` and `oct18-scrollend-tap` outputs. They exposed a fixture problem: dispatching every swipe movement immediately left Chromium's gesture active even when its scroll position appeared stable, suppressing the next synthetic tap. The final fixture uses timed samples, waits for `scrollend` and checks that swipes do not equip before a subsequent native tap does. A fresh-page probe (`node .tools/probe-touch.mjs`) and physical-phone event inspection separated that fixture problem from the corrected app focus behavior. The final phone rerun uses production script `index-bShTTu9b.js`; touch selection, reload and restoration of the QA weapon passed on that build.

This round changes the interface; routine browser checks exclude `@audio`. It does not verify audible voice quality, audio interruptions, a fresh Home Screen installation, iOS hardware, storage eviction or sustained device performance. The existing mobile/audio release matrix remains open.

## October 15 beginning-reader interface

Three Luna agents implemented separate groups: protected Parent hold/shared icons, paged ship building, and the hangar/child menus. Sol reviewed the integration, source changes and screenshots. The child now starts on an animated ship scene with large Play and Build actions. Activities and Collection use separate screens; page-reading, App settings and Parent entry sit at the top right. Setup paragraphs, nickname and voice/sample controls moved into Parent. App installation and safe worker updates moved to gear → App. Learning prompts and readable answer text remain; child controls use symbols, short labels and accessible names. Large collections use category buttons and pagination.

Integration review corrected late mission/Salvage launches after leaving their loading screens, a flight canvas collapsed by conflicting CSS, a narrow ship preview, stale builder page state on resize, save-retry controls overlapping the header, and immediate voice preferences overwriting draft Parent settings. The hold suppresses selection/context menus, uses pointer capture and a progress ring, and cancels on drift, release, capture loss, window blur or backgrounding. A final PWA review restored automatic offline preparation at startup: moving the settings panel must not make caching depend on opening that menu. The bootstrap never activates waiting updates. A fresh-context production regression checks offline reload and ship building without opening App settings. No save, backup or cloud schema changed.

Physical checks used the existing Samsung SM-S928U / Android 16 / Chrome 154 and isolated **Android QA** child at `localhost:4178`. The default family child was not modified. Native Chrome touch checks passed three-second Parent entry with no selected text, the gear-based update flow, home/preflight/Activities/Collection/App bounds, all 11 Builder categories and their next pages, and at least 44 CSS-pixel controls in the 384 × 693 viewport. Sol inspected the home and Builder screenshots after correcting preview geometry.

The final QA playtest also passed multiple subject selection and stored the expected Math → Words → Math plan. Both a contact held through collection and a contact started during feedback moved the ship during combat without another press. Each pair of six-pixel moves advanced the ship by 27 logical units, with no accumulated jump. An initial sample missed the short combat input window; repeating against the scene's reported phase and two ordinary moves passed. A separate phone check verified a visible 303 × 539 CSS-pixel flight canvas, native touch steering, pause/resume, Finish and return home. The scripts were `node .tools/phone-ui-check.mjs`, `node .tools/phone-playtest-fixes.mjs`, and `node .tools/phone-flight-check.mjs`; they guard the QA child before changing anything.

The phone locked between test rounds. The owner unlocked it; a temporary per-page screen wake lock kept it awake during checks. Global phone sleep settings were not changed. The preview and USB reverse remain available for the user's update checks. DevTools forwarding is removed when inspection finishes.

Commands actually run for this revision (routine browser tests exclude `@audio`):

| Command | Result |
| --- | --- |
| `npm.cmd test` | Final run: 229 tests passed in 30 files. Audio unit tests are included. |
| `npm.cmd run typecheck` | Passed. |
| `npm.cmd run test:e2e -- tests/browser/child-ui.spec.ts` | Initial geometry runs exposed builder overflow and header sizing; these were corrected. The later routine run passed its six then-existing cases. Final expanded coverage is in the 14-case run below. |
| `npm.cmd run test:e2e` | Initial broad run: 103 passed, 21 failed in 24.7 minutes. Failures covered obsolete dashboard selectors, launch/flight integration, an incorrect teaching-note assertion, the empty-Mixed accessible name and several scene-start timeouts while other graphics/build checks were running. |
| `npm.cmd run test:e2e -- --last-failed` | 19 passed; two account-return checks still attempted a Back button after automatic return home. Corrected that test navigation without removing namespace/save assertions. |
| `npm.cmd run test:e2e -- tests/browser/child-ui.spec.ts tests/browser/cloud-settings.spec.ts` | All 14 passed. Includes 320 × 568, 384 × 693, tablet and desktop geometry; every Builder category; full touch hold/drift/blur cancellation; long compositions; reduced effects; mission/results/flight bounds and account isolation. |
| `npm.cmd run test:e2e -- tests/browser/expansion.spec.ts --grep 'leaving.*preparation'` | All eight passed: Home and Parent cancel mission/Salvage preparation, release play locks and prevent late scenes. |
| `npm.cmd run test:e2e:pwa` | Final four passed, including automatic first-launch caching/offline ship building, saved offline math, waiting-worker mission safety and authentication-helper bypass. |
| `npm.cmd run test:e2e:audio -- --config=.tools/playwright-audio.config.ts` | An early isolated-port run overlapped the graphics regression suite: eight passed and two failed before it was stopped. Repeated the complete audio suite alone below. |
| `npm.cmd run test:e2e:audio` | Final separate run: all 30 passed in 5.4 minutes. Covers moved voice controls, title/hover/focus narration, remote consent, protected answer pods, slow Replay/Help, recorded prompts, spelling audio recovery and phonics transport. This verifies browser behavior, not audible phone quality. |
| `npm.cmd run mobile:build` | Passed strict typecheck, Vite production build and packaging to `dist/wordship-mobile.zip`. Existing bundle-size/Firebase dynamic-import warnings remain non-fatal. |
| `npm.cmd run test:e2e:mobile` | Final production build and mobile suite: ten passed, two intentional duplicate-offline skips in 53.5 seconds. Includes Android/iPhone-shaped/tablet Chromium layouts, touch steering, spelling composition/Backspace/background recovery and cached offline math saves. An earlier overlapping-build run had one blank-start failure; its isolated Android spelling rerun passed before this final complete mobile run. |
| `git -c core.autocrlf=false diff --check` | Passed. The per-command override avoids Windows line-ending warnings; repository settings were not changed. |

The complete routine suite was not repeated as one final run after its corrections; failed cases and added checks were rerun separately. The combined `test:e2e:full` suite was not requested or run.

This round does not establish iOS/Safari or Home Screen installation behavior, audible voice quality, audio interruption recovery, or sustained device performance. Native Samsung spelling composition/Backspace passed in the earlier round below; the current browser suite checks that pipeline with the compact interface. Device checks here are portrait checks; retain the existing readable-playfield pause on insufficient space.

## October 15 phone-playtest follow-up

The next phone playtest reported two issues: the preflight screen could choose only a single subject mode or the entire configured mix, and answer saving/feedback cleared a held drag so steering needed a new press.

Two Luna agents worked in separate file groups for preflight selection and scene touch tracking. Sol reviewed and integrated both. Mixed now offers an explicit checklist of parent-enabled subjects with configured question blocks. The selected subset controls readiness, question count, estimate and ordered session composition. Parent settings and learning/audio approvals still apply. Empty selection cannot launch; selecting another child or opening the parent area resets the temporary subset. The scene retains a pointer through temporary saving/feedback, updates its anchor while movement is gated, and uses only new movement when combat opens. Actual pauses, cancellation, release, focus loss, spelling input and mission interruptions clear tracking. Menu controls remain separate from canvas steering.

Review corrected stale subject selections after parent/profile changes, locked the selection controls during asynchronous launch, and preserved the existing no-configured-subject message. New fixtures also needed correct precision/touch-capability settings and immediate label reads during collection. Frozen browser clocks did not reliably synchronize compositor-delivered touch events with rendered telemetry. The final fixture uses normal browser frames and a five-second mocked confirmation to hold the real audio input gate open long enough for native touch assertions; it checks bounded resumed movement, pause/cancellation and one saved reward. This is an input-state test and does not verify audible output or change production audio.

The phone initially showed its sleep/lock display; after the owner unlocked it, the QA hangar applied the new production build. Physical checks used the same Samsung device described below and the existing isolated **Android QA** child. `node .tools/phone-update.mjs` and `node .tools/phone-playtest-fixes.mjs` loaded the update and drove these checks:

- Toggled Words off and on, excluded Spelling, and kept Math + Words selected. The displayed and saved order was **1 Math → 1 Words → 1 Math**, with three planned questions. All four checklist rows measured 310.58 × 50 CSS pixels, without horizontal overflow.
- Collected a math answer by relative touch drag and kept contact down into combat. A subsequent six-CSS-pixel move advanced the ship by 15 logical units, with no new press or accumulated jump.
- Collected another answer, released, and started a new contact during **feedback** (confirmed by the page's native touch-start event). That contact steered when combat opened, again moving 15 logical units for six CSS pixels.
- Each test mission saved one completed question; the mixed session retained its three-block plan and the Math-only session retained both Math blocks. The QA child remained in the hangar afterward. Temporary wake lock and dedicated ADB forwards were released; other pilots were preserved.

| Follow-up command | Result |
| --- | --- |
| `npm.cmd test` | 229 passed across 30 files (4.08 seconds). |
| `npm.cmd run mobile:build` | Typecheck, production build and 409-file mobile archive passed. Existing Firebase/chunk-size warnings remain. |
| `npm.cmd run typecheck` | Passed again after final test-fixture edits. |
| `npm.cmd run test:e2e -- tests/browser/preflight-selection.spec.ts tests/browser/subjects.spec.ts` | All 12 existing subject cases and four initial checklist cases passed; the two new ready-mix cases exposed a fixture missing precision controls. Corrected before the next run. |
| `npm.cmd run test:e2e -- tests/browser/touch-continuity.spec.ts tests/browser/preflight-selection.spec.ts` | All six final checklist cases passed, including a ready Words+Math subset and persisted session/evidence. Four touch cases still needed the fixture timing corrections described above. |
| `npm.cmd run test:e2e -- tests/browser/touch-continuity.spec.ts` | Final fixture: all four desktop/touch-capable viewport cases passed (1.1 minutes). |
| `npm.cmd run test:e2e -- tests/browser/mission.spec.ts --grep "held [AD] continues\|word scene supports steering"` | Final run: all six existing keyboard/blur/background cases passed (55.2 seconds). An earlier combined attempt was interrupted while the new touch fixtures were being refined. |
| `npm.cmd run test:e2e:mobile` | 10 passed, two intentional duplicate-offline skips (1.3 minutes), including spelling/native composition, layout, steering, pause and offline save retention. |
| `git diff --check` | Passed. |

The remaining iOS, installation, physical audio and sustained-performance gates below still apply. This follow-up changed no audio implementation; audio units remained in `npm test`, and the separate audio browser suite was not rerun. The complete routine/full suite was not requested or run.

## Automated setup

Environment inspected on October 15, 2026:

- Node: `v24.20.0`.
- `npm.cmd --version`: `11.19.0`.
- `npx.cmd playwright --version`: `1.64.0`.
- Playwright Chromium and headless Chromium are present. Playwright WebKit and Firefox are not installed.
- Desktop Chrome and Edge are installed.
- `adb` was initially absent from `PATH`; official Platform Tools 37.0.1 were installed locally under ignored `.tools/android/platform-tools`. The user's phone became available after USB debugging authorization. No global Android SDK was required.
- PowerShell blocks `npm.ps1` and `npx.ps1` under the current execution policy. The `.cmd` entry points work.

The dedicated mobile project provides small Android, iPhone-shaped Chromium and tablet emulation. It adds an iPhone WebKit project only when its browser executable already exists. Its tests cover hangar/builder overflow (including a 320-pixel builder), 44-pixel touch targets, relative touch steering, UI controls that do not steer, background pause/resume, and spelling input through native browser input events. A simulated 360-pixel visual viewport with an 80-pixel offset checks that the spelling field stays fully inside its panel and mission controls stay visible. The spelling fixture uses a mocked local voice; this checks input state rather than audible output.

One Android-shaped Chromium case installs the production service worker, completes/saves a math question offline, reloads offline and reads the saved Adventure Star from IndexedDB. This does not exercise an OS installation prompt or Home Screen launch. The duplicate offline case is intentionally skipped on the other two profiles.

| Emulated profile | CSS viewport | Engine |
| --- | --- | --- |
| Pixel 7 | 412 × 839 | Chromium |
| iPhone 13 shape | 390 × 664 | Chromium |
| iPad Mini shape | 768 × 1024 | Chromium |

Preset dimensions above were read from the installed Playwright package. No WebKit project ran.

## Commands and results

| Command | Result |
| --- | --- |
| `node --version` | `v24.20.0` |
| `npm.cmd --version` | `11.19.0` |
| `npx.cmd playwright --version` | `Version 1.64.0` |
| Physical-device inspection | Local `adb version`: 1.0.41 / 37.0.1-15733141. Samsung SM-S928U, Android 16 / SDK 36, Chrome 154.0.8037.126, Samsung HoneyBoard. No Playwright WebKit installed. |
| `npm.cmd test` | 229 tests passed across 30 files, including audio units, combat-only damage, immunity/cooldown/pauses, backups and sync validation. Repeated after the final Samsung Backspace fix: 229 passed (3.48 seconds). |
| `npm.cmd run mobile:build` | Passed; the mobile suite also rebuilds the production app/archive before execution. Typecheck and Vite completed, writing `dist/wordship-mobile.zip` with 409 generated files (about 1.8 MB). Existing chunk-size and Firebase dynamic-import warnings remain. |
| `npm.cmd run typecheck` | Passed, including the new mobile Playwright config and browser fixtures. |
| `npm.cmd run test:firebase` | 13 tests passed across two files against the local Firestore emulator, including accepting a boolean `screenShake` and rejecting an invalid value. |
| `npx.cmd playwright test --config=playwright.mobile.config.ts --list` | Passed: listed 12 mobile cases across three Chromium emulation projects. This lists tests only and does not run a browser. |
| `git diff --check` | Passed; Git reported only its LF-to-CRLF conversion notices for edited files. |
| `npm.cmd run test:e2e:mobile` | Final run after Samsung fixes: 10 passed, two intentional duplicate-offline skips (1.4 minutes). Includes composition/duplicate commits, native composing deletion, keyboard retention during wrong-letter saves, panel clipping and visible-control assertions. |
| `npm.cmd run test:e2e -- --grep 'enemy damage\|spelling\|long words\|counting shapes'` | 31 passed; one new damage fixture missed the short moving-gate collision. This included all 20 existing spelling cases, two long-choice layouts and four counting-layout cases. |
| `npm.cmd run test:e2e -- --grep 'enemy damage\|typing protects\|explicit and background\|long spelling\|mixed missions\|failed spelling'` | After the final panel scroll change, ten selected spelling cases passed; four damage cases passed and two keyboard-steering fixtures missed the gate. |
| `npm.cmd run test:e2e -- --grep 'enemy damage'` | Final fixture: all six desktop/touch cases passed (1.8 minutes), covering actual damage/HUD feedback, enabled/disabled shake and the system reduced-motion override. The test uses normal relative drag plus controlled browser-clock advancement to reach the gate consistently. |
| `npm.cmd run test:e2e -- tests/browser/spelling.spec.ts` | After the final Samsung fixes: all 20 desktop/touch cases passed (3.7 minutes), including wrong letters, timeout/retry, explicit/background pause, failed writes, mixed missions and readable long words. |
| `npm.cmd run test:e2e:audio` | 30 passed (4.6 minutes). Recording playback, device-voice workflow, Replay/Help rates, silent answer pods and spelling audio recovery were checked separately from the routine suite. These browser results do not certify physical audible quality. |
| `npm.cmd run test:e2e:audio -- tests/browser/spelling-audio.spec.ts` | After the final Samsung fixes: all six desktop/touch spelling audio cases passed (40.2 seconds), including recorded playback, Replay/Help timing, interruption recovery and the error oscillator. |
| ZIP content inspection with Node/fflate | 409 entries; HTML, manifest and service worker present. No source folders, dependencies, source packs or nested ZIP included. |

## Sol integration review and corrections

The three Luna assignments had separate ownership for damage/settings, mobile layout/input, and build/tests. Sol reviewed the resulting model/scene/React integration, local and cloud persistence, build archive and fixtures. The optional shake preference fits the existing database/backup versions. Combat damage increments a transient counter only for accepted hits; wrong answers, immunity, cooldown and paused calls leave it unchanged. Ship/HUD cues remain available with shake disabled; shake stops before reading and respects reduced effects and the system motion preference.

Review corrected a spelling overlay that covered mission controls, canvas-height pauses that could disable spelling while the keyboard opened, and a genuine 390-by-664 phone layout pause. Short layouts retain 24-pixel answer/banner text and 44-pixel controls, including PageSpeech controls. Native `beforeinput` and `input` listeners replaced assumptions about React's synthetic event. Physical testing then established that Samsung uses noncancelable `insertCompositionText` with the entire composing string. Incremental composition now submits only a single supported suffix against the latest accepted prefix; duplicate commits add no letters. Paste, multi-character insertion and replacement suggestions remain rejected. A panel ResizeObserver scrolls only the focused spelling field into view and disconnects on cleanup; the viewport binding restores its CSS variables/listeners when a mission closes.

The first mobile run passed seven, failed three, and skipped two: two failures came from a randomly selected `class` fixture while the test typed `rug`, and the third exposed the short-phone layout pause. Fixing those produced ten passes. Stronger clipping assertions then exposed a field extending 16 pixels below its panel; after the panel scroll correction the final mobile run passed all ten active cases. Existing spelling coverage was updated to use an actual Backspace instead of bulk empty replacement. Initial damage-test attempts could miss the moving gate or inspect the brief notice too late. The final fixture observes the short feedback during actual gameplay input and controls browser-clock advancement, avoiding those timing assumptions. Only the affected subsets were repeated after corrections; the complete routine browser suite was not rerun.

## Physical Android checks

After reconnection and USB debugging authorization, testing used the user's Samsung SM-S928U, Android 16 (SDK 36), Chrome 154.0.8037.126 and Samsung HoneyBoard. Portrait display: 1080 × 2340 physical pixels, DPR 2.8125, 384 × 693 CSS pixels. Opening the real keyboard reduced the visual viewport to 382.933 CSS pixels. The spelling input occupied y=256.24–309.27 inside its panel at y=136–328.93; Pause, PageSpeech and footer controls remained visible.

The test used a dedicated Chrome tab at `http://localhost:4178`, ADB reverse `4178 → 4176` and a DevTools forward at 9223, attached through Playwright CDP. A new **Android QA** child was created through the app UI. Physical scripts hard-guarded that child's identity before editing settings or playing; existing pilots and their progress were preserved. Temporary test scripts, screenshots, device identifiers and Platform Tools stay in ignored `.tools/`. No apps were installed or global network/settings changed. The temporary wake lock and both QA forwards were removed afterward.

Commands actually run included local `adb devices -l`, device properties, `wm size`, `wm density`, Chrome package/version and current keyboard inspection, `adb reverse`, `adb forward`, Chrome VIEW launch, and native `adb shell input tap` / Home / Chrome resume. Ignored Node scripts drove only the QA tab: `node .tools/phone-update.mjs`, `phone-spelling.mjs`, `phone-keyboard-rows.mjs`, `phone-keyboard-recovery.mjs`, `phone-math.mjs` and `phone-offline.mjs` (each under `.tools/`).

| Hardware check | Result |
| --- | --- |
| Hangar/builder layout | Passed: document width 384 equalled viewport width 384; no horizontal overflow. |
| Touch steering / pause | Passed: relative touch drag moved the ship, explicit pause froze active time, Resume restored play. |
| Actual Samsung spelling | Passed: native keyboard taps produced `r → ru → rug`, then one mission Adventure Star. |
| Wrong-letter recovery | Passed after fixing transient save behavior: `r`, incorrect `a`, then `u` retained `r` and continued to `ru` without closing the keyboard. Handlers still reject input during persistence. |
| Native Backspace | Passed after recognizing Samsung's empty `insertCompositionText` deletion: `ru → r → ru`. |
| App switching | Passed: Home backgrounded Chrome, the spelling timer stayed at 15 seconds, Chrome resume retained `ru`, and native `g` completed the word. |
| Safe production update | Passed: Check for updates / Apply update from the hangar loaded each new production bundle while preserving the QA child. The broader during-mission worker deferral remains covered by the existing PWA/browser checks. |
| Physical cached offline save | Passed: removed only the dedicated reverse rule; an uncached network probe failed. Cached reload, math completion, another reload and IndexedDB reward retention passed with exactly one additional star. The reverse was restored afterward. This isolates loss of the app server; it is not an airplane-mode or remote-voice test. |
| Frame timing spot check | During 2.514 seconds of the offline mission, 151 requestAnimationFrame intervals had median 16.6 ms, p95 16.7 ms and maximum 16.8 ms. This short sample does not establish sustained combat performance, battery use or older-device behavior. |

Hardware testing exposed three issues the initial browser emulation missed: ordinary composing letters were rejected; saving a wrong letter briefly made the field readonly, dismissing Samsung's keyboard and pausing the mission; and native Backspace used an empty composition insertion rather than a delete event. The final implementation handles all three. The mobile fixture now reproduces incremental/duplicate composition, composing deletion and the requirement that a wrong-letter save never toggles readonly.

## Remaining hardware checks

Physical iOS/Safari, other keyboards such as Gboard, punctuation/capitalization and suggestion variations, audible pronunciation/voice quality, call/audio interruptions, Android system Back, Home Screen installation/standalone storage, storage eviction and sustained performance remain unverified. Bundled `rug` audio was used on the phone, but completion callbacks do not certify what the speaker sounded like. No WebKit executable is installed. Follow [MOBILE_TEST_GUIDE.md](MOBILE_TEST_GUIDE.md) for the remaining matrix. The combined `test:e2e:full` suite was not requested or run.
