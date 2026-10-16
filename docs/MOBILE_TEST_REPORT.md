# Mobile build and test report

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
