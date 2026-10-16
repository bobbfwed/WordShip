# Mobile build and test report

## Automated setup

Environment inspected on October 15, 2026:

- Node: `v24.20.0`.
- `npm.cmd --version`: `11.19.0`.
- `npx.cmd playwright --version`: `1.64.0`.
- Playwright Chromium and headless Chromium are present. Playwright WebKit and Firefox are not installed.
- Desktop Chrome and Edge are installed.
- `adb` was not found on `PATH`; `ANDROID_HOME` and `ANDROID_SDK_ROOT` are unset. No attached Android device was verified.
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
| Physical-device inspection | No `adb`, Android SDK variables, or installed Playwright WebKit found. |
| `npm.cmd test` | 229 tests passed across 30 files, including audio units, combat-only damage, immunity/cooldown/pauses, backups and sync validation. Repeated after the final input visibility correction with the same result. |
| `npm.cmd run mobile:build` | Passed; the mobile suite also rebuilds the production app/archive before execution. Typecheck and Vite completed, writing `dist/wordship-mobile.zip` with 409 generated files (about 1.8 MB). Existing chunk-size and Firebase dynamic-import warnings remain. |
| `npm.cmd run typecheck` | Passed, including the new mobile Playwright config and browser fixtures. |
| `npm.cmd run test:firebase` | 13 tests passed across two files against the local Firestore emulator, including accepting a boolean `screenShake` and rejecting an invalid value. |
| `npx.cmd playwright test --config=playwright.mobile.config.ts --list` | Passed: listed 12 mobile cases across three Chromium emulation projects. This lists tests only and does not run a browser. |
| `git diff --check` | Passed; Git reported only its LF-to-CRLF conversion notices for edited files. |
| `npm.cmd run test:e2e:mobile` | Final run: 10 passed, two intentional duplicate-offline skips, 46.2 seconds. This includes the stronger panel-clipping and visible-control assertions. |
| `npm.cmd run test:e2e -- --grep 'enemy damage\|spelling\|long words\|counting shapes'` | 31 passed; one new damage fixture missed the short moving-gate collision. This included all 20 existing spelling cases, two long-choice layouts and four counting-layout cases. |
| `npm.cmd run test:e2e -- --grep 'enemy damage\|typing protects\|explicit and background\|long spelling\|mixed missions\|failed spelling'` | After the final panel scroll change, ten selected spelling cases passed; four damage cases passed and two keyboard-steering fixtures missed the gate. |
| `npm.cmd run test:e2e -- --grep 'enemy damage'` | Final fixture: all six desktop/touch cases passed (1.8 minutes), covering actual damage/HUD feedback, enabled/disabled shake and the system reduced-motion override. The test uses normal relative drag plus controlled browser-clock advancement to reach the gate consistently. |
| `npm.cmd run test:e2e:audio` | 30 passed (4.6 minutes). Recording playback, device-voice workflow, Replay/Help rates, silent answer pods and spelling audio recovery were checked separately from the routine suite. These browser results do not certify physical audible quality. |
| ZIP content inspection with Node/fflate | 409 entries; HTML, manifest and service worker present. No source folders, dependencies, source packs or nested ZIP included. |

## Sol integration review and corrections

The three Luna assignments had separate ownership for damage/settings, mobile layout/input, and build/tests. Sol reviewed the resulting model/scene/React integration, local and cloud persistence, build archive and fixtures. The optional shake preference fits the existing database/backup versions. Combat damage increments a transient counter only for accepted hits; wrong answers, immunity, cooldown and paused calls leave it unchanged. Ship/HUD cues remain available with shake disabled; shake stops before reading and respects reduced effects and the system motion preference.

Review corrected a spelling overlay that covered mission controls, canvas-height pauses that could disable spelling while the keyboard opened, and a genuine 390-by-664 phone layout pause. Short layouts retain 24-pixel answer/banner text and 44-pixel controls, including PageSpeech controls. Native `beforeinput` and `input` listeners replaced assumptions about React's synthetic event; only one path submits a letter, while paste, replacements, composition and bulk input are rejected. Input reads the latest mission prefix and restores rejected characters. A panel ResizeObserver now scrolls only the focused spelling field into view and disconnects on cleanup; the viewport binding restores its CSS variables/listeners when a mission closes.

The first mobile run passed seven, failed three, and skipped two: two failures came from a randomly selected `class` fixture while the test typed `rug`, and the third exposed the short-phone layout pause. Fixing those produced ten passes. Stronger clipping assertions then exposed a field extending 16 pixels below its panel; after the panel scroll correction the final mobile run passed all ten active cases. Existing spelling coverage was updated to use an actual Backspace instead of bulk empty replacement. Initial damage-test attempts could miss the moving gate or inspect the brief notice too late. The final fixture observes the short feedback during actual gameplay input and controls browser-clock advancement, avoiding those timing assumptions. Only the affected subsets were repeated after corrections; the complete routine browser suite was not rerun.

## Remaining hardware checks

After browser validation, the user reported a USB-connected Android phone with debugging enabled. Official Android Platform Tools were downloaded locally into ignored `.tools/android/platform-tools`; `adb version` reports 1.0.41 / 37.0.1-15733141. `ANDROID_USER_HOME` is scoped to `.tools/android/android-user-home` for these commands. Repeated `adb devices -l` checks returned an empty device list, and the Windows connected-device query showed no Android phone. No phone model, OS, browser, app or personal data was accessed, and no phone forwarding or browser control was performed. The user was asked to reconnect/unlock the phone with a data cable and accept any debugging prompt.

Physical iOS/Android behavior, system keyboard composition/suggestions, audible pronunciation, audio interruptions, GPU performance, Home Screen installation, storage eviction and physical offline relaunch remain unverified. No WebKit executable is installed. Follow [MOBILE_TEST_GUIDE.md](MOBILE_TEST_GUIDE.md) to record device/model/OS results once the phone is visible. Routine/emulated browser checks do not certify voice quality or physical-device behavior. The combined `test:e2e:full` suite was not requested or run.
